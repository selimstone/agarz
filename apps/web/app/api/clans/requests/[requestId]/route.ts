import { NextRequest, NextResponse } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  clanJoinRequests,
  clanMembers,
  clans,
  users,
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
  context: { params: Promise<{ requestId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klan taleplerini yönetmek için giriş yapmalısın." },
      { status: 401 },
    );
  const { requestId } = await context.params;
  const parsedId = z.string().uuid().safeParse(requestId);
  const parsed = decisionSchema.safeParse(await readJsonBody(request));
  if (!parsedId.success || !parsed.success)
    return NextResponse.json(
      { error: "Geçersiz katılma talebi." },
      { status: 400 },
    );

  try {
    const outcome = await db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");
      const [joinRequest] = await tx
        .select({
          id: clanJoinRequests.id,
          clanId: clanJoinRequests.clanId,
          userId: clanJoinRequests.userId,
          status: clanJoinRequests.status,
        })
        .from(clanJoinRequests)
        .where(eq(clanJoinRequests.id, requestId))
        .for("update")
        .limit(1);
      if (!joinRequest || joinRequest.status !== "pending")
        return { error: "missing" as const };
      const [lockedClan] = await tx
        .select({ id: clans.id })
        .from(clans)
        .where(eq(clans.id, joinRequest.clanId))
        .for("update")
        .limit(1);
      if (!lockedClan) return { error: "missing" as const };
      const [membership] = await tx
        .select({ role: clanMembers.role })
        .from(clanMembers)
        .where(
          and(
            eq(clanMembers.clanId, joinRequest.clanId),
            eq(clanMembers.userId, user.id),
          ),
        )
        .limit(1);
      if (!membership || !["leader", "officer"].includes(membership.role))
        return { error: "forbidden" as const };

      if (parsed.data.decision === "accepted") {
        const [existing] = await tx
          .select({ userId: clanMembers.userId })
          .from(clanMembers)
          .where(eq(clanMembers.userId, joinRequest.userId))
          .limit(1);
        if (existing) return { error: "already-member" as const };
        const [members] = await tx
          .select({ value: count() })
          .from(clanMembers)
          .where(eq(clanMembers.clanId, joinRequest.clanId));
        if ((members?.value ?? 0) >= 50) return { error: "full" as const };
        await tx.insert(clanMembers).values({
          clanId: joinRequest.clanId,
          userId: joinRequest.userId,
          role: "member",
        });
      }

      const [clan] = await tx
        .select({
          clanNumber: clans.clanNumber,
          name: clans.name,
          tag: clans.tag,
        })
        .from(clans)
        .where(eq(clans.id, joinRequest.clanId))
        .limit(1);
      await tx
        .update(clanJoinRequests)
        .set({ status: parsed.data.decision, resolvedAt: new Date() })
        .where(eq(clanJoinRequests.id, requestId));
      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: joinRequest.userId,
        action:
          parsed.data.decision === "accepted"
            ? "clan.join.accept"
            : "clan.join.reject",
        targetType: "clan",
        targetId: String(clan?.clanNumber ?? joinRequest.clanId),
        source: "clan_management",
        afterState: {
          requestId,
          status: parsed.data.decision,
          clanName: clan?.name ?? null,
          clanTag: clan?.tag ?? null,
        },
      });
      return { error: null as null };
    });

    if (outcome.error === "forbidden")
      return NextResponse.json(
        { error: "Bu talebi yalnızca klan lideri veya yetkilisi yönetebilir." },
        { status: 403 },
      );
    if (outcome.error === "missing")
      return NextResponse.json(
        { error: "Bekleyen talep bulunamadı." },
        { status: 404 },
      );
    if (outcome.error === "already-member")
      return NextResponse.json(
        { error: "Oyuncu zaten bir klanın üyesi." },
        { status: 409 },
      );
    if (outcome.error === "full")
      return NextResponse.json(
        { error: "Klan 50 üyelik sınırına ulaştı." },
        { status: 409 },
      );
    return NextResponse.json({ success: true, status: parsed.data.decision });
  } catch (error) {
    console.error("Clan request decision failed", error);
    return NextResponse.json(
      { error: "Katılma talebi işlenemedi." },
      { status: 503 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ requestId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Talebi iptal etmek için giriş yapmalısın." },
      { status: 401 },
    );
  const { requestId } = await context.params;
  if (!z.string().uuid().safeParse(requestId).success)
    return NextResponse.json(
      { error: "Geçersiz katılma talebi." },
      { status: 400 },
    );
  const result = await db.transaction(async (tx) => {
    const [pending] = await tx
      .select({
        id: clanJoinRequests.id,
        clanId: clanJoinRequests.clanId,
      })
      .from(clanJoinRequests)
      .where(
        and(
          eq(clanJoinRequests.id, requestId),
          eq(clanJoinRequests.userId, user.id),
          eq(clanJoinRequests.status, "pending"),
        ),
      )
      .for("update")
      .limit(1);
    if (!pending) return false;
    const [clan] = await tx
      .select({ clanNumber: clans.clanNumber, name: clans.name })
      .from(clans)
      .where(eq(clans.id, pending.clanId))
      .limit(1);
    await tx
      .update(clanJoinRequests)
      .set({ status: "cancelled", resolvedAt: new Date() })
      .where(eq(clanJoinRequests.id, requestId));
    await tx.insert(accountActivityLogs).values({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "clan.join.cancel",
      targetType: "clan",
      targetId: String(clan?.clanNumber ?? pending.clanId),
      source: "clan_management",
      afterState: {
        requestId,
        status: "cancelled",
        clanName: clan?.name ?? null,
      },
    });
    return true;
  });
  if (!result)
    return NextResponse.json(
      { error: "İptal edilebilecek bekleyen talep bulunamadı." },
      { status: 404 },
    );
  return NextResponse.json({ success: true });
}
