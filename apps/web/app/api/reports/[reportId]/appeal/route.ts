import { and, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { consumeApiRateLimit, db } from "@agarz/database";
import { accountActivityLogs, reports } from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const appealSchema = z
  .object({
    message: z.string().trim().min(10).max(1_000),
  })
  .strict();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reportId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "İtiraz göndermek için giriş yapmalısın." }, { status: 401 });

  const { reportId } = await context.params;
  if (!z.string().uuid().safeParse(reportId).success)
    return NextResponse.json({ error: "Geçersiz rapor kimliği." }, { status: 400 });
  const parsed = appealSchema.safeParse(await readJsonBody(request, 2_048));
  if (!parsed.success)
    return NextResponse.json(
      { error: "İtiraz açıklaması en az 10 karakter olmalı." },
      { status: 400 },
    );

  try {
    const [report] = await db
      .select({
        id: reports.id,
        reporterUserId: reports.reporterUserId,
        status: reports.status,
        resolvedAt: reports.resolvedAt,
        resolvedByUserId: reports.resolvedByUserId,
      })
      .from(reports)
      .where(eq(reports.id, reportId))
      .limit(1);
    if (!report || report.reporterUserId !== user.id)
      return NextResponse.json({ error: "Rapor bulunamadı." }, { status: 404 });
    if (report.status !== "resolved" && report.status !== "dismissed")
      return NextResponse.json(
        { error: "Yalnızca karara bağlanmış raporlara itiraz edebilirsin." },
        { status: 409 },
      );

    const [existingAppeal] = await db
      .select({ id: accountActivityLogs.id })
      .from(accountActivityLogs)
      .where(
        and(
          eq(accountActivityLogs.action, "report.appeal"),
          eq(accountActivityLogs.targetType, "report"),
          eq(accountActivityLogs.targetId, reportId),
        ),
      )
      .limit(1);
    if (existingAppeal)
      return NextResponse.json(
        { error: "Bu rapor için daha önce itiraz gönderilmiş." },
        { status: 409 },
      );

    const allowed = await consumeApiRateLimit(
      "report-appeal:" + user.id,
      3,
      60 * 60_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Bir saat içinde en fazla 3 itiraz gönderebilirsin." },
        { status: 429 },
      );

    await db.transaction(async (tx) => {
      await tx
        .update(reports)
        .set({
          status: "reviewing",
          resolvedAt: null,
          resolvedByUserId: null,
        })
        .where(eq(reports.id, reportId));
      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "report.appeal",
        targetType: "report",
        targetId: reportId,
        source: "report_api",
        beforeState: {
          status: report.status,
          resolvedAt: report.resolvedAt?.toISOString() ?? null,
          resolvedByUserId: report.resolvedByUserId,
        },
        afterState: {
          status: "reviewing",
          message: parsed.data.message,
        },
      });
    });

    return NextResponse.json(
      { success: true, status: "reviewing" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Report appeal submission failed", error);
    return NextResponse.json(
      { error: "İtiraz şu anda kaydedilemedi." },
      { status: 503 },
    );
  }
}
