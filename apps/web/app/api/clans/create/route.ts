import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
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

const schema = z
  .object({
    name: z.string().trim().min(3).max(48),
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
      { error: "Klan oluşturmak için giriş yapmalısın." },
      { status: 401 },
    );
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Klan adı ve 1–12 karakterli harf/rakam TAG gerekli." },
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
      const [created] = await tx
        .insert(clans)
        .values({
          name: parsed.data.name,
          tag: parsed.data.tag,
          ownerUserId: user.id,
        })
        .returning({
          id: clans.id,
          clanNumber: clans.clanNumber,
          name: clans.name,
          tag: clans.tag,
        });
      if (!created) throw new Error("Clan creation returned no row");
      await tx.insert(clanMembers).values({
        clanId: created.id,
        userId: user.id,
        role: "leader",
      });
      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "clan.create",
        targetType: "clan",
        targetId: String(created.clanNumber),
        source: "clan_management",
        afterState: {
          name: created.name,
          tag: created.tag,
          clanNumber: String(created.clanNumber),
        },
      });
      return { error: null as null, clan: created };
    });
    if (result.error === "membership")
      return NextResponse.json(
        { error: "Zaten bir klanın üyesisin. Önce mevcut klanından ayrıl." },
        { status: 409 },
      );
    return NextResponse.json(
      {
        success: true,
        clan: result.clan
          ? { ...result.clan, clanNumber: String(result.clan.clanNumber) }
          : null,
      },
      { status: 201 },
    );
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    const cause = (
      error as {
        cause?: { constraint_name?: string; code?: string; message?: string };
      }
    ).cause;
    const details = [
      message,
      cause?.constraint_name,
      cause?.code,
      cause?.message,
    ]
      .filter(Boolean)
      .join(" ");
    if (details.includes("clans_tag_numeric_length_check"))
      return NextResponse.json(
        { error: "TAG yalnızca 1–12 harf veya rakam içerebilir." },
        { status: 400 },
      );
    if (
      message.includes("clans_tag_unique") ||
      message.includes("duplicate key")
    )
      return NextResponse.json(
        { error: "Bu klan etiketi zaten kullanılıyor." },
        { status: 409 },
      );
    console.error("Clan creation failed", error);
    return NextResponse.json(
      { error: "Klan oluşturulamadı." },
      { status: 503 },
    );
  }
}
