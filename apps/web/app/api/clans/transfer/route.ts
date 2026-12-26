import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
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

const schema = z.object({ newLeaderUserId: z.string().uuid() }).strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success || parsed.data.newLeaderUserId === user.id) {
    return NextResponse.json(
      { error: "Geçerli bir yeni lider seç." },
      { status: 400 },
    );
  }

  const result = await db.transaction(async (tx) => {
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, user.id))
      .for("update");
    const [membership] = await tx
      .select({
        clanId: clanMembers.clanId,
        role: clanMembers.role,
      })
      .from(clanMembers)
      .where(eq(clanMembers.userId, user.id))
      .limit(1);
    if (!membership || membership.role !== "leader")
      return { error: "forbidden" as const };

    const [candidate] = await tx
      .select({ userId: clanMembers.userId })
      .from(clanMembers)
      .where(
        and(
          eq(clanMembers.clanId, membership.clanId),
          eq(clanMembers.userId, parsed.data.newLeaderUserId),
        ),
      )
      .limit(1);
    if (!candidate) return { error: "candidate" as const };

    const [clan] = await tx
      .select({ clanNumber: clans.clanNumber, name: clans.name })
      .from(clans)
      .where(eq(clans.id, membership.clanId))
      .limit(1);

    await tx
      .update(clans)
      .set({ ownerUserId: candidate.userId })
      .where(eq(clans.id, membership.clanId));
    await tx
      .update(clanMembers)
      .set({ role: "officer" })
      .where(
        and(
          eq(clanMembers.clanId, membership.clanId),
          eq(clanMembers.userId, user.id),
        ),
      );
    await tx
      .update(clanMembers)
      .set({ role: "leader" })
      .where(
        and(
          eq(clanMembers.clanId, membership.clanId),
          eq(clanMembers.userId, candidate.userId),
        ),
      );
    await tx.insert(accountActivityLogs).values({
      actorUserId: user.id,
      subjectUserId: candidate.userId,
      action: "clan.leadership.transfer",
      targetType: "clan",
      targetId: String(clan?.clanNumber ?? membership.clanId),
      source: "clan_management",
      beforeState: { leaderUserId: user.id },
      afterState: { leaderUserId: candidate.userId },
      metadata: { clanName: clan?.name ?? null },
    });
    return { error: null as null };
  });

  if (result.error === "forbidden")
    return NextResponse.json(
      { error: "Yalnızca klan lideri liderliği devredebilir." },
      { status: 403 },
    );
  if (result.error === "candidate")
    return NextResponse.json(
      { error: "Yeni lider aynı klanın üyesi olmalı." },
      { status: 404 },
    );
  return NextResponse.json({ success: true });
}
