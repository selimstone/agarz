import { NextRequest, NextResponse } from "next/server";
import { and, asc, desc, eq, inArray, isNotNull, ne } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  appSettings,
  playerProfiles,
  playerRecords,
} from "@agarz/database/schema";
import { signAvatarUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const defaultRoomIds = [
  "ffa-1",
  "ffa-2",
  "ffa-3",
  "ffa-4",
  "ffa-5",
  "ffa-6",
  "safe-zone-1",
  "safe-zone-2",
];

export async function GET(_request: NextRequest) {
  try {
    const [systemRow] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "game_system"))
      .limit(1);
    const rawRooms = systemRow?.value?.rooms;
    const configuredRooms =
      rawRooms && typeof rawRooms === "object"
        ? Object.keys(rawRooms).filter((roomId) =>
            /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/.test(roomId),
          )
        : [];
    const hasStoredRoomMap = Boolean(
      rawRooms && typeof rawRooms === "object" && !Array.isArray(rawRooms),
    );
    const roomIds = hasStoredRoomMap ? configuredRooms : defaultRoomIds;
    const rows = await db
      .selectDistinctOn([playerRecords.roomId], {
        roomId: playerRecords.roomId,
        userId: playerRecords.userId,
        playerName: playerRecords.playerName,
        score: playerRecords.score,
        createdAt: playerRecords.createdAt,
        recordTitle: playerRecords.recordTitle,
        membershipNumber: playerProfiles.membershipNumber,
        profileName: playerProfiles.publicName,
        avatarPath: playerProfiles.avatarUrl,
        isPublic: playerProfiles.isPublic,
      })
      .from(playerRecords)
      .leftJoin(playerProfiles, eq(playerProfiles.userId, playerRecords.userId))
      .where(
        and(
          isNotNull(playerRecords.userId),
          eq(playerRecords.reviewStatus, "verified"),
          inArray(playerRecords.roomId, roomIds),
        ),
      )
      .orderBy(
        asc(playerRecords.roomId),
        desc(playerRecords.score),
        asc(playerRecords.createdAt),
        asc(playerRecords.id),
      );

    const records = await Promise.all(
      rows.map(async (row) => {
        const visible = row.isPublic === true && row.membershipNumber !== null;
        if (!visible) return null;
        return {
          roomId: row.roomId,
          score: row.score,
          recordTitle: row.recordTitle,
          createdAt: row.createdAt,
          playerName: visible
            ? row.recordTitle &&
              row.recordTitle !== "Oyuncu" &&
              row.recordTitle !== "Rekor"
              ? row.recordTitle
              : row.playerName
            : "Gizli oyuncu",
          membershipNumber: visible ? row.membershipNumber : null,
          avatarUrl: visible ? await signAvatarUrl(row.avatarPath) : null,
          isPublic: visible,
        };
      }),
    );

    const publicRecords = records.filter((record) => record !== null);
    return NextResponse.json(
      { records: publicRecords },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Room record lookup failed", error);
    return NextResponse.json(
      { error: "Son rekorlar şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
