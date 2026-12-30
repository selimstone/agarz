import { NextRequest, NextResponse } from "next/server";
import { asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  matches,
  playerProfiles,
  playerRecords,
  users,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator", "moderator"]);
  if (!access.ok) return access.response;

  try {
    // player_records stores one ranked row per participant and match. The
    // record desk must not expose every match row as a separate world record.
    // It shows only the current best verified/pending winner per room.
    const candidates = await db
      .select({
        id: playerRecords.id,
        matchId: playerRecords.matchId,
        userId: playerRecords.userId,
        playerName: playerRecords.playerName,
        recordTitle: playerRecords.recordTitle,
        roomId: playerRecords.roomId,
        score: playerRecords.score,
        rank: playerRecords.rank,
        reviewStatus: playerRecords.reviewStatus,
        reviewNote: playerRecords.reviewNote,
        reviewedAt: playerRecords.reviewedAt,
        createdAt: playerRecords.createdAt,
        publicName: playerProfiles.publicName,
        email: users.email,
        matchRoomId: matches.roomId,
        matchStartedAt: matches.startedAt,
        matchEndedAt: matches.endedAt,
        matchResult: matches.result,
      })
      .from(playerRecords)
      .innerJoin(matches, eq(matches.id, playerRecords.matchId))
      .leftJoin(playerProfiles, eq(playerProfiles.userId, playerRecords.userId))
      .leftJoin(users, eq(users.id, playerRecords.userId))
      .where(
        inArray(playerRecords.reviewStatus, ["pending", "verified"]),
      )
      .orderBy(
        asc(playerRecords.roomId),
        desc(playerRecords.score),
        asc(playerRecords.createdAt),
        asc(playerRecords.id),
      )
      .limit(2_000);

    const bestByRoom = new Map<string, (typeof candidates)[number]>();
    for (const candidate of candidates) {
      if (candidate.rank !== 1 || bestByRoom.has(candidate.roomId)) continue;
      bestByRoom.set(candidate.roomId, candidate);
    }
    const records = [...bestByRoom.values()].sort((a, b) =>
      a.roomId.localeCompare(b.roomId, undefined, { numeric: true }),
    );

    return NextResponse.json(
      {
        records,
        recordSlots: records.length,
        source: "best verified/pending rank-1 result per room",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin record review lookup failed", error);
    return NextResponse.json(
      { error: "Gerçek rekorlar alınamadı." },
      { status: 503 },
    );
  }
}
