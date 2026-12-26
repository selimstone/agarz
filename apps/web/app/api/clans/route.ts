import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { clanMembers, clans, playerProfiles } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Klan yönetimi için giriş yapmalısın." },
      { status: 401 },
    );
  }

  try {
    const [membership] = await db
      .select({
        clanId: clanMembers.clanId,
        userId: clanMembers.userId,
        publicName: playerProfiles.publicName,
        role: clanMembers.role,
      })
      .from(clanMembers)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clanMembers.userId))
      .where(eq(clanMembers.userId, user.id))
      .limit(1);

    if (!membership) {
      return NextResponse.json(
        { clans: [], myMembership: null, topClans: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const [clan] = await db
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
      .where(eq(clans.id, membership.clanId))
      .limit(1);

    if (!clan) {
      return NextResponse.json(
        { clans: [], myMembership: null, topClans: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const members = await db
      .select({
        clanId: clanMembers.clanId,
        userId: clanMembers.userId,
        publicName: playerProfiles.publicName,
        role: clanMembers.role,
      })
      .from(clanMembers)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clanMembers.userId))
      .where(eq(clanMembers.clanId, membership.clanId));

    return NextResponse.json(
      {
        clans: [
          {
            ...clan,
            members: members.slice(0, 50),
            memberCount: members.length,
          },
        ],
        myMembership: membership,
        topClans: [],
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Account clan lookup failed", error);
    return NextResponse.json(
      { error: "Klan bilgisi alınamadı." },
      { status: 503 },
    );
  }
}
