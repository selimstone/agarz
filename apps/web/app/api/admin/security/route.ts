import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt, gte, inArray } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  adminRoles,
  playerProfiles,
  userSessions,
  users,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  try {
    const now = new Date();
    const rows = await db
      .select({
        id: userSessions.id,
        userId: userSessions.userId,
        email: users.email,
        publicName: playerProfiles.publicName,
        role: adminRoles.role,
        createdAt: userSessions.createdAt,
        lastSeenAt: userSessions.lastSeenAt,
        expiresAt: userSessions.expiresAt,
        userAgent: userSessions.userAgent,
      })
      .from(userSessions)
      .innerJoin(adminRoles, eq(adminRoles.userId, userSessions.userId))
      .leftJoin(users, eq(users.id, userSessions.userId))
      .leftJoin(playerProfiles, eq(playerProfiles.userId, userSessions.userId))
      .where(
        and(
          gt(userSessions.expiresAt, now),
          gte(userSessions.lastSeenAt, new Date(now.getTime() - 5 * 60_000)),
        ),
      )
      .orderBy(desc(userSessions.lastSeenAt))
      .limit(250);
    const sessions = new Map<
      string,
      {
        id: string;
        userId: string;
        email: string | null;
        publicName: string | null;
        roles: string[];
        createdAt: Date;
        lastSeenAt: Date;
        expiresAt: Date;
        userAgent: string | null;
      }
    >();
    for (const row of rows) {
      const current = sessions.get(row.id) ?? {
        id: row.id,
        userId: row.userId,
        email: row.email,
        publicName: row.publicName,
        roles: [],
        createdAt: row.createdAt,
        lastSeenAt: row.lastSeenAt,
        expiresAt: row.expiresAt,
        userAgent: row.userAgent,
      };
      if (!current.roles.includes(row.role)) current.roles.push(row.role);
      sessions.set(row.id, current);
    }
    const events = await db
      .select({
        id: accountActivityLogs.id,
        actorUserId: accountActivityLogs.actorUserId,
        action: accountActivityLogs.action,
        outcome: accountActivityLogs.outcome,
        source: accountActivityLogs.source,
        metadata: accountActivityLogs.metadata,
        createdAt: accountActivityLogs.createdAt,
        email: users.email,
        publicName: playerProfiles.publicName,
      })
      .from(accountActivityLogs)
      .leftJoin(users, eq(users.id, accountActivityLogs.actorUserId))
      .leftJoin(
        playerProfiles,
        eq(playerProfiles.userId, accountActivityLogs.actorUserId),
      )
      .where(
        inArray(accountActivityLogs.action, [
          "auth.login",
          "auth.logout",
          "auth.login.failed",
        ]),
      )
      .orderBy(desc(accountActivityLogs.createdAt))
      .limit(15);
    const adminUsers = await db
      .select({
        userId: adminRoles.userId,
        role: adminRoles.role,
        email: users.email,
        publicName: playerProfiles.publicName,
        membershipNumber: playerProfiles.membershipNumber,
      })
      .from(adminRoles)
      .leftJoin(users, eq(users.id, adminRoles.userId))
      .leftJoin(playerProfiles, eq(playerProfiles.userId, adminRoles.userId));
    const activeAdminIds = new Set(rows.map((row) => row.userId));
    const adminIds = [...new Set(adminUsers.map((item) => item.userId))];
    const activityRows = adminIds.length
      ? await db
          .select({
            actorUserId: accountActivityLogs.actorUserId,
            createdAt: accountActivityLogs.createdAt,
          })
          .from(accountActivityLogs)
          .where(inArray(accountActivityLogs.actorUserId, adminIds))
          .orderBy(desc(accountActivityLogs.createdAt))
          .limit(5_000)
      : [];
    const latestActivity = new Map<string, Date>();
    for (const event of activityRows) {
      if (event.actorUserId && !latestActivity.has(event.actorUserId))
        latestActivity.set(event.actorUserId, event.createdAt);
    }
    const admins = new Map<
      string,
      {
        userId: string;
        email: string | null;
        publicName: string | null;
        membershipNumber: number | null;
        roles: string[];
        lastActivityAt: Date | null;
        inactiveDays: number | null;
        isActive: boolean;
      }
    >();
    for (const item of adminUsers) {
      const current = admins.get(item.userId) ?? {
        userId: item.userId,
        email: item.email,
        publicName: item.publicName,
        membershipNumber: item.membershipNumber,
        roles: [],
        lastActivityAt: latestActivity.get(item.userId) ?? null,
        inactiveDays: null,
        isActive: activeAdminIds.has(item.userId),
      };
      if (!current.roles.includes(item.role)) current.roles.push(item.role);
      current.inactiveDays = current.lastActivityAt
        ? Math.floor((now.getTime() - current.lastActivityAt.getTime()) / 86_400_000)
        : null;
      admins.set(item.userId, current);
    }
    const failedAttempts = events.filter(
      (event) =>
        event.action === "auth.login.failed" &&
        event.createdAt.getTime() >= now.getTime() - 15 * 60_000,
    );
    const suspiciousAttempts = new Map<string, number>();
    for (const event of failedAttempts) {
      const metadata =
        event.metadata && typeof event.metadata === "object"
          ? (event.metadata as Record<string, unknown>)
          : {};
      const email =
        typeof metadata.attemptedEmail === "string"
          ? metadata.attemptedEmail
          : "unknown";
      suspiciousAttempts.set(email, (suspiciousAttempts.get(email) ?? 0) + 1);
    }
    const securityEventLabels: Record<string, string> = {
      "auth.login": "Hesaba giriş yapıldı",
      "auth.logout": "Hesaptan çıkış yapıldı",
      "auth.login.failed": "Başarısız giriş denemesi",
    };
    return NextResponse.json(
      {
        sessions: [...sessions.values()],
        events: events.map((event) => {
          const metadata =
            event.metadata && typeof event.metadata === "object"
              ? (event.metadata as Record<string, unknown>)
              : {};
          const attemptedEmail =
            typeof metadata.attemptedEmail === "string"
              ? metadata.attemptedEmail
              : null;
          return {
            ...event,
            actionLabel: securityEventLabels[event.action] ?? "Hesap güvenlik işlemi",
            attemptedEmail,
            suspicious:
              event.action === "auth.login.failed" &&
              attemptedEmail !== null &&
              (suspiciousAttempts.get(attemptedEmail) ?? 0) >= 3,
          };
        }),
        admins: [...admins.values()].sort(
          (a, b) => Number(b.isActive) - Number(a.isActive) || (b.inactiveDays ?? -1) - (a.inactiveDays ?? -1),
        ),
        currentUserId: access.user.id,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin security center lookup failed", error);
    return NextResponse.json(
      { error: "Yönetici güvenlik verileri alınamadı." },
      { status: 503 },
    );
  }
}
