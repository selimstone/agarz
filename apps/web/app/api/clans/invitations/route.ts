import { and, count, desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  clanInvitations,
  clanMembers,
  clans,
  playerProfiles,
  users,
  userNotifications,
} from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const inviteSchema = z
  .object({
    membershipNumber: z.number().int().min(1).max(9_007_199_254_740_991),
  })
  .strict();

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klan davetlerini görmek için giriş yapmalısın." },
      { status: 401 },
    );

  try {
    const invitations = await db
      .select({
        id: clanInvitations.id,
        createdAt: clanInvitations.createdAt,
        clanNumber: clans.clanNumber,
        clanName: clans.name,
        clanTag: clans.tag,
        inviterName: playerProfiles.publicName,
      })
      .from(clanInvitations)
      .innerJoin(clans, eq(clans.id, clanInvitations.clanId))
      .innerJoin(
        playerProfiles,
        eq(playerProfiles.userId, clanInvitations.invitedByUserId),
      )
      .where(
        and(
          eq(clanInvitations.invitedUserId, user.id),
          eq(clanInvitations.status, "pending"),
        ),
      )
      .orderBy(desc(clanInvitations.createdAt))
      .limit(50);

    return NextResponse.json(
      { invitations },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Clan invitation lookup failed", error);
    return NextResponse.json(
      { error: "Klan davetleri alınamadı." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Davet göndermek için giriş yapmalısın." },
      { status: 401 },
    );

  const parsed = inviteSchema.safeParse(await readJsonBody(request, 4_096));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli bir üyelik numarası gir." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update")
        .limit(1);
      const [membership] = await tx
        .select({
          clanId: clanMembers.clanId,
          role: clanMembers.role,
        })
        .from(clanMembers)
        .where(eq(clanMembers.userId, user.id))
        .limit(1);
      if (!membership || !["leader", "officer"].includes(membership.role))
        return { error: "forbidden" as const };

      const [target] = await tx
        .select({
          userId: playerProfiles.userId,
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
        })
        .from(playerProfiles)
        .where(
          eq(playerProfiles.membershipNumber, parsed.data.membershipNumber),
        )
        .limit(1);
      if (!target) return { error: "not-found" as const };
      if (target.userId === user.id) return { error: "self" as const };

      const [targetMembership] = await tx
        .select({ clanId: clanMembers.clanId })
        .from(clanMembers)
        .where(eq(clanMembers.userId, target.userId))
        .limit(1);
      if (targetMembership) return { error: "already-member" as const };

      const [clan] = await tx
        .select({
          id: clans.id,
          clanNumber: clans.clanNumber,
          name: clans.name,
          tag: clans.tag,
        })
        .from(clans)
        .where(eq(clans.id, membership.clanId))
        .limit(1);
      if (!clan) return { error: "clan-not-found" as const };

      const [pending] = await tx
        .select({ id: clanInvitations.id })
        .from(clanInvitations)
        .where(
          and(
            eq(clanInvitations.clanId, clan.id),
            eq(clanInvitations.invitedUserId, target.userId),
            eq(clanInvitations.status, "pending"),
          ),
        )
        .limit(1);
      if (pending) return { error: "pending" as const };

      const [created] = await tx
        .insert(clanInvitations)
        .values({
          clanId: clan.id,
          invitedUserId: target.userId,
          invitedByUserId: user.id,
          status: "pending",
        })
        .returning({ id: clanInvitations.id });

      const [sender] = await tx
        .select({ publicName: playerProfiles.publicName })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .limit(1);

      await tx.insert(userNotifications).values({
        userId: target.userId,
        kind: "clan_invitation",
        title: "Yeni klan daveti",
        body:
          (sender?.publicName ?? "Bir oyuncu") +
          " seni [" +
          clan.tag +
          "] " +
          clan.name +
          " klanına davet etti.",
        href: "/home/" + target.membershipNumber + "/clans",
        data: { invitationId: created.id, clanNumber: clan.clanNumber },
      });

      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: target.userId,
        action: "clan.invitation.send",
        targetType: "clan",
        targetId: String(clan.clanNumber),
        source: "clan_management",
        afterState: {
          invitationId: created.id,
          invitedMembershipNumber: parsed.data.membershipNumber,
          invitedName: target.publicName,
          clanName: clan.name,
          clanTag: clan.tag,
        },
      });

      return {
        error: null as null,
        invitedName: target.publicName,
        clanName: clan.name,
        clanTag: clan.tag,
      };
    });

    if (result.error === "forbidden")
      return NextResponse.json(
        { error: "Davet göndermek için klan lideri veya yetkilisi olmalısın." },
        { status: 403 },
      );
    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Bu üyelik numarasıyla kullanıcı bulunamadı." },
        { status: 404 },
      );
    if (result.error === "self")
      return NextResponse.json(
        { error: "Kendine davet gönderemezsin." },
        { status: 400 },
      );
    if (result.error === "already-member")
      return NextResponse.json(
        { error: "Bu oyuncu zaten bir klanın üyesi." },
        { status: 409 },
      );
    if (result.error === "clan-not-found")
      return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });
    if (result.error === "pending")
      return NextResponse.json(
        { error: "Bu oyuncuya zaten bekleyen bir davet gönderilmiş." },
        { status: 409 },
      );

    return NextResponse.json(
      {
        success: true,
        message: `${result.invitedName} oyuncusuna [${result.clanTag}] ${result.clanName} daveti gönderildi.`,
      },
      { status: 201 },
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return NextResponse.json(
        { error: "Bu oyuncuya bekleyen bir klan daveti zaten var." },
        { status: 409 },
      );
    console.error("Clan invitation create failed", error);
    return NextResponse.json(
      { error: "Klan daveti gönderilemedi." },
      { status: 503 },
    );
  }
}
