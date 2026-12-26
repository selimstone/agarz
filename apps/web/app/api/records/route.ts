import { NextRequest, NextResponse } from "next/server";
import { asc, desc, eq, isNotNull } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, playerRecords } from "@agarz/database/schema";
import { signAvatarUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const rows = await db
      .selectDistinctOn([playerRecords.roomId], {
        roomId: playerRecords.roomId,
        userId: playerRecords.userId,
        playerName: playerRecords.playerName,
        score: playerRecords.score,
        createdAt: playerRecords.createdAt,
        membershipNumber: playerProfiles.membershipNumber,
        profileName: playerProfiles.publicName,
        avatarPath: playerProfiles.avatarUrl,
        isPublic: playerProfiles.isPublic,
      })
      .from(playerRecords)
      .leftJoin(playerProfiles, eq(playerProfiles.userId, playerRecords.userId))
      .where(isNotNull(playerRecords.userId))
      .orderBy(
        asc(playerRecords.roomId),
        desc(playerRecords.score),
        asc(playerRecords.createdAt),
      );

    const records = await Promise.all(rows.map(async (row) => {
      const visible = row.isPublic === true && row.membershipNumber !== null;
      return {
        roomId: row.roomId,
        score: row.score,
        createdAt: row.createdAt,
        playerName: visible ? row.profileName ?? row.playerName : "Gizli oyuncu",
        membershipNumber: visible ? row.membershipNumber : null,
        avatarUrl: visible ? await signAvatarUrl(row.avatarPath) : null,
        isPublic: visible,
      };
    }));

    return NextResponse.json({ records }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Room record lookup failed", error);
    return NextResponse.json({ error: "Son rekorlar şu anda alınamıyor." }, { status: 503 });
  }
}
