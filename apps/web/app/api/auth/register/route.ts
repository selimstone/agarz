import { randomBytes } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import {
  consumeApiRateLimit,
  createAccount,
  createAuthToken,
} from "@agarz/database";
import { z } from "zod";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";
import { isAuthEmailConfigured, sendAuthEmail } from "@/lib/auth-email";
import { recordAccountActivity } from "@/lib/activity-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const registerSchema = z
  .object({
    email: z.string().trim().email().max(320),
    password: z.string().min(10).max(128),
    publicName: z
      .string()
      .trim()
      .min(3)
      .max(24)
      .regex(/^[\p{L}\p{N}_-]+$/u)
      .refine((value) => value.normalize("NFKC").toLowerCase() !== "guest")
      .optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const address = request.headers.get("x-real-ip") ?? "unknown";
  try {
    const allowed = await consumeApiRateLimit(
      "register:" + address,
      5,
      3_600_000,
    );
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

  const payload = registerSchema.safeParse(await readJsonBody(request));
  if (!payload.success) {
    return NextResponse.json(
      { error: "E-posta veya parola kurallara uygun değil." },
      { status: 400 },
    );
  }
  if (!process.env.DATABASE_URL) {
    return NextResponse.json(
      { error: "Account storage is not configured." },
      { status: 503 },
    );
  }
  if (!isAuthEmailConfigured() || !process.env.NEXT_PUBLIC_APP_URL) {
    return NextResponse.json(
      {
        error:
          "Kayıt için e-posta doğrulama servisi yapılandırılmalı (RESEND_API_KEY, AUTH_EMAIL_FROM, NEXT_PUBLIC_APP_URL).",
      },
      { status: 503 },
    );
  }

  try {
    const account = await createAccount({
      ...payload.data,
      publicName:
        payload.data.publicName ?? "Oyuncu" + randomBytes(4).toString("hex"),
    });
    await recordAccountActivity({
      actorUserId: account.id,
      subjectUserId: account.id,
      action: "account.create",
      targetType: "user",
      targetId: account.id,
      source: "web_register",
      afterState: { email: account.email, publicName: account.publicName },
    });
    const token = await createAuthToken(
      account.id,
      "email_verification",
      24 * 60 * 60 * 1_000,
    );
    const verifyUrl = new URL(
      "/api/auth/verify-email",
      process.env.NEXT_PUBLIC_APP_URL,
    );
    verifyUrl.searchParams.set("token", token);

    try {
      await sendAuthEmail({
        to: account.email,
        subject: "AGARZ hesabını doğrula",
        html: `<div style="font-family:Arial,sans-serif;max-width:560px;margin:0 auto;color:#243247"><h1>AGARZ hesabını doğrula</h1><p>Merhaba ${account.publicName.replace(/[&<>"']/g, "")}, hesabını etkinleştirmek için e-posta adresini doğrula.</p><p><a href="${verifyUrl.toString()}" style="display:inline-block;padding:12px 18px;background:#263b5b;color:#fff;text-decoration:none;border-radius:6px">E-postamı doğrula</a></p><p>Bu bağlantı 24 saat geçerlidir. Bu hesabı sen oluşturmadıysan bu mesajı yok say.</p></div>`,
      });
    } catch (error) {
      console.error("Verification email delivery failed", error);
      return NextResponse.json(
        {
          error:
            "Hesabın oluşturuldu ancak doğrulama e-postası gönderilemedi. E-posta servisini kontrol edip doğrulama e-postasını yeniden iste.",
          verificationRequired: true,
        },
        { status: 502 },
      );
    }

    return NextResponse.json(
      {
        verificationRequired: true,
        message:
          "Hesabın oluşturuldu. Giriş yapmadan önce e-posta adresine gönderilen doğrulama bağlantısını aç.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const databaseError = error as { code?: string };
    if (databaseError.code === "23505") {
      return NextResponse.json(
        { error: "Bu e-posta veya oyuncu adı zaten kullanılıyor." },
        { status: 409 },
      );
    }
    console.error("Account registration failed", error);
    return NextResponse.json(
      { error: "Hesap oluşturulamadı." },
      { status: 500 },
    );
  }
}
