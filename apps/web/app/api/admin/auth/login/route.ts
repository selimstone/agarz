import { NextRequest, NextResponse } from "next/server";
import {
  authenticateAccount,
  consumeApiRateLimit,
  createSession,
  db,
} from "@agarz/database";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { adminRoles } from "@agarz/database/schema";
import { recordAccountActivity } from "@/lib/activity-log";
import {
  attachAdminSessionCookie,
  clearAdminSessionCookie,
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

const ADMIN_ROLES = ["owner", "administrator", "moderator", "support"] as const;

async function rejectAdminLogin(
  request: NextRequest,
  error: string,
  status: number,
) {
  const response = NextResponse.json({ error }, { status });
  return clearAdminSessionCookie(request, response);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const payload = loginSchema.safeParse(await readJsonBody(request));
  if (!payload.success) {
    return rejectAdminLogin(request, "E-posta veya parola geçersiz.", 400);
  }

  const address = request.headers.get("x-real-ip") ?? "unknown";
  try {
    const allowed = await consumeApiRateLimit(
      "admin-login:" + address,
      8,
      60_000,
    );
    if (!allowed) {
      return rejectAdminLogin(
        request,
        "Çok fazla yönetici giriş denemesi yapıldı. Daha sonra tekrar dene.",
        429,
      );
    }

    const account = await authenticateAccount(
      payload.data.email,
      payload.data.password,
    );
    if (!account) {
      await recordAccountActivity({
        action: "auth.login.failed",
        outcome: "failed",
        source: "admin_login",
        metadata: {
          reason: "invalid_credentials",
          attemptedEmail: payload.data.email.trim().toLowerCase(),
          userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
        },
      });
      return rejectAdminLogin(request, "E-posta veya parola geçersiz.", 401);
    }

    const assignments = await db
      .select({ role: adminRoles.role })
      .from(adminRoles)
      .where(eq(adminRoles.userId, account.id));
    const roles = assignments
      .map((assignment) => assignment.role)
      .filter((role): role is (typeof ADMIN_ROLES)[number] =>
        ADMIN_ROLES.includes(role as (typeof ADMIN_ROLES)[number]),
      );

    if (roles.length === 0) {
      await recordAccountActivity({
        actorUserId: account.id,
        subjectUserId: account.id,
        action: "admin.auth.login.denied",
        outcome: "failed",
        source: "admin_login",
        metadata: {
          reason: "no_admin_role",
          userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
        },
      });
      return rejectAdminLogin(request, "Bu hesapta yönetici yetkisi bulunmuyor.", 403);
    }

    const session = await createSession(
      account.id,
      request.headers.get("user-agent"),
    );
    await recordAccountActivity({
      actorUserId: account.id,
      subjectUserId: account.id,
      action: "auth.login",
      targetType: "admin_session",
      source: "admin_login",
      metadata: {
        roles,
        userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
      },
    });

    const response = NextResponse.json(
      { user: account, roles },
      { headers: { "Cache-Control": "no-store" } },
    );
    return attachAdminSessionCookie(response, session.token, session.expiresAt);
  } catch (error) {
    console.error("Administrator login failed", error);
    return NextResponse.json(
      { error: "Yönetici girişi şu anda yapılamıyor." },
      { status: 500 },
    );
  }
}
