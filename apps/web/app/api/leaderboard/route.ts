import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, playerRecords } from "@agarz/database/schema";
import { signAvatarUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const rows = await db
      .select({
        userId: playerRecords.userId,
        playerName: playerProfiles.publicName,
        membershipNumber: playerProfiles.membershipNumber,
        avatarPath: playerProfiles.avatarUrl,
        wins: count(playerRecords.id),
      })
      .from(playerRecords)
      .innerJoin(
        playerProfiles,
        eq(playerProfiles.userId, playerRecords.userId),
      )
      .where(
        and(
          eq(playerRecords.rank, 1),
          eq(playerProfiles.isPublic, true),
          isNotNull(playerRecords.userId),
        ),
      )
      .groupBy(
        playerRecords.userId,
        playerProfiles.publicName,
        playerProfiles.membershipNumber,
        playerProfiles.avatarUrl,
      )
      .orderBy(
        desc(count(playerRecords.id)),
        desc(playerProfiles.membershipNumber),
      )
      .limit(100);

    const leaderboard = await Promise.all(
      rows.map(async (row, index) => ({
        rank: index + 1,
        userId: row.userId,
        membershipNumber: row.membershipNumber,
        playerName: row.playerName,
        avatarUrl: await signAvatarUrl(row.avatarPath),
        wins: row.wins,
      })),
    );

    return NextResponse.json(
      { leaderboard },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Global wins leaderboard lookup failed", error);
    return NextResponse.json(
      { error: "En iyi oyuncular listesi şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
