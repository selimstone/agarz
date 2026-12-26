import { NextResponse } from "next/server";
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { matches, playerProfiles, playerRecords } from "@agarz/database/schema";
import { createAvatarSignedUrl } from "@/lib/supabase-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rooms = ["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"] as const;

export async function GET() {
  try {
    const rows = await db
      .select({
        roomId: playerRecords.roomId,
        playerName: playerProfiles.publicName,
        membershipNumber: playerProfiles.membershipNumber,
        avatarPath: playerProfiles.avatarUrl,
        isPublic: playerProfiles.isPublic,
        score: playerRecords.score,
        achievedAt: playerRecords.createdAt,
      })
      .from(playerRecords)
      .innerJoin(matches, eq(matches.id, playerRecords.matchId))
      .innerJoin(playerProfiles, eq(playerProfiles.userId, playerRecords.userId))
      .where(
        and(
          inArray(playerRecords.roomId, [...rooms]),
          isNotNull(matches.endedAt),
          sql\`\${matches.result}->>'status' = 'completed'\`,
        ),
      )
      .orderBy(desc(playerRecords.score), desc(playerRecords.createdAt))
      .limit(2_000);

    const bestByRoom = new Map<string, (typeof rows)[number]>();
    for (const row of rows) {
      if (!bestByRoom.has(row.roomId)) bestByRoom.set(row.roomId, row);
    }
    const records = await Promise.all(
      rooms.map(async (roomId) => {
        const row = bestByRoom.get(roomId);
        if (!row) {
          return {
            roomId,
            playerName: null,
            membershipNumber: null,
            avatarUrl: null,
            score: null,
            achievedAt: null,
          };
        }
        return {
          roomId,
          playerName: row.isPublic ? row.playerName : "Gizli Oyuncu",
          membershipNumber: row.isPublic ? row.membershipNumber : null,
          avatarUrl: row.isPublic ? await createAvatarSignedUrl(row.avatarPath) : null,
          score: row.score,
          achievedAt: row.achievedAt,
        };
      }),
    );
    return NextResponse.json({ records }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Room records lookup failed", error);
    return NextResponse.json({ error: "FFA rekorları şu anda alınamıyor." }, { status: 503 });
  }
}
