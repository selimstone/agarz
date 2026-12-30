import { NextRequest, NextResponse } from "next/server";
import { desc, eq, gt, inArray } from "drizzle-orm";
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
  const access = await requireAdmin(request, ["owner"]);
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
      .where(gt(userSessions.expiresAt, now))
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
      .limit(100);
    return NextResponse.json(
      {
        sessions: [...sessions.values()],
        events,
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
