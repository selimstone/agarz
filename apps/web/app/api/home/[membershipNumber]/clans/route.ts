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

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ membershipNumber: string }> },
) {
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Klan sayfası için giriş yapmalısın." },
      { status: 401 },
    );
  }
  const { membershipNumber: raw } = await context.params;
  const membershipNumber = Number(raw);
  if (
    !/^\d{1,18}$/.test(raw) ||
    !Number.isSafeInteger(membershipNumber) ||
    membershipNumber < 1
  ) {
    return NextResponse.json({ error: "Profil bulunamadı." }, { status: 404 });
  }

  try {
    const [ownerProfile] = await db
      .select({ userId: playerProfiles.userId })
      .from(playerProfiles)
      .where(eq(playerProfiles.membershipNumber, membershipNumber))
      .limit(1);
    if (!ownerProfile) {
      return NextResponse.json(
        { error: "Profil bulunamadı." },
        { status: 404 },
      );
    }
    if (ownerProfile.userId !== user.id) {
      return NextResponse.json(
        { error: "Bu klan sayfasını yalnızca hesap sahibi yönetebilir." },
        { status: 403 },
      );
    }

    const [membership] = await db
      .select({
        clanId: clanMembers.clanId,
        userId: clanMembers.userId,
        role: clanMembers.role,
      })
      .from(clanMembers)
      .where(eq(clanMembers.userId, user.id))
      .limit(1);

    if (!membership) {
      const outgoingRequests = await db
        .select({
          id: clanJoinRequests.id,
          clanId: clanJoinRequests.clanId,
          tag: clans.tag,
          clanName: clans.name,
          status: clanJoinRequests.status,
          requestedAt: clanJoinRequests.requestedAt,
        })
        .from(clanJoinRequests)
        .innerJoin(clans, eq(clans.id, clanJoinRequests.clanId))
        .where(eq(clanJoinRequests.userId, user.id))
        .orderBy(desc(clanJoinRequests.requestedAt));
      return NextResponse.json(
        {
          clan: null,
          membership: null,
          members: [],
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
      })
      .from(clans)
      .where(eq(clans.id, membership.clanId))
      .limit(1);

    const members = await db
      .select({
        userId: clanMembers.userId,
        membershipNumber: playerProfiles.membershipNumber,
        publicName: playerProfiles.publicName,
        avatarPath: playerProfiles.avatarUrl,
        role: clanMembers.role,
        joinedAt: clanMembers.joinedAt,
      })
      .from(clanMembers)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clanMembers.userId))
      .where(eq(clanMembers.clanId, membership.clanId))
      .orderBy(desc(clanMembers.joinedAt));

    const canReview =
      membership.role === "leader" || membership.role === "officer";
    const incomingRequests = canReview
      ? await db
          .select({
            id: clanJoinRequests.id,
            userId: clanJoinRequests.userId,
            membershipNumber: playerProfiles.membershipNumber,
            publicName: playerProfiles.publicName,
            avatarPath: playerProfiles.avatarUrl,
            requestedAt: clanJoinRequests.requestedAt,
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
          .orderBy(desc(clanJoinRequests.requestedAt))
      : [];

    const outgoingRequests = await db
      .select({
        id: clanJoinRequests.id,
        status: clanJoinRequests.status,
        requestedAt: clanJoinRequests.requestedAt,
      })
      .from(clanJoinRequests)
      .where(
        and(
          eq(clanJoinRequests.userId, user.id),
          eq(clanJoinRequests.clanId, membership.clanId),
        ),
      )
      .orderBy(desc(clanJoinRequests.requestedAt));

    return NextResponse.json(
      {
        clan,
        membership,
        members,
        incomingRequests,
        outgoingRequests,
        permissions: { canReview, isLeader: membership.role === "leader" },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Private clan page lookup failed", error);
    return NextResponse.json(
      { error: "Klan bilgileri alınamadı." },
      { status: 503 },
    );
  }
}
