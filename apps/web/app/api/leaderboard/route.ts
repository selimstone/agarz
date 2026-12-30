import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  appSettings,
  playerProfiles,
  playerRecords,
  skins,
} from "@agarz/database/schema";
import { signAvatarUrl, signPrivateSkinUrl } from "@/lib/avatar-storage";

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
    const roomIds = configuredRooms.length ? configuredRooms : defaultRoomIds;
    const rows = await db
      .select({
        userId: playerRecords.userId,
        playerName: sql<string>`(SELECT latest.player_name FROM player_records AS latest WHERE latest.user_id = ${playerRecords.userId} ORDER BY latest.created_at DESC, latest.id DESC LIMIT 1)`,
        membershipNumber: playerProfiles.membershipNumber,
        avatarPath: playerProfiles.avatarUrl,
        approvedSkinUrl: skins.imageUrl,
        wins: count(playerRecords.id),
      })
      .from(playerRecords)
      .innerJoin(
        playerProfiles,
        eq(playerProfiles.userId, playerRecords.userId),
      )
      .leftJoin(
        skins,
        and(
          eq(skins.id, playerProfiles.equippedSkinId),
          eq(skins.isActive, true),
          eq(skins.moderationStatus, "approved"),
          eq(skins.visibility, "public"),
        ),
      )
      .where(
        and(
          eq(playerRecords.rank, 1),
          eq(playerRecords.reviewStatus, "verified"),
          inArray(playerRecords.roomId, roomIds),
          eq(playerProfiles.isPublic, true),
          isNotNull(playerRecords.userId),
        ),
      )
      .groupBy(
        playerRecords.userId,
        playerProfiles.membershipNumber,
        playerProfiles.avatarUrl,
        skins.imageUrl,
      )
      .orderBy(
        desc(count(playerRecords.id)),
        desc(playerProfiles.membershipNumber),
      )
      .limit(99);

    const leaderboard = await Promise.all(
      rows.map(async (row, index) => ({
        rank: index + 1,
        userId: row.userId,
        membershipNumber: row.membershipNumber,
        playerName: row.playerName || "Oyuncu",
        avatarUrl: row.approvedSkinUrl
          ? await signPrivateSkinUrl(row.approvedSkinUrl)
          : await signAvatarUrl(row.avatarPath),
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
