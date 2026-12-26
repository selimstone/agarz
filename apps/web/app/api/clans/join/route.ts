import { NextRequest, NextResponse } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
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
      .regex(/^[0-9]{1,3}$/),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klana katılma talebi göndermek için giriş yapmalısın." },
      { status: 401 },
    );
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Klan etiketi 1-3 haneli sayı olmalı." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");
      const [membership] = await tx
        .select({ clanId: clanMembers.clanId })
        .from(clanMembers)
        .where(eq(clanMembers.userId, user.id))
        .limit(1);
      if (membership) return { error: "membership" as const };
      const [clan] = await tx
        .select({ id: clans.id, tag: clans.tag })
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
      const [memberCount] = await tx
        .select({ value: count() })
        .from(clanMembers)
        .where(eq(clanMembers.clanId, clan.id));
      if ((memberCount?.value ?? 0) >= 50) return { error: "full" as const };
      const [created] = await tx
        .insert(clanJoinRequests)
        .values({ clanId: clan.id, userId: user.id })
        .returning({ id: clanJoinRequests.id });
      return { error: null as null, requestId: created?.id ?? null };
    });
    if (result.error === "membership")
      return NextResponse.json(
        { error: "Zaten bir klanın üyesisin." },
        { status: 409 },
      );
    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Bu etiketle kayıtlı klan bulunamadı." },
        { status: 404 },
      );
    if (result.error === "pending")
      return NextResponse.json(
        { error: "Bu klan için bekleyen bir talebin zaten var." },
        { status: 409 },
      );
    if (result.error === "full")
      return NextResponse.json(
        { error: "Klan üye sınırına ulaştı." },
        { status: 409 },
      );
    return NextResponse.json(
      {
        success: true,
        requestId: result.requestId,
        message: "Katılma talebin klan yetkililerine iletildi.",
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Clan join request failed", error);
    return NextResponse.json(
      { error: "Katılma talebi oluşturulamadı." },
      { status: 503 },
    );
  }
}
