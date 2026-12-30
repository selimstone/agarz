import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, gte, sql, sum } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  matches,
  playerRecords,
  reports,
  userSessions,
  users,
  walletLedger,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import {
  callGameServerAdmin,
  getGameServerAdminUrls,
  hasGameServerAdminToken,
} from "@/lib/game-server-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
  const monthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);

  try {
    const [
      [totalUsers],
      [newUsersDay],
      [newUsersWeek],
      [newUsersMonth],
      [activeSessions],
      [dau],
      [wau],
      [mau],
      [matchesDay],
      [matchesWeek],
      [averageDuration],
      [totalRecords],
      [pendingReports],
      [goldCredits],
      [goldDebits],
      loginRows,
      dailyMatches,
    ] = await Promise.all([
      db.select({ value: count() }).from(users),
      db
        .select({ value: count() })
        .from(users)
        .where(gte(users.createdAt, dayAgo)),
      db
        .select({ value: count() })
        .from(users)
        .where(gte(users.createdAt, weekAgo)),
      db
        .select({ value: count() })
        .from(users)
        .where(gte(users.createdAt, monthAgo)),
      db
        .select({ value: count(sql`DISTINCT ${userSessions.userId}`) })
        .from(userSessions)
        .where(
          and(
            gte(userSessions.expiresAt, now),
            gte(userSessions.lastSeenAt, new Date(now.getTime() - 5 * 60_000)),
          ),
        ),
      db
        .select({
          value: count(sql`DISTINCT ${accountActivityLogs.actorUserId}`),
        })
        .from(accountActivityLogs)
        .where(
          and(
            gte(accountActivityLogs.createdAt, dayAgo),
            eq(accountActivityLogs.action, "auth.login"),
          ),
        ),
      db
        .select({
          value: count(sql`DISTINCT ${accountActivityLogs.actorUserId}`),
        })
        .from(accountActivityLogs)
        .where(
          and(
            gte(accountActivityLogs.createdAt, weekAgo),
            eq(accountActivityLogs.action, "auth.login"),
          ),
        ),
      db
        .select({
          value: count(sql`DISTINCT ${accountActivityLogs.actorUserId}`),
        })
        .from(accountActivityLogs)
        .where(
          and(
            gte(accountActivityLogs.createdAt, monthAgo),
            eq(accountActivityLogs.action, "auth.login"),
          ),
        ),
      db
        .select({ value: count() })
        .from(matches)
        .where(gte(matches.startedAt, dayAgo)),
      db
        .select({ value: count() })
        .from(matches)
        .where(gte(matches.startedAt, weekAgo)),
      db
        .select({
          seconds: sql<number>`COALESCE(AVG(EXTRACT(EPOCH FROM (${matches.endedAt} - ${matches.startedAt}))), 0)`,
        })
        .from(matches)
        .where(sql`${matches.endedAt} IS NOT NULL`),
      db.select({ value: count() }).from(playerRecords),
      db
        .select({ value: count() })
        .from(reports)
        .where(sql`${reports.status} IN ('open', 'reviewing')`),
      db
        .select({ value: sum(walletLedger.amount) })
        .from(walletLedger)
        .where(
          and(
            eq(walletLedger.currency, "gold"),
            eq(walletLedger.entryType, "credit"),
            gte(walletLedger.createdAt, monthAgo),
          ),
        ),
      db
        .select({ value: sum(walletLedger.amount) })
        .from(walletLedger)
        .where(
          and(
            eq(walletLedger.currency, "gold"),
            eq(walletLedger.entryType, "debit"),
            gte(walletLedger.createdAt, monthAgo),
          ),
        ),
      db
        .select({
          action: accountActivityLogs.action,
          createdAt: accountActivityLogs.createdAt,
        })
        .from(accountActivityLogs)
        .where(
          and(
            gte(accountActivityLogs.createdAt, weekAgo),
            eq(accountActivityLogs.action, "auth.login"),
          ),
        )
        .orderBy(desc(accountActivityLogs.createdAt))
        .limit(1000),
      db
        .select({
          day: sql<string>`to_char(date_trunc('day', ${matches.startedAt}), 'YYYY-MM-DD')`,
          total: count(),
        })
        .from(matches)
        .where(gte(matches.startedAt, weekAgo))
        .groupBy(sql`date_trunc('day', ${matches.startedAt})`)
        .orderBy(sql`date_trunc('day', ${matches.startedAt})`),
    ]);

    const urls = getGameServerAdminUrls();
    const telemetry = hasGameServerAdminToken()
      ? await Promise.all(
          urls.map(async (url) => {
            const result = await callGameServerAdmin<Record<string, unknown>>(
              url,
              "/admin/telemetry",
              { timeoutMs: 5000 },
            );
            return {
              url,
              ok: result.ok,
              ...(result.ok && result.data
                ? result.data
                : { error: result.error ?? "Telemetry unavailable" }),
            };
          }),
        )
      : urls.map((url) => ({
          url,
          ok: false,
          error: "GAME_SERVER_ADMIN_TOKEN yapılandırılmamış.",
        }));

    return NextResponse.json(
      {
        checkedAt: now.toISOString(),
        analytics: {
          users: {
            total: totalUsers?.value ?? 0,
            new24h: newUsersDay?.value ?? 0,
            new7d: newUsersWeek?.value ?? 0,
            new30d: newUsersMonth?.value ?? 0,
          },
          activeUsers5m: activeSessions?.value ?? 0,
          loginActivity: {
            dau: dau?.value ?? 0,
            wau: wau?.value ?? 0,
            mau: mau?.value ?? 0,
            source:
              "Başarılı web giriş olayları; canlı eşzamanlı oyuncu sayısı değildir.",
          },
          matches: {
            last24h: matchesDay?.value ?? 0,
            last7d: matchesWeek?.value ?? 0,
            averageDurationSeconds: Number(averageDuration?.seconds ?? 0),
          },
          records: totalRecords?.value ?? 0,
          openReports: pendingReports?.value ?? 0,
          goldLast30d: {
            credited: Number(goldCredits?.value ?? 0),
            debited: Number(goldDebits?.value ?? 0),
          },
          dailyMatches,
          loginEvents7d: loginRows.length,
          retention: {
            available: false,
            message:
              "D1/D7/D30 kohortları için kalıcı günlük kullanıcı aktivitesi henüz toplanmıyor; bu değerler uydurulmaz.",
          },
        },
        telemetry: {
          configured: urls.length > 0 && hasGameServerAdminToken(),
          servers: telemetry,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin operations metrics failed", error);
    return NextResponse.json(
      { error: "Operasyon analitiği alınamadı." },
      { status: 503 },
    );
  }
}
