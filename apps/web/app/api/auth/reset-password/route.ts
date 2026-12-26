import { NextRequest, NextResponse } from "next/server";
import { resetPasswordWithToken } from "@agarz/database";
import { z } from "zod";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    token: z.string().min(32).max(256),
    password: z.string().min(10).max(128),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      {
        error:
          "Tek kullanımlık bağlantı ve en az 10 karakterlik yeni parola gerekli.",
      },
      { status: 400 },
    );

  try {
    const success = await resetPasswordWithToken(
      parsed.data.token,
      parsed.data.password,
    );
    if (!success)
      return NextResponse.json(
        {
          error: "Bağlantı geçersiz, süresi dolmuş veya daha önce kullanılmış.",
        },
        { status: 400 },
      );
    return NextResponse.json({
      success: true,
      message: "Parolan güncellendi. Güvenlik için yeniden giriş yap.",
    });
  } catch (error) {
    console.error("Password reset failed", error);
    return NextResponse.json(
      { error: "Parola güncellenemedi." },
      { status: 503 },
    );
  }
}
