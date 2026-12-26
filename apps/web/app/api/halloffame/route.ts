import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, playerRecords } from "@agarz/database/schema";
import { signAvatarUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const rooms = ["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"];

export async function GET() {
  try {
    const servers = await Promise.all(
      rooms.map(async (roomId) => {
        const [winner] = await db
          .select({
            userId: playerRecords.userId,
            playerName: playerRecords.playerName,
            membershipNumber: playerProfiles.membershipNumber,
            isPublic: playerProfiles.isPublic,
          })
          .from(playerRecords)
          .leftJoin(
            playerProfiles,
            eq(playerProfiles.userId, playerRecords.userId),
          )
          .where(
            and(eq(playerRecords.roomId, roomId), eq(playerRecords.rank, 1)),
          )
          .orderBy(desc(playerRecords.createdAt))
          .limit(1);

        const [record] = await db
          .select({
            userId: playerRecords.userId,
            score: playerRecords.score,
            recordDisplayName: playerProfiles.recordDisplayName,
            membershipNumber: playerProfiles.membershipNumber,
            avatarPath: playerProfiles.avatarUrl,
            isPublic: playerProfiles.isPublic,
          })
          .from(playerRecords)
          .leftJoin(
            playerProfiles,
            eq(playerProfiles.userId, playerRecords.userId),
          )
          .where(eq(playerRecords.roomId, roomId))
          .orderBy(desc(playerRecords.score), desc(playerRecords.createdAt))
          .limit(1);

        return {
          roomId,
          lastWinner: winner
            ? {
                playerName: winner.isPublic
                  ? winner.playerName
                  : "Gizli oyuncu",
                membershipNumber: winner.isPublic
                  ? winner.membershipNumber
                  : null,
              }
            : null,
          recordHolder: record
            ? {
                name: record.isPublic
                  ? (record.recordDisplayName ?? "Oyuncu")
                  : "Gizli oyuncu",
                membershipNumber: record.isPublic
                  ? record.membershipNumber
                  : null,
                score: record.score,
                avatarUrl:
                  record.isPublic && record.avatarPath
                    ? await signAvatarUrl(record.avatarPath)
                    : null,
              }
            : null,
        };
      }),
    );
    return NextResponse.json(
      { servers },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Hall of fame lookup failed", error);
    return NextResponse.json(
      { error: "Onur tablosu şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
