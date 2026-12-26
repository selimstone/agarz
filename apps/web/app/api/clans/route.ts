import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  clanJoinRequests,
  clanMembers,
  clans,
  playerProfiles,
} from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klan yönetimi için giriş yapmalısın." },
      { status: 401 },
    );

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
      const outgoingRequests = await db
        .select({
          id: clanJoinRequests.id,
          status: clanJoinRequests.status,
          createdAt: clanJoinRequests.createdAt,
          clanName: clans.name,
          tag: clans.tag,
        })
        .from(clanJoinRequests)
        .innerJoin(clans, eq(clans.id, clanJoinRequests.clanId))
        .where(
          and(
            eq(clanJoinRequests.userId, user.id),
            eq(clanJoinRequests.status, "pending"),
          ),
        )
        .orderBy(desc(clanJoinRequests.createdAt));
      return NextResponse.json(
        {
          clans: [],
          myMembership: null,
          incomingRequests: [],
          outgoingRequests,
        },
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

    if (!clan)
      return NextResponse.json({
        clans: [],
        myMembership: null,
        incomingRequests: [],
        outgoingRequests: [],
      });

    const [members, outgoingRequests] = await Promise.all([
      db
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
        .where(eq(clanMembers.clanId, membership.clanId)),
      db
        .select({
          id: clanJoinRequests.id,
          status: clanJoinRequests.status,
          createdAt: clanJoinRequests.createdAt,
          clanName: clans.name,
          tag: clans.tag,
        })
        .from(clanJoinRequests)
        .innerJoin(clans, eq(clans.id, clanJoinRequests.clanId))
        .where(
          and(
            eq(clanJoinRequests.userId, user.id),
            eq(clanJoinRequests.status, "pending"),
          ),
        )
        .orderBy(desc(clanJoinRequests.createdAt)),
    ]);

    const incomingRequests = ["leader", "officer"].includes(membership.role)
      ? await db
          .select({
            id: clanJoinRequests.id,
            userId: clanJoinRequests.userId,
            publicName: playerProfiles.publicName,
            createdAt: clanJoinRequests.createdAt,
          })
          .from(clanJoinRequests)
          .innerJoin(
            playerProfiles,
            eq(playerProfiles.userId, clanJoinRequests.userId),
          )
          .where(
            and(
              eq(clanJoinRequests.clanId, membership.clanId),
              eq(clanJoinRequests.status, "pending"),
            ),
          )
          .orderBy(desc(clanJoinRequests.createdAt))
          .limit(100)
      : [];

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
        incomingRequests,
        outgoingRequests,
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
