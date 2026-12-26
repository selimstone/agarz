import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import {
  changeAccountPassword,
  consumeApiRateLimit,
} from "@agarz/database";
import { getRequestUser, isSameOriginRequest, readJsonBody, clearSessionCookie } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const changeSchema = z
  .object({
    currentPassword: z.string().min(1).max(128),
    newPassword: z.string().min(10).max(128),
  })
  .strict()
  .refine((value) => value.currentPassword !== value.newPassword, {
    message: "Yeni parola mevcut paroladan farklı olmalı.",
  });

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );

  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Parolanı değiştirmek için giriş yapmalısın." },
      { status: 401 },
    );

  const parsed = changeSchema.safeParse(await readJsonBody(request, 8_192));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Yeni parola en az 10 karakter olmalı ve mevcut paroladan farklı olmalı." },
      { status: 400 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "password-change:" + user.id,
      5,
      60 * 60 * 1_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Çok fazla parola değiştirme denemesi yaptın. Daha sonra tekrar dene." },
        { status: 429 },
      );

    const changed = await changeAccountPassword(
      user.id,
      parsed.data.currentPassword,
      parsed.data.newPassword,
    );
    if (!changed)
      return NextResponse.json(
        { error: "Mevcut parolan doğru değil. Hiçbir değişiklik yapılmadı." },
        { status: 403 },
      );

    const response = NextResponse.json(
      {
        success: true,
        message:
          "Parolan değiştirildi. Güvenliğin için tüm oturumların kapatıldı; yeni parolanla tekrar giriş yap.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
    await clearSessionCookie(request, response);
    return response;
  } catch (error) {
    console.error("Account password change failed", error);
    return NextResponse.json(
      { error: "Parola değiştirilemedi. Lütfen daha sonra tekrar dene." },
      { status: 503 },
    );
  }
}
