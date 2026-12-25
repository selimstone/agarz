import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SignJWT } from "jose";
import { consumeApiRateLimit, db, getSession } from "@agarz/database";
import { skins } from "@agarz/database/schema";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  name: z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N}_ .-]+$/u).default("Guest"),
  room: z.enum(["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"]),
  mode: z.enum(["player", "observer"]).default("player"),
  skinId: z.string().uuid().optional(),
}).strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const address = request.headers.get("x-real-ip") ?? "unknown";
  try {
    const allowed = await consumeApiRateLimit("ticket:" + address, 20, 60_000);
    if (!allowed) return NextResponse.json({ error: "Too many game tickets requested" }, { status: 429 });
  } catch (error) {
    console.error("Game ticket rate limiter unavailable", error);
    return NextResponse.json({ error: "Game ticket service is temporarily unavailable" }, { status: 503 });
  }

  const parsedBody = requestSchema.safeParse(await readJsonBody(request));
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Invalid ticket request" }, { status: 400 });
  }

  const secret = process.env.GAME_TICKET_SECRET;
  if (!secret || new TextEncoder().encode(secret).byteLength < 32) {
    return NextResponse.json({ error: "Game ticket service is not configured" }, { status: 503 });
  }

  const sessionToken = request.cookies.get("agarz_session")?.value;
  let account: Awaited<ReturnType<typeof getSession>> = null;
  if (sessionToken) {
    try {
      account = await getSession(sessionToken);
    } catch {
      return NextResponse.json({ error: "Hesap oturumu doğrulanamadı." }, { status: 503 });
    }
    if (!account) {
      return NextResponse.json({ error: "Oturumun geçersiz veya süresi dolmuş. Yeniden giriş yap." }, { status: 401 });
    }
  }

  const { name: guestName, room, mode, skinId } = parsedBody.data;
  const name = account?.publicName ?? guestName;
  if (skinId) {
    if (!account) return NextResponse.json({ error: "Skin seçmek için giriş yapmalısın." }, { status: 401 });
    const [skin] = await db.select({ id: skins.id }).from(skins).where(and(
      eq(skins.id, skinId),
      eq(skins.ownerUserId, account.id),
      eq(skins.moderationStatus, "approved"),
    )).limit(1);
    if (!skin) return NextResponse.json({ error: "Yalnızca sahip olduğun ve onaylanmış skinleri seçebilirsin." }, { status: 404 });
  }
  const ticket = await new SignJWT({
    name,
    roomId: room,
    mode,
    ...(skinId ? { skinId } : {}),
    guest: !account,
    ...(account ? { userId: account.id } : {}),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("agarz-web")
    .setAudience("agarz-game")
    .setSubject(randomUUID())
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime("30s")
    .sign(new TextEncoder().encode(secret));

  return NextResponse.json({ ticket }, {
    headers: { "Cache-Control": "no-store, private" },
  });
}
