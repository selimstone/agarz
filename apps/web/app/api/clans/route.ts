import { NextRequest, NextResponse } from "next/server";
import { count, desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  clanMembers,
  clans,
  playerProfiles,
  playerRecords,
} from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const user = await getRequestUser(_request);
    const rows = await db
      .select({
        id: clans.id,
        name: clans.name,
        tag: clans.tag,
        ownerUserId: clans.ownerUserId,
        createdAt: clans.createdAt,
        ownerName: playerProfiles.publicName,
      })
      .from(clans)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clans.ownerUserId))
      .orderBy(desc(clans.createdAt))
      .limit(60);

    const userMembershipRows = user
      ? await db
          .select({
            clanId: clanMembers.clanId,
            userId: clanMembers.userId,
            publicName: playerProfiles.publicName,
            role: clanMembers.role,
          })
          .from(clanMembers)
          .innerJoin(
            playerProfiles,
            eq(playerProfiles.userId, clanMembers.userId),
          )
          .where(eq(clanMembers.userId, user.id))
          .limit(1)
      : [];
    const myMembership = userMembershipRows[0] ?? null;
    const clanIds = [
      ...new Set([
        ...rows.map((row) => row.id),
        ...(myMembership ? [myMembership.clanId] : []),
      ]),
    ];
    const memberships = clanIds.length
      ? await db
          .select({
            clanId: clanMembers.clanId,
            userId: clanMembers.userId,
            publicName: playerProfiles.publicName,
            role: clanMembers.role,
          })
          .from(clanMembers)
          .innerJoin(
            playerProfiles,
            eq(playerProfiles.userId, clanMembers.userId),
          )
          .where(inArray(clanMembers.clanId, clanIds))
      : [];
    let allRows = rows;
    if (myMembership && !rows.some((row) => row.id === myMembership.clanId)) {
      const [myClan] = await db
        .select({
          id: clans.id,
          name: clans.name,
          tag: clans.tag,
          ownerUserId: clans.ownerUserId,
          createdAt: clans.createdAt,
          ownerName: playerProfiles.publicName,
        })
        .from(clans)
        .innerJoin(playerProfiles, eq(playerProfiles.userId, clans.ownerUserId))
        .where(eq(clans.id, myMembership.clanId))
        .limit(1);
      if (myClan) allRows = [...rows, myClan];
    }

    const topClans = await db
      .select({
        clanId: clans.id,
        name: clans.name,
        tag: clans.tag,
        memberCount: sql<number>`COUNT(DISTINCT ${clanMembers.userId})`,
        totalScore: sql<string>`COALESCE(SUM(${playerRecords.score}), 0)::text`,
        matchesPlayed: count(playerRecords.id),
      })
      .from(clans)
      .innerJoin(clanMembers, eq(clanMembers.clanId, clans.id))
      .leftJoin(playerRecords, eq(playerRecords.userId, clanMembers.userId))
      .groupBy(clans.id, clans.name, clans.tag)
      .orderBy(desc(sql`COALESCE(SUM(${playerRecords.score}), 0)`))
      .limit(20);

    const memberGroups = new Map<string, typeof memberships>();
    for (const member of memberships) {
      const group = memberGroups.get(member.clanId) ?? [];
      group.push(member);
      memberGroups.set(member.clanId, group);
    }
    return NextResponse.json(
      {
        clans: allRows.map((clan) => ({
          ...clan,
          members: (memberGroups.get(clan.id) ?? []).slice(0, 12),
          memberCount: (memberGroups.get(clan.id) ?? []).length,
        })),
        myMembership,
        topClans: topClans.map((clan, index) => ({
          rank: index + 1,
          ...clan,
          totalScore: Number(clan.totalScore),
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Clan list failed", error);
    return NextResponse.json(
      { error: "Klanlar yüklenemedi." },
      { status: 503 },
    );
  }
}
