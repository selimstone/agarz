import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createAccount, db } from "@agarz/database";
import { accountActivityLogs, adminAuditLog } from "@agarz/database/schema";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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
    });

    await db.transaction(async (tx) => {
      await tx.insert(accountActivityLogs).values({
        actorUserId: access.user.id,
        subjectUserId: account.id,
        action: "account.temporary.create",
        targetType: "user",
        targetId: account.id,
        outcome: "success",
        source: "admin_panel",
        afterState: {
          email: account.email,
          publicName: account.publicName,
          temporaryExpiresAt: expiresAt.toISOString(),
          status: "active",
        },
        metadata: { expiresInHours: parsed.data.expiresInHours },
      });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "temporary_account.create",
        targetType: "user",
        targetId: account.id,
        reason: "Admin panel temporary account creation",
        afterState: {
          email: account.email,
          publicName: account.publicName,
          temporaryExpiresAt: expiresAt.toISOString(),
        },
      });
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
    if ((error as { code?: string }).code === "23505")
      return NextResponse.json(
        { error: "Bu e-posta veya oyuncu adı zaten kullanılıyor." },
        { status: 409 },
      );
    console.error("Temporary account creation failed", error);
    return NextResponse.json(
      { error: "Geçici hesap oluşturulamadı." },
      { status: 503 },
    );
  }
}
