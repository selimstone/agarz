import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SignJWT } from "jose";
import { getSession } from "@agarz/database";
import { z } from "zod";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z.object({
  name: z.string().trim().min(1).max(24).regex(/^[\p{L}\p{N}_ .-]+$/u).default("Guest"),
  room: z.enum(["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"]),
}).strict();

const requestBuckets = new Map<string, { count: number; resetAt: number }>();

function isRateLimited(key: string): boolean {
  const now = Date.now();
  const current = requestBuckets.get(key);
  if (!current || current.resetAt <= now) {
    requestBuckets.set(key, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  current.count += 1;
  return current.count > 20;
}

export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  const expectedOrigin = process.env.NEXT_PUBLIC_APP_URL;
  if (origin && expectedOrigin && new URL(origin).origin !== new URL(expectedOrigin).origin) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const address = request.headers.get("x-real-ip") ?? "unknown";
  if (isRateLimited(address)) {
    return NextResponse.json({ error: "Too many game tickets requested" }, { status: 429 });
  }

  const parsedBody = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsedBody.success) {
    return NextResponse.json({ error: "Invalid ticket request" }, { status: 400 });
  }

  const secret = process.env.GAME_TICKET_SECRET;
  if (!secret || new TextEncoder().encode(secret).byteLength < 32) {
    return NextResponse.json({ error: "Game ticket service is not configured" }, { status: 503 });
  }

  const sessionToken = request.cookies.get("agarz_session")?.value;
  let account = null;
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

  const { name: guestName, room } = parsedBody.data;
  const name = account?.publicName ?? guestName;
  const ticket = await new SignJWT({
    name,
    roomId: room,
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
