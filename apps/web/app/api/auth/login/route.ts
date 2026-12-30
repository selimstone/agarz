import { NextRequest, NextResponse } from "next/server";
import {
  authenticateAccount,
  consumeApiRateLimit,
  createSession,
} from "@agarz/database";
import { z } from "zod";
import { recordAccountActivity } from "@/lib/activity-log";
import {
  attachSessionCookie,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const loginSchema = z
  .object({
    email: z.string().trim().email().max(320),
    password: z.string().min(1).max(128),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const address = request.headers.get("x-real-ip") ?? "unknown";
  try {
    const allowed = await consumeApiRateLimit("login:" + address, 10, 60000);
    if (!allowed)
      return NextResponse.json(
        { error: "Çok fazla deneme yapıldı. Daha sonra tekrar dene." },
        { status: 429 },
      );
  } catch (error) {
    console.error("Auth rate limiter unavailable", error);
    return NextResponse.json(
      { error: "Kimlik doğrulama servisi şu anda kullanılamıyor." },
      { status: 503 },
    );
  }

  const payload = loginSchema.safeParse(await readJsonBody(request));
  if (!payload.success) {
    return NextResponse.json(
      { error: "E-posta veya parola geçersiz." },
      { status: 400 },
    );
  }

  try {
    const account = await authenticateAccount(
      payload.data.email,
      payload.data.password,
    );
    if (!account) {
      await recordAccountActivity({
        action: "auth.login.failed",
        outcome: "failed",
        source: "web_login",
        metadata: {
          reason: "invalid_credentials",
          attemptedEmail: payload.data.email.trim().toLowerCase(),
          userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
        },
      });
      return NextResponse.json(
        { error: "E-posta veya parola geçersiz." },
        { status: 401 },
      );
    }
    const session = await createSession(
      account.id,
      request.headers.get("user-agent"),
    );
    await recordAccountActivity({
      actorUserId: account.id,
      subjectUserId: account.id,
      action: "auth.login",
      targetType: "session",
      source: "web_login",
      metadata: {
        userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
      },
    });
    const response = NextResponse.json(
      { user: account },
      { headers: { "Cache-Control": "no-store" } },
    );
    return attachSessionCookie(response, session.token, session.expiresAt);
  } catch (error) {
    console.error("Account login failed", error);
    return NextResponse.json({ error: "Giriş yapılamadı." }, { status: 500 });
  }
}
