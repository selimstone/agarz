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
      !(await consumeApiRateLimit("verify-resend:" + address, 4, 3_600_000))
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

    const email = parsed.data.email.toLowerCase();
    const [account] = await db
      .select({
        id: users.id,
        email: users.email,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(users)
      .where(eq(users.email, email))
      .limit(1);

    if (account && !account.emailVerifiedAt && account.email) {
      const token = await createAuthToken(
        account.id,
        "email_verification",
        24 * 60 * 60 * 1_000,
      );
      const link = new URL(
        "/api/auth/verify-email",
        process.env.NEXT_PUBLIC_APP_URL,
      );
      link.searchParams.set("token", token);
      await sendAuthEmail({
        to: account.email,
        subject: "AGARZ e-posta doğrulaması",
        html: `<div style="font-family:Arial,sans-serif;color:#243247"><h1>E-posta adresini doğrula</h1><p>Hesabını etkinleştirmek için bağlantıyı aç:</p><p><a href="${link.toString()}">E-postamı doğrula</a></p><p>Bağlantı 24 saat geçerlidir.</p></div>`,
      });
    }
    return NextResponse.json(
      { message: "Bu e-posta için uygunsa doğrulama bağlantısı gönderildi." },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Verification resend failed", error);
    return NextResponse.json(
      { error: "Doğrulama e-postası gönderilemedi." },
      { status: 503 },
    );
  }
}
