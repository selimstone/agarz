import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { matches, playerRecords } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const rows = await db
      .select({
        id: matches.id,
        roomId: matches.roomId,
        startedAt: matches.startedAt,
        endedAt: matches.endedAt,
        result: matches.result,
      })
      .from(matches)
      .where(
        and(
          isNotNull(matches.endedAt),
          sql`${matches.result}->>'status' = 'completed'`,
        ),
      )
      .orderBy(desc(matches.startedAt))
      .limit(40);

    const results = await Promise.all(
      rows.map(async (match) => {
        const [top] = await db
          .select({
            playerName: playerRecords.playerName,
            score: playerRecords.score,
          })
          .from(playerRecords)
          .where(eq(playerRecords.matchId, match.id))
          .orderBy(asc(playerRecords.rank))
          .limit(1);
        return {
          ...match,
          topPlayer: top?.playerName ?? null,
          topScore: top?.score ?? 0,
        };
      }),
    );
    return NextResponse.json(
      { replays: results },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Replay catalog lookup failed", error);
    return NextResponse.json(
      { error: "Replay listesi alınamadı." },
      { status: 503 },
    );
  }
}
