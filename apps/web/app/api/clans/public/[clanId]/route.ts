import { NextRequest, NextResponse } from "next/server";
import { and, asc, count, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { getRequestUser } from "@/lib/auth-session";
import {
  appSettings,
  clanMembers,
  clans,
  playerProfiles,
  playerRecords,
  skins,
} from "@agarz/database/schema";
import {
  signAvatarUrl,
  signClanImageUrl,
  signPrivateSkinUrl,
} from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const defaultRecordRooms = [
  "ffa-1",
  "ffa-2",
  "ffa-3",
  "ffa-4",
  "ffa-5",
  "ffa-6",
];

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ clanId: string }> },
) {
  const user = await getRequestUser(request).catch(() => null);
  const { clanId } = await context.params;
  const numericClanNumber = /^\d{1,18}$/.test(clanId) ? Number(clanId) : null;
  const isUuid = /^[0-9a-f-]{36}$/i.test(clanId);
  if (
    (!isUuid && numericClanNumber === null) ||
    (numericClanNumber !== null &&
      (!Number.isSafeInteger(numericClanNumber) || numericClanNumber < 1))
  )
    return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });

  const clanSelector =
    numericClanNumber !== null
      ? eq(clans.clanNumber, numericClanNumber)
      : eq(clans.id, clanId);

  try {
    const [clan] = await db
      .select({
        id: clans.id,
        clanNumber: clans.clanNumber,
        name: clans.name,
        clanImagePath: clans.imageUrl,
        tag: clans.tag,
        ownerUserId: clans.ownerUserId,
        leaderAvatarPath: playerProfiles.avatarUrl,
        leaderIsPublic: playerProfiles.isPublic,
        approvedSkinUrl: skins.imageUrl,
      })
      .from(clans)
      .leftJoin(playerProfiles, eq(playerProfiles.userId, clans.ownerUserId))
      .leftJoin(
        skins,
        and(
          eq(skins.id, playerProfiles.equippedSkinId),
          eq(skins.moderationStatus, "approved"),
          eq(skins.visibility, "public"),
        ),
      )
      .where(clanSelector)
      .limit(1);

    if (!clan)
      return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });

    const [systemRow] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "game_system"))
      .limit(1);
    const rawRooms = systemRow?.value?.rooms;
    const configuredRooms =
      rawRooms && typeof rawRooms === "object"
        ? Object.keys(rawRooms).filter((roomId) =>
            /^ffa-[1-9]\d{0,2}$/.test(roomId),
          )
        : [];
    const recordRooms = configuredRooms.length
      ? configuredRooms
      : defaultRecordRooms;

    // First find the actual global record holder in each room, using the same
    // score and tie-break order as the Hall of Fame. Only then keep holders
    // who currently belong to this clan.
    const globalRecordHolders = db
      .selectDistinctOn([playerRecords.roomId], {
        id: playerRecords.id,
        userId: playerRecords.userId,
        roomId: playerRecords.roomId,
        score: playerRecords.score,
        recordTitle: playerRecords.recordTitle,
        playerName: playerRecords.playerName,
        createdAt: playerRecords.createdAt,
      })
      .from(playerRecords)
      .where(inArray(playerRecords.roomId, recordRooms))
      .orderBy(
        playerRecords.roomId,
        desc(playerRecords.score),
        asc(playerRecords.createdAt),
        asc(playerRecords.id),
      )
      .as("global_record_holders");

    const [members, wins, records, leaderMembership] = await Promise.all([
      db
        .select({
          userId: playerProfiles.userId,
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
          isPublic: playerProfiles.isPublic,
          latestPlayerName: sql<
            string | null
          >`(SELECT latest.player_name FROM player_records AS latest WHERE latest.user_id = ${playerProfiles.userId} ORDER BY latest.created_at DESC, latest.id DESC LIMIT 1)`,
        })
        .from(clanMembers)
        .innerJoin(
          playerProfiles,
          eq(playerProfiles.userId, clanMembers.userId),
        )
        .where(eq(clanMembers.clanId, clan.id))
        .orderBy(desc(clanMembers.joinedAt)),
      db
        .select({
          id: playerRecords.id,
          roomId: playerRecords.roomId,
          score: playerRecords.score,
          playerName: playerRecords.playerName,
          createdAt: playerRecords.createdAt,
          membershipNumber: playerProfiles.membershipNumber,
          publicName: playerProfiles.publicName,
          isPublic: playerProfiles.isPublic,
        })
        .from(playerRecords)
        .innerJoin(clanMembers, eq(clanMembers.userId, playerRecords.userId))
        .innerJoin(
          playerProfiles,
          eq(playerProfiles.userId, playerRecords.userId),
        )
        .where(and(
          eq(clanMembers.clanId, clan.id),
          eq(playerRecords.rank, 1),
          gte(playerRecords.createdAt, clanMembers.joinedAt),
        ))
        .orderBy(desc(playerRecords.createdAt), desc(playerRecords.id))
        .limit(15),
      db
        .select({
          id: globalRecordHolders.id,
          roomId: globalRecordHolders.roomId,
          score: globalRecordHolders.score,
          recordTitle: globalRecordHolders.recordTitle,
          playerName: globalRecordHolders.playerName,
          createdAt: globalRecordHolders.createdAt,
          membershipNumber: playerProfiles.membershipNumber,
          publicName: playerProfiles.publicName,
          isPublic: playerProfiles.isPublic,
        })
        .from(globalRecordHolders)
        .innerJoin(
          clanMembers,
          eq(clanMembers.userId, globalRecordHolders.userId),
        )
        .innerJoin(
          playerProfiles,
          eq(playerProfiles.userId, globalRecordHolders.userId),
        )
        .where(eq(clanMembers.clanId, clan.id))
        .orderBy(asc(globalRecordHolders.roomId)),
      user
        ? db
            .select({
              role: clanMembers.role,
              membershipNumber: playerProfiles.membershipNumber,
            })
            .from(clanMembers)
            .innerJoin(
              playerProfiles,
              eq(playerProfiles.userId, clanMembers.userId),
            )
            .where(
              and(
                eq(clanMembers.clanId, clan.id),
                eq(clanMembers.userId, user.id),
              ),
            )
            .limit(1)
        : Promise.resolve([]),
    ]);

    const [winsCount] = await db
      .select({ value: count() })
      .from(playerRecords)
      .innerJoin(clanMembers, eq(clanMembers.userId, playerRecords.userId))
      .where(and(eq(clanMembers.clanId, clan.id), eq(playerRecords.rank, 1)));

    return NextResponse.json(
      {
        clan: {
          id: clan.id,
          clanNumber: String(clan.clanNumber),
          name: clan.name,
          tag: clan.tag,
          memberCount: members.length,
          wins: winsCount?.value ?? 0,
          canViewMembers: leaderMembership.length > 0,
          imageUrl: clan.clanImagePath
            ? await signClanImageUrl(clan.clanImagePath)
            : clan.approvedSkinUrl
              ? await signPrivateSkinUrl(clan.approvedSkinUrl)
              : clan.leaderIsPublic
                ? await signAvatarUrl(clan.leaderAvatarPath)
                : null,
          isLeader: leaderMembership[0]?.role === "leader",
          viewerRole: leaderMembership[0]?.role ?? null,
          viewerMembershipNumber: leaderMembership[0]?.membershipNumber ?? null,
        },
        members: leaderMembership.length ? members.map((member) => ({
          publicName: member.isPublic
            ? member.latestPlayerName || member.publicName
            : "Gizli oyuncu",
          membershipNumber: member.isPublic ? member.membershipNumber : null,
        })) : [],
records: records.map((record) => ({
  id: record.id,
  roomId: record.roomId,
  score: record.score,
  playerName: record.isPublic
    ? record.playerName
    : "Gizli oyuncu",
  recordTitle: record.isPublic
    ? record.recordTitle &&
      record.recordTitle !== "Oyuncu" &&
      record.recordTitle !== "Rekor"
      ? record.recordTitle
      : record.playerName
    : "Gizli oyuncu",
  createdAt: record.createdAt,
  membershipNumber: record.isPublic ? record.membershipNumber : null,
  profileName: record.isPublic ? record.publicName : "Gizli oyuncu",
})),
        wins: wins.map((win) => ({
          id: win.id,
          roomId: win.roomId,
          score: win.score,
          playerName: win.isPublic ? win.playerName : "Gizli oyuncu",
          createdAt: win.createdAt,
          membershipNumber: win.isPublic ? win.membershipNumber : null,
          profileName: win.isPublic ? win.publicName : "Gizli oyuncu",
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Clan profile lookup failed", error);
    return NextResponse.json(
      { error: "Klan bilgileri şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
