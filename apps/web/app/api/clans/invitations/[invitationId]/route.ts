import { and, count, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  clanInvitations,
  clanMembers,
  clans,
  users,
  playerProfiles,
  userNotifications,
} from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const decisionSchema = z
  .object({ decision: z.enum(["accepted", "rejected"]) })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ invitationId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klan davetini yanıtlamak için giriş yapmalısın." },
      { status: 401 },
    );

  const { invitationId } = await context.params;
  if (!z.string().uuid().safeParse(invitationId).success)
    return NextResponse.json(
      { error: "Geçersiz davet kimliği." },
      { status: 400 },
    );
  const parsed = decisionSchema.safeParse(await readJsonBody(request, 4_096));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Davet kararı geçersiz." },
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

      const [invitation] = await tx
        .select({
          id: clanInvitations.id,
          clanId: clanInvitations.clanId,
          invitedUserId: clanInvitations.invitedUserId,
          invitedByUserId: clanInvitations.invitedByUserId,
          status: clanInvitations.status,
        })
        .from(clanInvitations)
        .where(eq(clanInvitations.id, invitationId))
        .for("update")
        .limit(1);
      if (
        !invitation ||
        invitation.invitedUserId !== user.id ||
        invitation.status !== "pending"
      )
        return { error: "not-found" as const };

      const [clan] = await tx
        .select({
          clanNumber: clans.clanNumber,
          name: clans.name,
          tag: clans.tag,
        })
        .from(clans)
        .where(eq(clans.id, invitation.clanId))
        .for("update")
        .limit(1);
      if (!clan) return { error: "clan-not-found" as const };

      if (parsed.data.decision === "accepted") {
        const [existing] = await tx
          .select({ clanId: clanMembers.clanId })
          .from(clanMembers)
          .where(eq(clanMembers.userId, user.id))
          .limit(1);
        if (existing) return { error: "already-member" as const };

        const [memberCount] = await tx
          .select({ value: count() })
          .from(clanMembers)
          .where(eq(clanMembers.clanId, invitation.clanId));
        if ((memberCount?.value ?? 0) >= 50) return { error: "full" as const };

        await tx.insert(clanMembers).values({
          clanId: invitation.clanId,
          userId: user.id,
          role: "member",
        });
      }

      await tx
        .update(clanInvitations)
        .set({
          status: parsed.data.decision,
          respondedAt: new Date(),
        })
        .where(
          and(
            eq(clanInvitations.id, invitationId),
            eq(clanInvitations.status, "pending"),
          ),
        );

      if (parsed.data.decision === "accepted") {
        const [member] = await tx
          .select({ publicName: playerProfiles.publicName })
          .from(playerProfiles)
          .where(eq(playerProfiles.userId, user.id))
          .limit(1);
        await tx.insert(userNotifications).values({
          userId: invitation.invitedByUserId,
          kind: "clan_invitation_accepted",
          title: "Klan davetin kabul edildi",
          body:
            (member?.publicName ?? "Bir oyuncu") +
            " [" +
            clan.tag +
            "] " +
            clan.name +
            " klanına katıldı.",
          href: "/notifications",
          data: { invitationId, clanNumber: clan.clanNumber },
        });
      }

      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action:
          parsed.data.decision === "accepted"
            ? "clan.invitation.accept"
            : "clan.invitation.reject",
        targetType: "clan",
        targetId: String(clan.clanNumber),
        source: "clan_management",
        beforeState: { invitationStatus: "pending" },
        afterState: {
          invitationStatus: parsed.data.decision,
          clanName: clan.name,
          clanTag: clan.tag,
        },
        metadata: { invitationId, invitedByUserId: invitation.invitedByUserId },
      });
      return { error: null as null, clanName: clan.name, clanTag: clan.tag };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Bekleyen davet bulunamadı veya bu davet sana ait değil." },
        { status: 404 },
      );
    if (result.error === "clan-not-found")
      return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });
    if (result.error === "already-member")
      return NextResponse.json(
        { error: "Zaten bir klanın üyesisin; önce mevcut klanından ayrıl." },
        { status: 409 },
      );
    if (result.error === "full")
      return NextResponse.json(
        { error: "Klan 50 üyelik sınırına ulaştı." },
        { status: 409 },
      );

    return NextResponse.json({
      success: true,
      status: parsed.data.decision,
      message:
        parsed.data.decision === "accepted"
          ? `[${result.clanTag}] ${result.clanName} klanına katıldın.`
          : "Klan daveti reddedildi.",
    });
  } catch (error) {
    console.error("Clan invitation decision failed", error);
    return NextResponse.json(
      { error: "Klan daveti yanıtlanamadı." },
      { status: 503 },
    );
  }
}
