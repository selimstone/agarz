import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  adminReportWorkflow,
  adminRoles,
  reports,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    assignedToUserId: z.string().uuid().nullable().optional(),
    priority: z.enum(["low", "normal", "high", "urgent"]).optional(),
    internalNote: z.string().trim().max(4000).nullable().optional(),
  })
  .strict()
  .refine((value) => Object.keys(value).length > 0, "En az bir alan gerekli.");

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
  if (!z.string().uuid().safeParse(reportId).success)
    return NextResponse.json(
      { error: "Geçersiz rapor kimliği." },
      { status: 400 },
    );
  const parsed = schema.safeParse(await readJsonBody(request, 8192));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Rapor ataması, önceliği veya notu geçersiz." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [report] = await tx
        .select({ id: reports.id })
        .from(reports)
        .where(eq(reports.id, reportId))
        .for("update")
        .limit(1);
      if (!report) return { error: "not-found" as const };
      if (parsed.data.assignedToUserId) {
        const [assignee] = await tx
          .select({ userId: adminRoles.userId })
          .from(adminRoles)
          .where(eq(adminRoles.userId, parsed.data.assignedToUserId))
          .limit(1);
        if (!assignee) return { error: "assignee" as const };
      }
      const [before] = await tx
        .select()
        .from(adminReportWorkflow)
        .where(eq(adminReportWorkflow.reportId, reportId))
        .limit(1);
      const values = {
        reportId,
        assignedToUserId:
          parsed.data.assignedToUserId !== undefined
            ? parsed.data.assignedToUserId
            : (before?.assignedToUserId ?? null),
        priority: parsed.data.priority ?? before?.priority ?? "normal",
        internalNote:
          parsed.data.internalNote !== undefined
            ? parsed.data.internalNote
            : (before?.internalNote ?? null),
        updatedByUserId: access.user.id,
        updatedAt: new Date(),
      };
      const [after] = await tx
        .insert(adminReportWorkflow)
        .values(values)
        .onConflictDoUpdate({
          target: adminReportWorkflow.reportId,
          set: {
            assignedToUserId: values.assignedToUserId,
            priority: values.priority,
            internalNote: values.internalNote,
            updatedByUserId: values.updatedByUserId,
            updatedAt: values.updatedAt,
          },
        })
        .returning();
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "report.workflow_updated",
        targetType: "report",
        targetId: reportId,
        reason: "Rapor ataması, önceliği veya iç notu güncellendi.",
        beforeState: before ?? {
          assignedToUserId: null,
          priority: "normal",
          internalNote: null,
        },
        afterState: after ?? values,
      });
      return { error: null as null, workflow: after };
    });
    if (result.error === "not-found")
      return NextResponse.json({ error: "Rapor bulunamadı." }, { status: 404 });
    if (result.error === "assignee")
      return NextResponse.json(
        { error: "Atanacak kullanıcı bir yönetici hesabı değil." },
        { status: 400 },
      );
    return NextResponse.json({ success: true, workflow: result.workflow });
  } catch (error) {
    console.error("Report workflow update failed", error);
    return NextResponse.json(
      { error: "Rapor iş akışı güncellenemedi." },
      { status: 503 },
    );
  }
}
