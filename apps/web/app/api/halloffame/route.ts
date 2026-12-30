import { NextResponse } from "next/server";
import { and, asc, desc, eq, gt, inArray } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  appSettings,
  matches,
  playerProfiles,
  playerRecords,
} from "@agarz/database/schema";
import { signPrivateSkinUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const defaultRooms = [
  "ffa-1",
  "ffa-2",
  "ffa-3",
  "ffa-4",
  "ffa-5",
  "ffa-6",
  "safe-zone-1",
  "safe-zone-2",
];

function turkishAssetPath(value: string | null, siteHost: string) {
  if (!value) return value;
  const localizePath = (pathname: string) => {
    if (pathname === "/tr") return "/tr/";
    if (pathname === "/tr/" || pathname.startsWith("/tr/")) return pathname;
    return pathname === "/" ? "/tr/" : "/tr" + pathname;
  };

  if (value.startsWith("/")) return localizePath(value);
  if (!value.startsWith("http://") && !value.startsWith("https://")) {
    return value;
  }

  try {
    const url = new URL(value);
    if (url.host !== siteHost) return value;
    url.pathname = localizePath(url.pathname);
    return url.toString();
  } catch {
    return value;
  }
}

export async function GET(request: Request) {
  const siteHost = new URL(request.url).host;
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
    const rooms = hasStoredRoomMap ? configuredRooms : defaultRooms;
    const [winnerOverrideRow] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "last_winner_overrides"))
      .limit(1);
    const winnerOverrides =
      winnerOverrideRow?.value && typeof winnerOverrideRow.value === "object"
        ? (winnerOverrideRow.value as Record<string, { playerName?: unknown; updatedAt?: unknown }>)
        : {};
    const servers = await Promise.all(
      rooms.map(async (roomId) => {
        const [winner] = await db
          .select({
            userId: playerRecords.userId,
            playerName: playerRecords.playerName,
            score: playerRecords.score,
            endedAt: matches.endedAt,
            membershipNumber: playerProfiles.membershipNumber,
            isPublic: playerProfiles.isPublic,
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
              eq(playerRecords.rank, 1),
              gt(matches.endedAt, new Date(0)),
            ),
          )
          .orderBy(desc(matches.endedAt), desc(playerRecords.id))
          .limit(1);

        const [record] = await db
          .select({
            userId: playerRecords.userId,
            playerName: playerRecords.playerName,
            recordTitle: playerRecords.recordTitle,
            score: playerRecords.score,
            membershipNumber: playerProfiles.membershipNumber,
            isPublic: playerProfiles.isPublic,
            skinImageUrl: playerRecords.skinImageUrl,
            skinIsPublic: playerRecords.skinIsPublic,
          })
          .from(playerRecords)
          .leftJoin(
            playerProfiles,
            eq(playerProfiles.userId, playerRecords.userId),
          )
          .where(
            and(
              eq(playerRecords.roomId, roomId),
              eq(playerRecords.reviewStatus, "verified"),
            ),
          )
          .orderBy(
            desc(playerRecords.score),
            asc(playerRecords.createdAt),
            asc(playerRecords.id),
          )
          .limit(1);

        return {
          roomId,
          lastWinner: winner
            ? {
                playerName:
                  typeof winnerOverrides[roomId]?.playerName === "string" &&
                  (typeof winnerOverrides[roomId]?.updatedAt !== "string" ||
                    !Number.isFinite(Date.parse(winnerOverrides[roomId].updatedAt as string)) ||
                    !winner.endedAt ||
                    Date.parse(winnerOverrides[roomId].updatedAt as string) >= winner.endedAt.getTime())
                    ? winnerOverrides[roomId].playerName as string
                    : winner.userId && winner.isPublic === false
                      ? "Gizli oyuncu"
                      : winner.playerName,
                membershipNumber:
                  winner.userId && winner.isPublic === false
                    ? null
                    : winner.membershipNumber,
                score: winner.score,
              }
            : null,
          recordHolder: record
            ? {
                playerName:
                  record.userId && record.isPublic === false
                    ? "Gizli oyuncu"
                    : (record.recordTitle &&
                      record.recordTitle !== "Oyuncu" &&
                      record.recordTitle !== "Rekor"
                        ? record.recordTitle
                        : null) || record.playerName,
                membershipNumber:
                  record.userId && record.isPublic === false
                    ? null
                    : record.membershipNumber,
                score: record.score,
                skinUrl:
                  record.skinIsPublic &&
                  !(record.userId && record.isPublic === false)
                    ? turkishAssetPath(
                        await signPrivateSkinUrl(record.skinImageUrl),
                        siteHost,
                      )
                    : null,
              }
            : null,
        };
      }),
    );
    const [globalRow] = await db
      .select({
        userId: playerRecords.userId,
        playerName: playerRecords.playerName,
        recordTitle: playerRecords.recordTitle,
        score: playerRecords.score,
        membershipNumber: playerProfiles.membershipNumber,
        isPublic: playerProfiles.isPublic,
        skinImageUrl: playerRecords.skinImageUrl,
        skinIsPublic: playerRecords.skinIsPublic,
      })
      .from(playerRecords)
      .leftJoin(playerProfiles, eq(playerProfiles.userId, playerRecords.userId))
      .where(
        and(
          inArray(playerRecords.roomId, rooms),
          eq(playerRecords.reviewStatus, "verified"),
        ),
      )
      .orderBy(
        desc(playerRecords.score),
        asc(playerRecords.createdAt),
        asc(playerRecords.id),
      )
      .limit(1);

    const globalRecord = globalRow
      ? {
          playerName:
            globalRow.userId && globalRow.isPublic === false
              ? "Gizli oyuncu"
              : globalRow.recordTitle &&
                  globalRow.recordTitle !== "Oyuncu" &&
                  globalRow.recordTitle !== "Rekor"
                ? globalRow.recordTitle
                : globalRow.playerName,
          membershipNumber:
            globalRow.userId && globalRow.isPublic === false
              ? null
              : globalRow.membershipNumber,
          score: globalRow.score,
          skinUrl:
            globalRow.skinIsPublic &&
            !(globalRow.userId && globalRow.isPublic === false)
              ? turkishAssetPath(
                  await signPrivateSkinUrl(globalRow.skinImageUrl),
                  siteHost,
                )
              : null,
        }
      : null;

    return NextResponse.json(
      { servers, globalRecord },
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
