import { NextRequest, NextResponse } from "next/server";
import { and, asc, count, desc, eq, inArray, max, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  appSettings,
  clans,
  clanMembers,
  nameOwnerships,
  playerProfiles,
  playerRecords,
  skins,
} from "@agarz/database/schema";
import {
  signAvatarUrl,
  signClanImageUrl,
  signPrivateSkinUrl,
} from "@/lib/avatar-storage";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const membershipNumber = Number(code);
  if (
    !/^\d{1,18}$/.test(code) ||
    !Number.isSafeInteger(membershipNumber) ||
    membershipNumber < 1
  )
    return NextResponse.json(
      { error: "Böyle bir oyuncu bulunamadı.", status: "not_found" },
      {
        status: 404,
        headers: { "Cache-Control": "no-store, max-age=0" },
      },
    );
  try {
    // First read only the minimum access-control fields. Do not load names,
    // biography, avatar/skin paths, records, or clan data for hidden visitors.
    const [accessProfile] = await db
      .select({
        userId: playerProfiles.userId,
        isPublic: playerProfiles.isPublic,
      })
      .from(playerProfiles)
      .where(eq(playerProfiles.membershipNumber, membershipNumber))
      .limit(1);

    if (!accessProfile)
      return NextResponse.json(
        { error: "Böyle bir oyuncu bulunamadı.", status: "not_found" },
        {
          status: 404,
          headers: { "Cache-Control": "no-store, max-age=0" },
        },
      );

    const viewer = await getRequestUser(request);
    const isOwner = viewer?.id === accessProfile.userId;

    // Hidden visitors receive only this status response. The owner's own
    // authenticated session is allowed to load the full profile and reveal it.
    if (!accessProfile.isPublic && !isOwner)
      return NextResponse.json(
        {
          private: true,
          status: "private",
          canReport: Boolean(viewer && !isOwner),
          message: "Bu oyuncunun profili gizlenmiştir.",
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );

    const [profile] = await db
      .select({
        userId: playerProfiles.userId,
        membershipNumber: playerProfiles.membershipNumber,
        profileCode: playerProfiles.profileCode,
        publicName: playerProfiles.publicName,
        bio: playerProfiles.bio,
        avatarPath: playerProfiles.avatarUrl,
        skinImageUrl: skins.imageUrl,
        isPublic: playerProfiles.isPublic,
        createdAt: playerProfiles.createdAt,
      })
      .from(playerProfiles)
      .leftJoin(
        skins,
        and(
          eq(skins.id, playerProfiles.equippedSkinId),
          eq(skins.moderationStatus, "approved"),
          eq(skins.visibility, "public"),
        ),
      )
      .where(eq(playerProfiles.membershipNumber, membershipNumber))
      .limit(1);

    if (!profile)
      return NextResponse.json(
        { error: "Böyle bir oyuncu bulunamadı.", status: "not_found" },
        {
          status: 404,
          headers: { "Cache-Control": "no-store, max-age=0" },
        },
      );

    // Re-check the visibility value from the detail read as well, covering
    // a privacy change that races with the initial access-control query.
    if (!profile.isPublic && !isOwner)
      return NextResponse.json(
        {
          private: true,
          status: "private",
          canReport: Boolean(viewer && !isOwner),
          message: "Bu oyuncunun profili gizlenmiştir.",
        },
        { headers: { "Cache-Control": "no-store, max-age=0" } },
      );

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
    const profileRoomIds = configuredRooms.length
      ? configuredRooms
      : [
          "ffa-1",
          "ffa-2",
          "ffa-3",
          "ffa-4",
          "ffa-5",
          "ffa-6",
          "safe-zone-1",
          "safe-zone-2",
        ];

    const [[stats], wins, [clan], recordHolders, ownedNames] =
      await Promise.all([
        // Oyuncunun toplam kayıt, FFA galibiyet ve en yüksek skor istatistikleri
        db
          .select({
            records: count(),
            wins: count(
              sql`CASE
            WHEN ${playerRecords.rank} = 1
            AND ${playerRecords.roomId} ~ '^ffa-[1-6]$'
            THEN 1
          END`,
            ),
            bestScore: max(playerRecords.score),
          })
          .from(playerRecords)
          .where(eq(playerRecords.userId, profile.userId)),

        // Son 10 FFA galibiyeti
        db
          .select({
            id: playerRecords.id,
            roomId: playerRecords.roomId,
            score: playerRecords.score,
            playerName: playerRecords.playerName,
            createdAt: playerRecords.createdAt,
          })
          .from(playerRecords)
          .where(
            and(
              eq(playerRecords.userId, profile.userId),
              eq(playerRecords.rank, 1),
              sql`${playerRecords.roomId} ~ '^ffa-[1-6]$'`,
            ),
          )
          .orderBy(desc(playerRecords.createdAt))
          .limit(10),

        // Oyuncunun klanı
        db
          .select({
            id: clans.id,
            clanNumber: clans.clanNumber,
            name: clans.name,
            tag: clans.tag,
            imagePath: clans.imageUrl,
          })
          .from(clanMembers)
          .innerJoin(clans, eq(clans.id, clanMembers.clanId))
          .where(eq(clanMembers.userId, profile.userId))
          .limit(1),

        // Her oyun odasının en yüksek skorunu tek sorguda getir
        db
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
          .where(inArray(playerRecords.roomId, profileRoomIds))
          .orderBy(
            playerRecords.roomId,
            desc(playerRecords.score),
            asc(playerRecords.createdAt),
            asc(playerRecords.id),
          ),

        // Oyuncunun sahip olduğu isimler
        db
          .select({ name: nameOwnerships.name })
          .from(nameOwnerships)
          .where(eq(nameOwnerships.ownerUserId, profile.userId))
          .orderBy(
            asc(nameOwnerships.sortOrder),
            desc(nameOwnerships.createdAt),
            asc(nameOwnerships.id),
          ),
      ]);

    const recordOwnerships = recordHolders
      .filter((holder) => holder.userId === profile.userId)
      .map((holder) => ({
        id: holder.id,
        roomId: holder.roomId,
        score: holder.score,
        recordTitle:
          holder.recordTitle &&
          holder.recordTitle !== "Oyuncu" &&
          holder.recordTitle !== "Rekor"
            ? holder.recordTitle
            : holder.playerName,
        createdAt: holder.createdAt,
      }));

    const profileClan = clan
      ? {
          id: clan.id,
          clanNumber: clan.clanNumber,
          name: clan.name,
          tag: clan.tag,
          imageUrl: await signClanImageUrl(clan.imagePath),
        }
      : null;

    return NextResponse.json(
      {
        private: false,
        isOwner,
        canReport: Boolean(viewer && !isOwner),
        profile: {
          membershipNumber: profile.membershipNumber,
          profileCode: profile.profileCode,
          publicName: profile.publicName,
          clan: profileClan,
          bio: profile.bio,
          avatarUrl: await signAvatarUrl(profile.avatarPath),
          skinUrl: await signPrivateSkinUrl(profile.skinImageUrl),
          isPublic: profile.isPublic,
          createdAt: profile.createdAt,
          stats: {
            records: stats?.records ?? 0,
            wins: stats?.wins ?? 0,
            bestScore: stats?.bestScore ?? 0,
          },
          wins,
          registeredNames: ownedNames.map((entry) => entry.name),
          recordOwnerships: recordOwnerships.filter(
            (
              entry,
            ): entry is {
              id: string;
              roomId: string;
              score: number;
              recordTitle: string;
              createdAt: Date;
            } => entry !== null,
          ),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Public profile lookup failed", error);
    return NextResponse.json(
      { error: "Profil şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
