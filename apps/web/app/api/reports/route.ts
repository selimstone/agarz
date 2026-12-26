import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { consumeApiRateLimit, db } from "@agarz/database";
import {
  accountActivityLogs,
  reports,
  playerProfiles,
} from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createReportSchema = z
  .object({
    category: z.enum([
      "cheating",
      "harassment",
      "inappropriate-name",
      "bug",
      "other",
    ]),
    details: z.string().trim().min(10).max(2_000),
    targetUserId: z.string().uuid().optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Rapor göndermek için giriş yapmalısın." },
      { status: 401 },
    );
  }

  const parsed = createReportSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Kategori, en az 10 karakterlik açıklama ve geçerli hedef bilgisi gerekli.",
      },
      { status: 400 },
    );
  }

  try {
    const allowed = await consumeApiRateLimit(
      "report:" + user.id,
      5,
      10 * 60_000,
    );
    if (!allowed) {
      return NextResponse.json(
        { error: "10 dakika içinde en fazla 5 rapor gönderebilirsin." },
        { status: 429 },
      );
    }

    if (parsed.data.targetUserId) {
      const [target] = await db
        .select({ userId: playerProfiles.userId })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, parsed.data.targetUserId))
        .limit(1);
      if (!target)
        return NextResponse.json(
          { error: "Raporlanan oyuncu bulunamadı." },
          { status: 404 },
        );
      if (target.userId === user.id)
        return NextResponse.json(
          { error: "Kendi hesabını raporlayamazsın." },
          { status: 400 },
        );
    }

    const [created] = await db
      .insert(reports)
      .values({
        reporterUserId: user.id,
        targetUserId: parsed.data.targetUserId ?? null,
        category: parsed.data.category,
        details: parsed.data.details,
      })
      .returning({
        id: reports.id,
        status: reports.status,
        createdAt: reports.createdAt,
      });

    if (!created)
      return NextResponse.json(
        { error: "Rapor kaydedilemedi." },
        { status: 500 },
      );
    await db.insert(accountActivityLogs).values({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "report.create",
      targetType: "report",
      targetId: created.id,
      source: "report_api",
      afterState: {
        category: parsed.data.category,
        targetUserId: parsed.data.targetUserId ?? null,
        status: created.status,
      },
    });
    return NextResponse.json(
      { report: created },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Report submission failed", error);
    return NextResponse.json(
      { error: "Rapor hizmeti şu anda kullanılamıyor." },
      { status: 503 },
    );
  }
}

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });

  try {
    const rows = await db
      .select({
        id: reports.id,
        category: reports.category,
        details: reports.details,
        status: reports.status,
        createdAt: reports.createdAt,
      })
      .from(reports)
      .where(eq(reports.reporterUserId, user.id))
      .orderBy(desc(reports.createdAt))
      .limit(20);

    return NextResponse.json(
      { reports: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Own reports lookup failed", error);
    return NextResponse.json(
      { error: "Raporların alınamadı." },
      { status: 500 },
    );
  }
}
