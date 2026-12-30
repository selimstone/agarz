import { and, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, reports } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reportId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator", "moderator"]);
  if (!access.ok) return access.response;
  const { reportId } = await context.params;
  if (!z.string().uuid().safeParse(reportId).success)
    return NextResponse.json({ error: "Geçersiz şikâyet numarası." }, { status: 400 });

  try {
    const [report] = await db
      .select({ id: reports.id, targetUserId: reports.targetUserId })
      .from(reports)
      .where(eq(reports.id, reportId))
      .limit(1);
    if (!report)
      return NextResponse.json({ error: "Şikâyet bulunamadı." }, { status: 404 });

    await db
      .update(reports)
      .set({ reviewedAt: new Date(), reviewedByUserId: access.user.id })
      .where(
        and(
          eq(reports.id, reportId),
          inArray(reports.status, ["open", "reviewing"]),
        ),
      );

    await db.insert(adminAuditLog).values({
      actorUserId: access.user.id,
      action: "report.evidence.reviewed",
      targetType: "report",
      targetId: reportId,
      reason: "Şikâyet sohbet delilleri yetkili tarafından görüntülendi.",
      afterState: {
        targetUserId: report.targetUserId,
        reviewedByUserId: access.user.id,
        reviewedAt: new Date().toISOString(),
      },
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Report evidence review audit failed", error);
    return NextResponse.json(
      { error: "Delil inceleme kaydı oluşturulamadı." },
      { status: 503 },
    );
  }
}
