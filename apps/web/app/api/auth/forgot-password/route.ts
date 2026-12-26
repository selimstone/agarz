import { NextRequest, NextResponse } from "next/server";
import { consumeApiRateLimit, createAuthToken, db } from "@agarz/database";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "@agarz/database/schema";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";
import { isAuthEmailConfigured, sendAuthEmail } from "@/lib/auth-email";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({ email: z.string().trim().email().max(320) }).strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli e-posta adresi gir." },
      { status: 400 },
    );

  const address = request.headers.get("x-real-ip") ?? "unknown";
  try {
    if (
      !(await consumeApiRateLimit("password-reset:" + address, 4, 3_600_000))
    ) {
      return NextResponse.json(
        { error: "Çok fazla istek. Daha sonra tekrar dene." },
        { status: 429 },
      );
    }
    if (!isAuthEmailConfigured() || !process.env.NEXT_PUBLIC_APP_URL) {
      return NextResponse.json(
        { error: "E-posta servisi yapılandırılmamış." },
        { status: 503 },
      );
    }

    const [account] = await db
      .select({
        id: users.id,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .where(eq(users.email, parsed.data.email.toLowerCase()))
      .limit(1);

    if (account?.email && account.emailVerifiedAt) {
      const token = await createAuthToken(
        account.id,
        "password_reset",
        30 * 60_000,
      );
      const link = new URL("/account/reset", process.env.NEXT_PUBLIC_APP_URL);
      link.searchParams.set("token", token);
      await sendAuthEmail({
        to: account.email,
        subject: "AGARZ parola sıfırlama",
        html: `<div style="font-family:Arial,sans-serif;color:#243247"><h1>Parolanı sıfırla</h1><p>Parolanı değiştirmek için 30 dakika içinde bu bağlantıyı kullan:</p><p><a href="${link.toString()}">Parola sıfırlama sayfası</a></p><p>Bu isteği sen yapmadıysan mesajı yok say.</p></div>`,
      });
    }
    return NextResponse.json(
      {
        message:
          "Eğer doğrulanmış hesap bu e-postaya bağlıysa parola sıfırlama bağlantısı gönderildi.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Password reset request failed", error);
    return NextResponse.json(
      { error: "Parola sıfırlama e-postası gönderilemedi." },
      { status: 503 },
    );
  }
}
