import { NextRequest, NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { clanMembers, clans, users } from "@agarz/database/schema";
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
      .min(2)
      .max(6)
      .regex(/^[A-Za-z0-9]+$/),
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
      { error: "Geçerli bir klan etiketi gir." },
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
        .select({ id: clans.id, tag: clans.tag })
        .from(clans)
        .where(eq(clans.tag, parsed.data.tag.toUpperCase()))
        .limit(1);
      if (!clan) return { error: "not-found" as const };

      const [memberCount] = await tx
        .select({ value: count() })
        .from(clanMembers)
        .where(eq(clanMembers.clanId, clan.id));
      if ((memberCount?.value ?? 0) >= 50) return { error: "full" as const };

      await tx
        .insert(clanMembers)
        .values({ clanId: clan.id, userId: user.id, role: "member" });
      return { error: null as null, clan };
    });
    if (result.error === "membership")
      return NextResponse.json(
        { error: "Zaten bir klanın üyesisin." },
        { status: 409 },
      );
    if (result.error === "not-found")
      return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });
    if (result.error === "full")
      return NextResponse.json(
        { error: "Klan üye sınırına ulaştı." },
        { status: 409 },
      );
    return NextResponse.json({ success: true, clan: result.clan });
  } catch (error) {
    console.error("Clan join failed", error);
    return NextResponse.json({ error: "Klana katılınamadı." }, { status: 503 });
  }
}
