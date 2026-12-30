import { NextRequest, NextResponse } from "next/server";
import {
  and,
  count,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  or,
  sql,
} from "drizzle-orm";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  adminRoles,
  bans,
  reports,
  userSessions,
  users,
  playerProfiles,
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
  ]);
  if (!access.ok) return access.response;

  if (access.roles.includes("support")) {
    try {
      const [[reportCount], roleRows] = await Promise.all([
        db
          .select({ value: count() })
          .from(reports)
          .where(
            and(
              eq(reports.status, "open"),
              sql`${reports.evidenceSnapshot}->>'availability' = 'captured'`,
              sql`COALESCE((${reports.evidenceSnapshot}->>'messageCount')::int, 0) > 0`,
            ),
          ),
        db
          .select({ role: adminRoles.role })
          .from(adminRoles)
          .where(eq(adminRoles.userId, access.user.id)),
      ]);
      return NextResponse.json(
        {
          stats: {
            users: 0,
            activeUsers: 0,
            activeBans: 0,
            openReports: reportCount?.value ?? 0,
            uptimeMinutes: null,
            serverStatus: null,
            activePlayers: null,
          },
          roles: roleRows.map((row) => row.role),
          audit: [],
          currentUser: access.user,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    } catch (error) {
      console.error("Support report context failed", error);
      return NextResponse.json(
        { error: "Rapor merkezi verileri alınamadı." },
        { status: 503 },
      );
    }
  }

  try {
    const now = new Date();
    const [
      [userCount],
      [activeSessionCount],
      [banCount],
      [reportCount],
      roleRows,
      auditRows,
    ] = await Promise.all([
      db.select({ value: count() }).from(users),
      db
        .select({ value: count(sql`DISTINCT ${userSessions.userId}`) })
        .from(userSessions)
        .where(
          and(
            gt(userSessions.expiresAt, now),
            gt(
              userSessions.lastSeenAt,
              new Date(now.getTime() - 5 * 60 * 1000),
            ),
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
        .where(
            and(
              eq(reports.status, "open"),
              sql`${reports.evidenceSnapshot}->>'availability' = 'captured'`,
              sql`COALESCE((${reports.evidenceSnapshot}->>'messageCount')::int, 0) > 0`,
            ),
          ),
      db
        .select({ role: adminRoles.role })
        .from(adminRoles)
        .where(eq(adminRoles.userId, access.user.id)),
      access.roles.includes("owner")
        ? db
            .select({
              id: adminAuditLog.id,
              action: adminAuditLog.action,
              targetType: adminAuditLog.targetType,
              targetId: adminAuditLog.targetId,
              reason: adminAuditLog.reason,
              actorName: playerProfiles.publicName,
              actorEmail: users.email,
              actorMembershipNumber: playerProfiles.membershipNumber,
              createdAt: adminAuditLog.createdAt,
            })
            .from(adminAuditLog)
            .leftJoin(users, eq(users.id, adminAuditLog.actorUserId))
            .leftJoin(
              playerProfiles,
              eq(playerProfiles.userId, adminAuditLog.actorUserId),
            )
            .orderBy(desc(adminAuditLog.createdAt))
            .limit(100)
        : Promise.resolve([]),
    ] as const);

    const auditTargetIds = [
      ...new Set(
        auditRows
          .filter(
            (entry) =>
              ["user", "player"].includes(entry.targetType) &&
              Boolean(entry.targetId),
          )
          .map((entry) => entry.targetId as string),
      ),
    ];
    const auditTargets = auditTargetIds.length
      ? await db
          .select({
            userId: playerProfiles.userId,
            publicName: playerProfiles.publicName,
            membershipNumber: playerProfiles.membershipNumber,
            email: users.email,
          })
          .from(playerProfiles)
          .leftJoin(users, eq(users.id, playerProfiles.userId))
          .where(inArray(playerProfiles.userId, auditTargetIds))
      : [];
    const auditTargetById = new Map(
      auditTargets.map((target) => [target.userId, target]),
    );
    const localizedAuditRows = auditRows.map((entry) => {
      const target = entry.targetId
        ? auditTargetById.get(entry.targetId)
        : undefined;
      return {
        ...entry,
        targetName: target?.publicName ?? null,
        targetEmail: target?.email ?? null,
        targetMembershipNumber: target?.membershipNumber ?? null,
      };
    });

    let serverStatus: "online" | "degraded" | "offline" = "offline";
    let uptimeMinutes: number | null = null;
    let activePlayers: number | null = null;
    let healthUrl = process.env.GAME_SERVER_HEALTH_URL;
    if (!healthUrl && process.env.GAME_SERVER_PUBLIC_URL) {
      try {
        const parsed = new URL(process.env.GAME_SERVER_PUBLIC_URL);
        parsed.protocol = parsed.protocol === "wss:" ? "https:" : "http:";
        parsed.pathname = "/health";
        parsed.search = "";
        parsed.hash = "";
        healthUrl = parsed.toString();
      } catch {
        healthUrl = undefined;
      }
    }
    if (healthUrl) {
      try {
        const response = await fetch(healthUrl, {
          cache: "no-store",
          signal: AbortSignal.timeout(3000),
        });
        const health = (await response.json().catch(() => null)) as Record<
          string,
          unknown
        > | null;
        serverStatus =
          response.ok && health?.status === "ok" ? "online" : "degraded";
        uptimeMinutes =
          typeof health?.uptimeSeconds === "number"
            ? Math.floor(health.uptimeSeconds / 60)
            : null;
        activePlayers =
          typeof health?.players === "number" ? health.players : null;
      } catch {
        serverStatus = "offline";
      }
    }

    return NextResponse.json(
      {
        stats: {
          users: userCount?.value ?? 0,
          activeUsers: activeSessionCount?.value ?? 0,
          activeBans: banCount?.value ?? 0,
          openReports: reportCount?.value ?? 0,
          uptimeMinutes: access.roles.includes("owner") ? uptimeMinutes : null,
          serverStatus,
          activePlayers: access.roles.includes("owner") ? activePlayers : null,
        },
        roles: roleRows.map((row) => row.role),
        audit: access.roles.includes("owner") ? localizedAuditRows : [],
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
