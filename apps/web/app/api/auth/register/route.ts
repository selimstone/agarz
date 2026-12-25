import { NextRequest, NextResponse } from "next/server";
import { consumeApiRateLimit, createAccount, createSession } from "@agarz/database";
import { z } from "zod";
import { attachSessionCookie, isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const registerSchema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(10).max(128),
  publicName: z.string().trim().min(3).max(24).regex(/^[\p{L}\p{N}_-]+$/u),
}).strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const address = request.headers.get("x-real-ip") ?? "unknown";
  try {
    const allowed = await consumeApiRateLimit("register:" + address, 5, 3600000);
    if (!allowed) return NextResponse.json({ error: "Çok fazla deneme yapıldı. Daha sonra tekrar dene." }, { status: 429 });
  } catch (error) {
    console.error("Auth rate limiter unavailable", error);
    return NextResponse.json({ error: "Kimlik doğrulama servisi şu anda kullanılamıyor." }, { status: 503 });
  }

  const payload = registerSchema.safeParse(await readJsonBody(request));
  if (!payload.success) {
    return NextResponse.json({ error: "E-posta, oyuncu adı veya parola kurallara uygun değil." }, { status: 400 });
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json({ error: "Account storage is not configured." }, { status: 503 });
  }

  try {
    const account = await createAccount(payload.data);
    const session = await createSession(account.id, request.headers.get("user-agent"));
    const response = NextResponse.json({ user: account }, { status: 201, headers: { "Cache-Control": "no-store" } });
    return attachSessionCookie(response, session.token, session.expiresAt);
  } catch (error) {
    const databaseError = error as { code?: string };
    if (databaseError.code === "23505") {
      return NextResponse.json({ error: "Bu e-posta veya oyuncu adı zaten kullanılıyor." }, { status: 409 });
    }
    console.error("Account registration failed", error);
    return NextResponse.json({ error: "Hesap oluşturulamadı." }, { status: 500 });
  }
}
