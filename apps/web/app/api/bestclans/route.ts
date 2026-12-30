import { NextResponse } from "next/server";
import { count, desc, eq, and, gte, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import {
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

export async function GET() {
  try {
    const rows = await db
      .select({
        id: clans.id,
        clanNumber: clans.clanNumber,
        clanImagePath: clans.imageUrl,
        name: clans.name,
        tag: clans.tag,
        avatarPath: playerProfiles.avatarUrl,
        leaderIsPublic: playerProfiles.isPublic,
        approvedSkinUrl: skins.imageUrl,
        members: count(sql`DISTINCT ${clanMembers.userId}`),
        wins: count(playerRecords.id),
      })
      .from(clans)
      .innerJoin(clanMembers, eq(clanMembers.clanId, clans.id))
      .leftJoin(playerProfiles, eq(playerProfiles.userId, clans.ownerUserId))
      .leftJoin(
        skins,
        and(
          eq(skins.id, playerProfiles.equippedSkinId),
          eq(skins.moderationStatus, "approved"),
          eq(skins.visibility, "public"),
        ),
      )
      .leftJoin(
        playerRecords,
        and(
          eq(playerRecords.userId, clanMembers.userId),
          eq(playerRecords.rank, 1),
          gte(playerRecords.createdAt, clanMembers.joinedAt),
        ),
      )
      .groupBy(
        clans.id,
        clans.name,
        clans.tag,
        clans.clanNumber,
        clans.imageUrl,
        playerProfiles.avatarUrl,
        playerProfiles.isPublic,
        skins.imageUrl,
      )
      .orderBy(
        desc(count(playerRecords.id)),
        desc(count(sql`DISTINCT ${clanMembers.userId}`)),
        desc(clans.createdAt),
      )
      .limit(99);

    const result = await Promise.all(
      rows.map(async (row, index) => ({
        id: row.id,
        clanNumber: String(row.clanNumber),
        name: row.name,
        tag: row.tag,
        members: row.members,
        wins: row.wins,
        rank: index + 1,
        imageUrl: row.clanImagePath
          ? await signClanImageUrl(row.clanImagePath)
          : row.approvedSkinUrl
            ? await signPrivateSkinUrl(row.approvedSkinUrl)
            : row.leaderIsPublic
              ? await signAvatarUrl(row.avatarPath)
              : null,
      })),
    );
    return NextResponse.json(
      { clans: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Best clans lookup failed", error);
    return NextResponse.json(
      { error: "En iyi klanlar şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
