import { NextRequest, NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, playerProfiles, reports } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z.object({
  status: z.enum(["reviewing", "resolved", "dismissed"]),
}).strict();

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator", "moderator", "support", "auditor"]);
  if (!access.ok) return access.response;

  try {
    const status = request.nextUrl.searchParams.get("status");
    const validStatus = ["open", "reviewing", "resolved", "dismissed"].includes(status ?? "")
      ? status as "open" | "reviewing" | "resolved" | "dismissed"
      : null;
    const rows = await db.select({
      id: reports.id,
      reporterUserId: reports.reporterUserId,
      targetUserId: reports.targetUserId,
      category: reports.category,
      details: reports.details,
      status: reports.status,
      resolvedByUserId: reports.resolvedByUserId,
      resolvedAt: reports.resolvedAt,
      createdAt: reports.createdAt,
    }).from(reports)
      .where(validStatus ? eq(reports.status, validStatus) : undefined)
      .orderBy(desc(reports.createdAt))
      .limit(100);

    const userIds = [...new Set(rows.flatMap((row) => [row.reporterUserId, row.targetUserId].filter((id): id is string => Boolean(id))))];
    const profiles = userIds.length
      ? await db.select({ userId: playerProfiles.userId, publicName: playerProfiles.publicName })
          .from(playerProfiles).where(inArray(playerProfiles.userId, userIds))
      : [];
    const names = new Map(profiles.map((profile) => [profile.userId, profile.publicName]));

    return NextResponse.json({
      reports: rows.map((row) => ({
        ...row,
        reporterName: names.get(row.reporterUserId) ?? "Silinmiş hesap",
        targetName: row.targetUserId ? names.get(row.targetUserId) ?? "Silinmiş hesap" : null,
      })),
      permissions: {
        canModerate: access.roles.some((role) => ["owner", "administrator", "moderator"].includes(role)),
      },
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin reports lookup failed", error);
    return NextResponse.json({ error: "Rapor kuyruğu alınamadı." }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, context: { params: Promise<{ reportId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator", "moderator"]);
  if (!access.ok) return access.response;

  const { reportId } = await context.params;
  if (!z.string().uuid().safeParse(reportId).success) {
    return NextResponse.json({ error: "Geçersiz rapor kimliği." }, { status: 400 });
  }
  const parsed = updateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) return NextResponse.json({ error: "Geçersiz rapor durumu." }, { status: 400 });

  try {
    const result = await db.transaction(async (tx) => {
      const [before] = await tx.select({
        id: reports.id,
        status: reports.status,
        category: reports.category,
        targetUserId: reports.targetUserId,
      }).from(reports).where(eq(reports.id, reportId)).limit(1);
      if (!before) return null;

      const closedAt = parsed.data.status === "reviewing" ? null : new Date();
      const [updated] = await tx.update(reports).set({
        status: parsed.data.status,
        resolvedByUserId: closedAt ? access.user.id : null,
        resolvedAt: closedAt,
      }).where(eq(reports.id, reportId)).returning({
        id: reports.id,
        status: reports.status,
        resolvedAt: reports.resolvedAt,
      });

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "report.status_changed",
        targetType: "report",
        targetId: reportId,
        reason: "Rapor durumu " + parsed.data.status + " olarak güncellendi.",
        beforeState: { status: before.status, category: before.category, targetUserId: before.targetUserId },
        afterState: { status: parsed.data.status },
      });
      return updated ?? null;
    });

    if (!result) return NextResponse.json({ error: "Rapor bulunamadı." }, { status: 404 });
    return NextResponse.json({ success: true, report: result });
  } catch (error) {
    console.error("Admin report update failed", error);
    return NextResponse.json({ error: "Rapor durumu güncellenemedi." }, { status: 500 });
  }
}
