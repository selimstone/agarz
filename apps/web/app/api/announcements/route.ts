import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt, isNull, lte, or } from "drizzle-orm";
import { db } from "@agarz/database";
import { gameAnnouncements } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function isMissingAnnouncementsTable(error: unknown) {
  const value = error as { code?: string; message?: string };
  return (
    value?.code === "42P01" || value?.message?.includes("game_announcements")
  );
}

export async function GET(_request: NextRequest) {
  try {
    const now = new Date();
    const announcements = await db
      .select({
        id: gameAnnouncements.id,
        title: gameAnnouncements.title,
        message: gameAnnouncements.message,
        subText: gameAnnouncements.subText,
        startsAt: gameAnnouncements.startsAt,
        endsAt: gameAnnouncements.endsAt,
      })
      .from(gameAnnouncements)
      .where(
        and(
          eq(gameAnnouncements.isPublished, true),
          or(
            isNull(gameAnnouncements.startsAt),
            lte(gameAnnouncements.startsAt, now),
          ),
          or(
            isNull(gameAnnouncements.endsAt),
            gt(gameAnnouncements.endsAt, now),
          ),
        ),
      )
      .orderBy(desc(gameAnnouncements.createdAt))
      .limit(3);
    return NextResponse.json(
      { announcements },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Public game announcements lookup failed", error);
    return NextResponse.json(
      {
        error: isMissingAnnouncementsTable(error)
          ? "Duyuru veritabanı tablosu eksik. Geliştirme veritabanında pnpm db:repair:admin-ffa komutunu çalıştır."
          : "Duyurular alınamıyor.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
