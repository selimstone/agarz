import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt, isNull, lte, or } from "drizzle-orm";
import { db } from "@agarz/database";
import { gameAnnouncements } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const now = new Date();
    const announcements = await db
      .select({
        id: gameAnnouncements.id,
        title: gameAnnouncements.title,
        message: gameAnnouncements.message,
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
      { error: "Duyurular alınamıyor." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
