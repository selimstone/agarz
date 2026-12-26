import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, gt, isNotNull, max, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { matches, playerProfiles, playerRecords } from "@agarz/database/schema";
import { createAvatarSignedUrl } from "@/lib/supabase-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const winsExpression = count(
      sql.raw("CASE WHEN player_records.rank = 1 THEN 1 END"),
    );
    const rows = await db
      .select({
        userId: playerProfiles.userId,
        membershipNumber: playerProfiles.membershipNumber,
        playerName: playerProfiles.publicName,
        avatarPath: playerProfiles.avatarUrl,
        wins: winsExpression,
        bestScore: max(playerRecords.score),
      })
      .from(playerRecords)
      .innerJoin(matches, eq(matches.id, playerRecords.matchId))
      .innerJoin(
        playerProfiles,
        eq(playerProfiles.userId, playerRecords.userId),
      )
      .where(
        and(
          isNotNull(matches.endedAt),
          eq(playerProfiles.isPublic, true),
          sql.raw("matches.result->>'status' = 'completed'"),
        ),
      )
      .groupBy(
        playerProfiles.userId,
        playerProfiles.membershipNumber,
        playerProfiles.publicName,
        playerProfiles.avatarUrl,
      )
      .having(gt(winsExpression, 0))
      .orderBy(
        desc(winsExpression),
        desc(max(playerRecords.score)),
        playerProfiles.membershipNumber,
      )
      .limit(100);

    const leaderboard = await Promise.all(
      rows.map(async (row, index) => ({
        rank: index + 1,
        userId: row.userId,
        membershipNumber: row.membershipNumber,
        playerName: row.playerName,
        avatarUrl: await createAvatarSignedUrl(row.avatarPath),
        wins: row.wins,
        bestScore: Number(row.bestScore ?? 0),
      })),
    );
    return NextResponse.json(
      { leaderboard },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Wins leaderboard lookup failed", error);
    return NextResponse.json(
      { error: "Galibiyet sıralaması şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
