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

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ memberId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Üye yönetimi için giriş yapmalısın." },
      { status: 401 },
    );
  const { memberId } = await context.params;
  const target = z.string().uuid().safeParse(memberId);
  const parsed = z
    .object({ role: z.enum(["officer", "member"]) })
    .strict()
    .safeParse(await readJsonBody(request));
  if (!target.success || !parsed.success || memberId === user.id)
    return NextResponse.json(
      { error: "Geçersiz üye veya rol." },
      { status: 400 },
    );

  const result = await db.transaction(async (tx) => {
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, user.id))
      .for("update");
    const [actor] = await tx
      .select({
        clanId: clanMembers.clanId,
        role: clanMembers.role,
      })
      .from(clanMembers)
      .where(eq(clanMembers.userId, user.id))
      .limit(1);
    if (!actor || actor.role !== "leader")
      return { error: "forbidden" as const };
    const [targetMember] = await tx
      .select({
        role: clanMembers.role,
      })
      .from(clanMembers)
      .where(
        and(
          eq(clanMembers.clanId, actor.clanId),
          eq(clanMembers.userId, memberId),
        ),
      )
      .limit(1);
    if (!targetMember || targetMember.role === "leader")
      return { error: "missing" as const };
    const [clan] = await tx
      .select({ clanNumber: clans.clanNumber })
      .from(clans)
      .where(eq(clans.id, actor.clanId))
      .limit(1);
    await tx
      .update(clanMembers)
      .set({ role: parsed.data.role })
      .where(
        and(
          eq(clanMembers.clanId, actor.clanId),
          eq(clanMembers.userId, memberId),
        ),
      );
    await tx.insert(accountActivityLogs).values({
      actorUserId: user.id,
      subjectUserId: memberId,
      action: "clan.member.role.update",
      targetType: "clan",
      targetId: String(clan?.clanNumber ?? actor.clanId),
      source: "clan_management",
      beforeState: { role: targetMember.role },
      afterState: { role: parsed.data.role },
    });
    return { error: null as null };
  });
  if (result.error === "forbidden")
    return NextResponse.json(
      { error: "Yalnızca klan lideri yetki atayabilir." },
      { status: 403 },
    );
  if (result.error === "missing")
    return NextResponse.json(
      { error: "Klan üyesi bulunamadı." },
      { status: 404 },
    );
  return NextResponse.json({ success: true });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ memberId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Üye yönetimi için giriş yapmalısın." },
      { status: 401 },
    );
  const { memberId } = await context.params;
  if (!z.string().uuid().safeParse(memberId).success || memberId === user.id)
    return NextResponse.json({ error: "Geçersiz üye." }, { status: 400 });

  const result = await db.transaction(async (tx) => {
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, user.id))
      .for("update");
    const [actor] = await tx
      .select({
        clanId: clanMembers.clanId,
        role: clanMembers.role,
      })
      .from(clanMembers)
      .where(eq(clanMembers.userId, user.id))
      .limit(1);
    if (!actor || !["leader", "officer"].includes(actor.role))
      return { error: "forbidden" as const };
    const [target] = await tx
      .select({ role: clanMembers.role })
      .from(clanMembers)
      .where(
        and(
          eq(clanMembers.clanId, actor.clanId),
          eq(clanMembers.userId, memberId),
        ),
      )
      .limit(1);
    if (
      !target ||
      target.role === "leader" ||
      (actor.role === "officer" && target.role !== "member")
    )
      return { error: "missing" as const };
    const [clan] = await tx
      .select({ clanNumber: clans.clanNumber })
      .from(clans)
      .where(eq(clans.id, actor.clanId))
      .limit(1);
    await tx
      .delete(clanMembers)
      .where(
        and(
          eq(clanMembers.clanId, actor.clanId),
          eq(clanMembers.userId, memberId),
        ),
      );
    await tx.insert(accountActivityLogs).values({
      actorUserId: user.id,
      subjectUserId: memberId,
      action: "clan.member.remove",
      targetType: "clan",
      targetId: String(clan?.clanNumber ?? actor.clanId),
      source: "clan_management",
      beforeState: { role: target.role },
      afterState: { membership: "removed" },
    });
    return { error: null as null };
  });
  if (result.error === "forbidden")
    return NextResponse.json(
      { error: "Bu işlem için klan yetkilisi olmalısın." },
      { status: 403 },
    );
  if (result.error === "missing")
    return NextResponse.json(
      { error: "Bu üyeyi çıkarma yetkin yok veya üye bulunamadı." },
      { status: 404 },
    );
  return NextResponse.json({ success: true });
}
