import { NextRequest, NextResponse } from "next/server";
import {
  authenticateAccount,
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
import {
  clearAdminIpFailures,
  getAdminIpRestriction,
  recordAdminIpFailure,
  resolveAdminClientIp,
} from "@/lib/admin-ip-guard";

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
  const response = NextResponse.json({ error }, {
    status,
    headers: { "Cache-Control": "no-store" },
  });
  return clearAdminSessionCookie(request, response);
}

async function rejectFailedAttempt(
  request: NextRequest,
  ipAddress: string | null,
  attemptedEmail: string | null,
  message: string,
  status: number,
) {
  const userAgent = request.headers.get("user-agent")?.slice(0, 300) ?? null;

  // Without a resolved public IP (normal on localhost), record the failed
  // account event but do not create a fake 127.0.0.1 IP-lockout entry.
  const control = ipAddress
    ? await recordAdminIpFailure(ipAddress, attemptedEmail, userAgent)
    : null;

  await recordAccountActivity({
    action: "auth.login.failed",
    outcome: "failed",
    source: "admin_login",
    metadata: {
      reason: attemptedEmail ? "invalid_credentials_or_role" : "invalid_login_payload",
      attemptedEmail,
      ipAddress,
      failedAttempts: control?.failedAttempts ?? null,
      userAgent,
    },
  });

  if (control?.bannedAt) {
    return rejectAdminLogin(
      request,
      "Bu IP adresi çok sayıda başarısız yönetici girişi nedeniyle kalıcı olarak engellendi.",
      403,
    );
  }
  if (control?.lockedUntil && control.lockedUntil > new Date()) {
    const minutes = control.failedAttempts >= 6 ? 30 : 15;
    return rejectAdminLogin(
      request,
      "Çok fazla hatalı giriş yapıldı. Bu IP adresi " + minutes + " dakika boyunca kilitlendi.",
      429,
    );
  }
  return rejectAdminLogin(request, message, status);
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const address = resolveAdminClientIp(request);
  if (!address && process.env.NODE_ENV === "production") {
    console.error(
      "Admin login blocked: no public client IP from the configured trusted proxy.",
    );
    return rejectAdminLogin(
      request,
      "İstemci IP adresi doğrulanamadı. Güvenilir proxy yapılandırmasını kontrol edin.",
      503,
    );
  }

  try {
    // IP lockouts are enforced only when a trustworthy public IP is available.
    // Local development can still test login without polluting the IP table.
    if (address) {
      const restriction = await getAdminIpRestriction(address);
      if (restriction?.kind === "banned") {
        return rejectAdminLogin(
          request,
          "Bu IP adresi kalıcı olarak engellendi. Kurucu ile iletişime geç.",
          403,
        );
      }
      if (restriction?.kind === "locked") {
        const remainingMs = Math.max(
          0,
          restriction.row.lockedUntil!.getTime() - Date.now(),
        );
        const remainingMinutes = Math.max(1, Math.ceil(remainingMs / 60_000));
        return rejectAdminLogin(
          request,
          "Bu IP adresi hatalı giriş nedeniyle kilitli. Kalan süre: " +
            remainingMinutes +
            " dakika.",
          429,
        );
      }
    }

    const payload = loginSchema.safeParse(await readJsonBody(request));
    if (!payload.success) {
      return rejectFailedAttempt(
        request,
        address,
        null,
        "E-posta veya parola geçersiz.",
        400,
      );
    }

    const attemptedEmail = payload.data.email.trim().toLowerCase();
    const account = await authenticateAccount(
      payload.data.email,
      payload.data.password,
    );
    if (!account) {
      return rejectFailedAttempt(
        request,
        address,
        attemptedEmail,
        "E-posta veya parola geçersiz.",
        401,
      );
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
          attemptedEmail,
          ipAddress: address,
          userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
        },
      });
      return rejectFailedAttempt(
        request,
        address,
        attemptedEmail,
        "Bu hesapta yönetici yetkisi bulunmuyor.",
        403,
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
      targetType: "admin_session",
      source: "admin_login",
      metadata: {
        roles,
        ipAddress: address,
        userAgent: request.headers.get("user-agent")?.slice(0, 300) ?? null,
      },
    });

    if (address) await clearAdminIpFailures(address);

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
