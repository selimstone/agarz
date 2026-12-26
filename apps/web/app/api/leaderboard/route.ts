import { NextRequest, NextResponse } from "next/server";
import { count, desc, isNotNull, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerRecords } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const rows = await db
      .select({
        userId: playerRecords.userId,
        playerName: sql<string>`MAX(${playerRecords.playerName})`,
        totalScore: sql<string>`COALESCE(SUM(${playerRecords.score}), 0)::text`,
        bestScore: sql<string>`COALESCE(MAX(${playerRecords.score}), 0)::text`,
        matchesPlayed: count(playerRecords.id),
        firstRecordAt: sql<Date>`MIN(${playerRecords.createdAt})`,
      })
      .from(playerRecords)
      .where(isNotNull(playerRecords.userId))
      .groupBy(playerRecords.userId)
      .orderBy(
        desc(sql`SUM(${playerRecords.score})`),
        desc(sql`MAX(${playerRecords.score})`),
      )
      .limit(100);

    return NextResponse.json(
      {
        leaderboard: rows.map((row, index) => ({
          rank: index + 1,
          userId: row.userId,
          playerName: row.playerName,
          totalScore: Number(row.totalScore),
          bestScore: Number(row.bestScore),
          matchesPlayed: row.matchesPlayed,
          firstRecordAt: row.firstRecordAt,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Global leaderboard lookup failed", error);
    return NextResponse.json(
      { error: "Küresel skor tablosu şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
