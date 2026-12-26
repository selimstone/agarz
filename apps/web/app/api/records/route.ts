import { NextResponse } from "next/server";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { matches, playerProfiles, playerRecords } from "@agarz/database/schema";
import { createAvatarSignedUrl } from "@/lib/supabase-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rooms = ["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"] as const;

export async function GET() {
  try {
    const records = await Promise.all(
      rooms.map(async (roomId) => {
        const [row] = await db
          .select({
            recordPlayerName: playerRecords.playerName,
            playerName: playerProfiles.publicName,
            membershipNumber: playerProfiles.membershipNumber,
            avatarPath: playerProfiles.avatarUrl,
            isPublic: playerProfiles.isPublic,
            score: playerRecords.score,
            achievedAt: playerRecords.createdAt,
          })
          .from(playerRecords)
          .innerJoin(matches, eq(matches.id, playerRecords.matchId))
          .leftJoin(
            playerProfiles,
            eq(playerProfiles.userId, playerRecords.userId),
          )
          .where(
            and(
              eq(playerRecords.roomId, roomId),
              isNotNull(matches.endedAt),
              sql.raw("matches.result->>'status' = 'completed'"),
            ),
          )
          .orderBy(desc(playerRecords.score), desc(playerRecords.createdAt))
          .limit(1);

        if (!row) {
          return {
            roomId,
            playerName: null,
            membershipNumber: null,
            avatarUrl: null,
            profileHidden: false,
            score: null,
            achievedAt: null,
          };
        }
        const hidden = row.isPublic === false;
        return {
          roomId,
          playerName: hidden
            ? "Gizli Oyuncu"
            : (row.playerName ?? row.recordPlayerName),
          membershipNumber: hidden ? null : row.membershipNumber,
          avatarUrl: hidden
            ? null
            : await createAvatarSignedUrl(row.avatarPath),
          profileHidden: hidden,
          score: row.score,
          achievedAt: row.achievedAt,
        };
      }),
    );
    return NextResponse.json(
      { records },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Room records lookup failed", error);
    return NextResponse.json(
      { error: "FFA rekorları şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
