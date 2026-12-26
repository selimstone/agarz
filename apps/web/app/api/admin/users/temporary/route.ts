import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAccount } from "@agarz/database";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function databaseErrorDetails(error: unknown) {
  const parts: string[] = [];
  let current: unknown = error;
  const seen = new Set<unknown>();
  for (let depth = 0; depth < 5 && current && !seen.has(current); depth += 1) {
    if (typeof current !== "object") break;
    seen.add(current);
    const value = current as Record<string, unknown>;
    for (const key of [
      "code",
      "constraint",
      "constraint_name",
      "detail",
      "message",
    ]) {
      const entry = value[key];
      if (typeof entry === "string" && entry.length) parts.push(entry);
    }
    current = value.cause;
  }
  return parts.join(" ").toLowerCase();
}

const schema = z
  .object({
    email: z.string().trim().email().max(320),
    password: z.string().min(10).max(128),
    publicName: z
      .string()
      .trim()
      .min(3)
      .max(24)
      .regex(/^[\p{L}\p{N}_-]+$/u)
      .refine((value) => value.normalize("NFKC").toLowerCase() !== "guest"),
    expiresInHours: z
      .number()
      .int()
      .min(1)
      .max(24 * 90),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const parsed = schema.safeParse(await readJsonBody(request, 8_192));
  if (!parsed.success)
    return NextResponse.json(
      {
        error:
          "E-posta, en az 10 karakterli parola, geçerli oyuncu adı ve 1–2160 saat arası süre gerekli.",
      },
      { status: 400 },
    );

  const expiresAt = new Date(
    Date.now() + parsed.data.expiresInHours * 60 * 60 * 1_000,
  );

  try {
    const account = await createAccount({
      email: parsed.data.email,
      password: parsed.data.password,
      publicName: parsed.data.publicName,
      temporaryExpiresAt: expiresAt,
      markEmailVerified: true,
      createdByUserId: access.user.id,
    });

    return NextResponse.json(
      {
        success: true,
        user: {
          id: account.id,
          email: account.email,
          publicName: account.publicName,
          isTemporary: true,
          temporaryExpiresAt: expiresAt.toISOString(),
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    const details = databaseErrorDetails(error);
    const errorCode =
      details.includes("name_taken") || details.includes("name taken")
        ? "NAME_TAKEN"
        : details.includes("email_taken") || details.includes("email taken")
          ? "EMAIL_TAKEN"
          : details.includes("23505")
            ? "23505"
            : "";

    if (
      errorCode === "NAME_TAKEN" ||
      (errorCode === "23505" &&
        (details.includes("name_ownerships_name_key_uidx") ||
          details.includes("name_key") ||
          details.includes("public_name")))
    ) {
      return NextResponse.json(
        {
          error:
            "Bu oyuncu adı başka bir hesaba ait. Farklı bir isim seçip tekrar dene.",
          field: "publicName",
          code: "NAME_TAKEN",
        },
        { status: 409 },
      );
    }
    if (
      errorCode === "EMAIL_TAKEN" ||
      (errorCode === "23505" && details.includes("email"))
    ) {
      return NextResponse.json(
        {
          error: "Bu e-posta adresi başka bir hesaba kayıtlı.",
          field: "email",
          code: "EMAIL_TAKEN",
        },
        { status: 409 },
      );
    }
    if (errorCode === "23505") {
      return NextResponse.json(
        {
          error:
            "E-posta veya oyuncu adı işlem sırasında başka bir hesap tarafından kullanıldı. Farklı bir değer deneyin.",
          code: "UNIQUE_CONFLICT",
        },
        { status: 409 },
      );
    }
    console.error("Temporary account creation failed", error);
    return NextResponse.json(
      { error: "Geçici hesap oluşturulamadı." },
      { status: 503 },
    );
  }
}
