import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, reports } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z
  .object({
    status: z.enum(["reviewing", "resolved", "dismissed"]),
    reviewed: z.boolean().optional(),
    closeReason: z
      .enum(["wrong_report", "no_violation", "insufficient_evidence", "duplicate", "other"])
      .optional(),
    closeNote: z.string().trim().max(2_000).optional(),
  })
  .strict()
  .superRefine((value, context) => {
    if (value.status === "dismissed" && !value.closeReason) {
      context.addIssue({
        code: "custom",
        path: ["closeReason"],
        message: "Şikâyeti kapatmak için gerekçe seçmelisin.",
      });
    }
    if (value.status === "dismissed" && value.closeReason === "other" && !value.closeNote?.trim()) {
      context.addIssue({
        code: "custom",
        path: ["closeNote"],
        message: "Diğer gerekçesi için açıklama zorunludur.",
      });
    }
    if (
      value.status === "dismissed" &&
      value.reviewed === false &&
      !["wrong_report", "duplicate", "other"].includes(value.closeReason ?? "")
    ) {
      context.addIssue({
        code: "custom",
        path: ["closeReason"],
        message: "İncelemeden kapatırken yalnızca yanlış şikâyet, mükerrer veya diğer gerekçesi seçilebilir.",
      });
    }
  });

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ reportId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
  ]);
  if (!access.ok) return access.response;

  const { reportId } = await context.params;
  if (!z.string().uuid().safeParse(reportId).success) {
    return NextResponse.json(
      { error: "Geçersiz rapor kimliği." },
      { status: 400 },
    );
  }
  const parsed = updateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçersiz rapor durumu." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [before] = await tx
        .select({
          id: reports.id,
          status: reports.status,
          category: reports.category,
          targetUserId: reports.targetUserId,
          reviewedAt: reports.reviewedAt,
          reviewedByUserId: reports.reviewedByUserId,
        })
        .from(reports)
        .where(eq(reports.id, reportId))
        .for("update")
        .limit(1);
      if (!before) return { error: "not-found" as const };
      if (before.status === "resolved" || before.status === "dismissed")
        return { error: "already-closed" as const };

      const now = new Date();
      const isClosed = parsed.data.status === "resolved" || parsed.data.status === "dismissed";
      const reviewed =
        parsed.data.status === "resolved"
          ? true
          : parsed.data.status === "dismissed"
            ? (parsed.data.reviewed ?? Boolean(before.reviewedAt))
            : Boolean(before.reviewedAt);
      if (
        parsed.data.status === "dismissed" &&
        reviewed &&
        !before.reviewedAt
      )
        return { error: "not-reviewed" as const };
      if (
        parsed.data.status === "dismissed" &&
        !reviewed &&
        before.reviewedAt
      )
        return { error: "already-reviewed" as const };
      const closeReason = parsed.data.status === "dismissed"
        ? parsed.data.closeReason ?? null
        : null;
      const closeNote = parsed.data.status === "dismissed"
        ? parsed.data.closeNote?.trim() || null
        : null;
      const closedWithoutReview = parsed.data.status === "dismissed" && !reviewed;
      const [updated] = await tx
        .update(reports)
        .set({
          status: parsed.data.status,
          resolvedByUserId: isClosed ? access.user.id : null,
          resolvedAt: isClosed ? now : null,
          reviewedAt:
            parsed.data.status === "resolved"
              ? (before.reviewedAt ?? now)
              : before.reviewedAt,
          reviewedByUserId:
            parsed.data.status === "resolved"
              ? (before.reviewedByUserId ?? access.user.id)
              : before.reviewedByUserId,
          closedWithoutReview,
          closeReason,
          closeNote,
        })
        .where(eq(reports.id, reportId))
        .returning({
          id: reports.id,
          status: reports.status,
          resolvedAt: reports.resolvedAt,
          reviewedAt: reports.reviewedAt,
          closedWithoutReview: reports.closedWithoutReview,
          closeReason: reports.closeReason,
          closeNote: reports.closeNote,
        });

      const reasonLabels: Record<string, string> = {
        wrong_report: "Yanlışlıkla oluşturulmuş şikâyet",
        no_violation: "Herhangi bir kural ihlali tespit edilmedi",
        insufficient_evidence: "Deliller yetersiz",
        duplicate: "Mükerrer şikâyet",
        other: "Diğer",
      };
      const action = parsed.data.status === "reviewing"
        ? "report.status_changed"
        : parsed.data.status === "resolved"
          ? "report.resolved"
          : closedWithoutReview
            ? "report.closed_unreviewed"
            : closeReason === "no_violation"
              ? "report.closed_no_violation"
              : "report.closed";
      const auditReason = parsed.data.status === "dismissed"
        ? (reasonLabels[closeReason ?? ""] ?? "Şikâyet kapatıldı") +
          (closeNote ? ": " + closeNote : "") +
          (closedWithoutReview ? " (inceleme yapılmadan)" : "")
        : parsed.data.status === "resolved"
          ? "Şikâyet incelendi ve çözüldü."
          : "Şikâyet incelemeye alındı.";

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action,
        targetType: "report",
        targetId: reportId,
        reason: auditReason,
        beforeState: {
          status: before.status,
          category: before.category,
          targetUserId: before.targetUserId,
        },
        afterState: {
          status: parsed.data.status,
          reviewed,
          closedWithoutReview,
          closeReason,
          closeNote,
          targetUserId: before.targetUserId,
        },
      });
      return { error: null as null, report: updated ?? null };
    });

    if (result.error === "not-found")
      return NextResponse.json({ error: "Rapor bulunamadı." }, { status: 404 });
    if (result.error === "already-closed")
      return NextResponse.json({ error: "Bu şikâyet zaten sonuçlandırılmış veya kapatılmış." }, { status: 409 });
    if (result.error === "not-reviewed")
      return NextResponse.json({ error: "Bu işlemi tamamlamadan önce sohbet delillerini açıp incelemelisin. İncelemeden kapatmak için ayrı seçeneği kullan." }, { status: 409 });
    if (result.error === "already-reviewed")
      return NextResponse.json({ error: "Deliller daha önce incelenmiş. Bu kaydı Çözülmeden Kapat seçeneğiyle sonuçlandır." }, { status: 409 });
    return NextResponse.json({ success: true, report: result.report });
  } catch (error) {
    console.error("Admin report update failed", error);
    return NextResponse.json(
      { error: "Rapor durumu güncellenemedi." },
      { status: 500 },
    );
  }
}
