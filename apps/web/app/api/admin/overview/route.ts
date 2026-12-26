import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, gt, isNull, or } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  adminRoles,
  bans,
  reports,
  userSessions,
  users,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
    "support",
    "auditor",
  ]);
  if (!access.ok) return access.response;

  try {
    const now = new Date();
    const activeSince = new Date(now.getTime() - 5 * 60_000);
    const [
      [userCount],
      [activeUserCount],
      [banCount],
      [reportCount],
      roleRows,
      auditRows,
    ] = await Promise.all([
      db.select({ value: count() }).from(users),
      db
        .select({ value: count() })
        .from(userSessions)
        .where(
          and(
            gt(userSessions.expiresAt, now),
            gt(userSessions.lastSeenAt, activeSince),
          ),
        ),
      db
        .select({ value: count() })
        .from(bans)
        .where(
          and(
            isNull(bans.revokedAt),
            or(isNull(bans.expiresAt), gt(bans.expiresAt, now)),
          ),
        ),
      db
        .select({ value: count() })
        .from(reports)
        .where(eq(reports.status, "open")),
      db
        .select({ role: adminRoles.role })
        .from(adminRoles)
        .where(eq(adminRoles.userId, access.user.id)),
      db
        .select({
          id: adminAuditLog.id,
          action: adminAuditLog.action,
          targetType: adminAuditLog.targetType,
          targetId: adminAuditLog.targetId,
          reason: adminAuditLog.reason,
          createdAt: adminAuditLog.createdAt,
        })
        .from(adminAuditLog)
        .orderBy(desc(adminAuditLog.createdAt))
        .limit(12),
    ] as const);

    return NextResponse.json(
      {
        stats: {
          users: userCount?.value ?? 0,
          activeUsers: activeUserCount?.value ?? 0,
          activeBans: banCount?.value ?? 0,
          openReports: reportCount?.value ?? 0,
        },
        roles: roleRows.map((row) => row.role),
        audit: auditRows,
        currentUser: access.user,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin overview failed", error);
    return NextResponse.json(
      { error: "Yönetim verileri alınamadı." },
      { status: 500 },
    );
  }
}
