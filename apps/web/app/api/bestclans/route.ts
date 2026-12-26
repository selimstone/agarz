import { NextResponse } from "next/server";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { clanMembers, clans, playerProfiles } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db
      .select({
        id: clans.id,
        name: clans.name,
        tag: clans.tag,
        ownerName: playerProfiles.publicName,
        ownerMembershipNumber: playerProfiles.membershipNumber,
        memberCount: count(clanMembers.userId),
      })
      .from(clans)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clans.ownerUserId))
      .leftJoin(clanMembers, eq(clanMembers.clanId, clans.id))
      .where(eq(playerProfiles.isPublic, true))
      .groupBy(
        clans.id,
        clans.name,
        clans.tag,
        playerProfiles.publicName,
        playerProfiles.membershipNumber,
      )
      .orderBy(desc(count(clanMembers.userId)), clans.name)
      .limit(100);
    return NextResponse.json(
      { clans: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Best clans lookup failed", error);
    return NextResponse.json(
      { error: "Klan sıralaması alınamadı." },
      { status: 503 },
    );
  }
}
