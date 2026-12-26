import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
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

const schema = z
  .object({
    tag: z
      .string()
      .trim()
      .regex(/^[A-Za-z0-9]{1,12}$/)
      .transform((value) => value.toUpperCase()),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klana katılmak için giriş yapmalısın." },
      { status: 401 },
    );
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Klan TAG 1–12 karakterli harf veya rakam olmalı." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");
      const [existing] = await tx
        .select({ clanId: clanMembers.clanId })
        .from(clanMembers)
        .where(eq(clanMembers.userId, user.id))
        .limit(1);
      if (existing) return { error: "membership" as const };
      const [clan] = await tx
        .select({ id: clans.id, name: clans.name, tag: clans.tag })
        .from(clans)
        .where(eq(clans.tag, parsed.data.tag))
        .limit(1);
      if (!clan) return { error: "not-found" as const };
      const [pending] = await tx
        .select({ id: clanJoinRequests.id })
        .from(clanJoinRequests)
        .where(
          and(
            eq(clanJoinRequests.clanId, clan.id),
            eq(clanJoinRequests.userId, user.id),
            eq(clanJoinRequests.status, "pending"),
          ),
        )
        .limit(1);
      if (pending) return { error: "pending" as const };
      const [created] = await tx
        .insert(clanJoinRequests)
        .values({
          clanId: clan.id,
          userId: user.id,
          status: "pending",
        })
        .returning({ id: clanJoinRequests.id });
      const [clanNumber] = await tx
        .select({ value: clans.clanNumber })
        .from(clans)
        .where(eq(clans.id, clan.id))
        .limit(1);
      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "clan.join_request",
        targetType: "clan",
        targetId: String(clanNumber?.value ?? clan.id),
        source: "clan_management",
        afterState: {
          requestId: created?.id ?? null,
          clanName: clan.name,
          tag: clan.tag,
        },
      });
      return { error: null as null, clan, requestId: created?.id };
    });
    if (result.error === "membership")
      return NextResponse.json(
        { error: "Zaten bir klanın üyesisin." },
        { status: 409 },
      );
    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Bu etiketle bir klan bulunamadı." },
        { status: 404 },
      );
    if (result.error === "pending")
      return NextResponse.json(
        { error: "Bu klan için zaten bekleyen bir talebin var." },
        { status: 409 },
      );
    return NextResponse.json(
      {
        success: true,
        requestId: result.requestId,
        message: `[${result.clan.tag}] ${result.clan.name} klanına katılma talebin iletildi.`,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Clan join request failed", error);
    return NextResponse.json(
      { error: "Katılma talebi gönderilemedi." },
      { status: 503 },
    );
  }
}
