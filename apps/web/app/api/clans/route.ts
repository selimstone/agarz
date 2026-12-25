import { NextRequest, NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@agarz/database";
import { clanMembers, clans, playerProfiles } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const user = await getRequestUser(_request);
    const rows = await db.select({
      id: clans.id,
      name: clans.name,
      tag: clans.tag,
      ownerUserId: clans.ownerUserId,
      createdAt: clans.createdAt,
      ownerName: playerProfiles.publicName,
    }).from(clans)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clans.ownerUserId))
      .orderBy(desc(clans.createdAt)).limit(60);

    const clanIds = rows.map((row) => row.id);
    const memberships = clanIds.length
      ? await db.select({
          clanId: clanMembers.clanId,
          userId: clanMembers.userId,
          publicName: playerProfiles.publicName,
          role: clanMembers.role,
        }).from(clanMembers)
          .innerJoin(playerProfiles, eq(playerProfiles.userId, clanMembers.userId))
          .where(inArray(clanMembers.clanId, clanIds))
      : [];
    const myMembership = user
      ? memberships.find((membership) => membership.userId === user.id) ?? null
      : null;

    const memberGroups = new Map<string, typeof memberships>();
    for (const member of memberships) {
      const group = memberGroups.get(member.clanId) ?? [];
      group.push(member);
      memberGroups.set(member.clanId, group);
    }
    return NextResponse.json({
      clans: rows.map((clan) => ({
        ...clan,
        members: (memberGroups.get(clan.id) ?? []).slice(0, 12),
        memberCount: (memberGroups.get(clan.id) ?? []).length,
      })),
      myMembership,
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Clan list failed", error);
    return NextResponse.json({ error: "Klanlar yüklenemedi." }, { status: 503 });
  }
}
