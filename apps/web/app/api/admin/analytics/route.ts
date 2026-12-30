import { NextRequest, NextResponse } from "next/server";
import {
  and,
  asc,
  count,
  desc,
  eq,
  gte,
  isNotNull,
  sql,
} from "drizzle-orm";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  matches,
  playerProfiles,
  playerRecords,
  users,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import {
  callGameServerAdmin,
  getGameServerAdminUrls,
  hasGameServerAdminToken,
} from "@/lib/game-server-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

function istanbulDayKey(value: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(value);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "00";
  return get("year") + "-" + get("month") + "-" + get("day");
}

function addDayKey(value: string, amount: number): string {
  const date = new Date(value + "T00:00:00.000Z");
  date.setUTCDate(date.getUTCDate() + amount);
  return date.toISOString().slice(0, 10);
}

function istanbulHour(value: Date): number {
  return Number(
    new Intl.DateTimeFormat("en-GB", {
      timeZone: "Europe/Istanbul",
      hour: "2-digit",
      hourCycle: "h23",
    }).format(value),
  );
}

function hourLabel(value: Date): string {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
  }).format(value);
}

function dayLabel(value: string): string {
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "2-digit",
    month: "short",
  }).format(new Date(value + "T12:00:00.000Z"));
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const now = new Date();
  const last24h = new Date(now.getTime() - DAY_MS);
  const last7d = new Date(now.getTime() - 7 * DAY_MS);
  const last30d = new Date(now.getTime() - 30 * DAY_MS);
  const last60d = new Date(now.getTime() - 60 * DAY_MS);

  try {
    const [
      [totalUsers],
      [newUsers24h],
      newUsers30dRows,
      activityRows,
      firstActivityRows,
      endedSessionRows,
      matchRows,
      winners,
    ] = await Promise.all([
      db.select({ value: count() }).from(users),
      db
        .select({ value: count() })
        .from(users)
        .where(gte(users.createdAt, last24h)),
      db
        .select({ id: users.id, createdAt: users.createdAt })
        .from(users)
        .where(gte(users.createdAt, last30d))
        .orderBy(asc(users.createdAt))
        .limit(100_000),
      db
        .select({
          userId: accountActivityLogs.subjectUserId,
          createdAt: accountActivityLogs.createdAt,
          metadata: accountActivityLogs.metadata,
        })
        .from(accountActivityLogs)
        .where(
          and(
            eq(accountActivityLogs.action, "game.player_session_started"),
            gte(accountActivityLogs.createdAt, last60d),
            isNotNull(accountActivityLogs.subjectUserId),
          ),
        )
        .orderBy(asc(accountActivityLogs.createdAt))
        .limit(200_000),
      db
        .select({
          userId: accountActivityLogs.subjectUserId,
          firstActiveAt: sql<Date>`MIN(${accountActivityLogs.createdAt})`,
        })
        .from(accountActivityLogs)
        .where(
          and(
            eq(accountActivityLogs.action, "game.player_session_started"),
            isNotNull(accountActivityLogs.subjectUserId),
          ),
        )
        .groupBy(accountActivityLogs.subjectUserId)
        .limit(200_000),
      db
        .select({ metadata: accountActivityLogs.metadata })
        .from(accountActivityLogs)
        .where(
          and(
            eq(accountActivityLogs.action, "game.player_session_ended"),
            gte(accountActivityLogs.createdAt, last30d),
          ),
        )
        .limit(100_000),
      db
        .select({ roomId: matches.roomId, startedAt: matches.startedAt })
        .from(matches)
        .where(gte(matches.startedAt, last30d))
        .orderBy(asc(matches.startedAt))
        .limit(100_000),
      db
        .select({
          userId: playerRecords.userId,
          playerName: playerRecords.playerName,
          publicName: playerProfiles.publicName,
          wins: count(),
        })
        .from(playerRecords)
        .leftJoin(
          playerProfiles,
          eq(playerProfiles.userId, playerRecords.userId),
        )
        .where(
          and(
            eq(playerRecords.rank, 1),
            eq(playerRecords.reviewStatus, "verified"),
            isNotNull(playerRecords.userId),
          ),
        )
        .groupBy(
          playerRecords.userId,
          playerRecords.playerName,
          playerProfiles.publicName,
        )
        .orderBy(desc(count()))
        .limit(10),
    ]);

    const startRows = activityRows.filter(
      (row): row is typeof row & { userId: string } => Boolean(row.userId),
    );
    const activeUserIds = (from: Date) =>
      new Set(
        startRows
          .filter((row) => row.createdAt >= from)
          .map((row) => row.userId),
      );

    const dau = activeUserIds(last24h).size;
    const wau = activeUserIds(last7d).size;
    const mau = activeUserIds(last30d).size;
    const activeLast30 = activeUserIds(last30d);

    const userDays = new Map<string, Set<string>>();
    const dayUsers = new Map<string, Set<string>>();
    const roomSessions = new Map<string, { sessions: number; users: Set<string> }>();
    const hourSessions = Array.from({ length: 24 }, () => 0);
    for (const row of startRows) {
      const day = istanbulDayKey(row.createdAt);
      const byUser = userDays.get(row.userId) ?? new Set<string>();
      byUser.add(day);
      userDays.set(row.userId, byUser);
      const byDay = dayUsers.get(day) ?? new Set<string>();
      byDay.add(row.userId);
      dayUsers.set(day, byDay);

      if (row.createdAt >= last30d) {
        const roomId =
          typeof row.metadata.roomId === "string" ? row.metadata.roomId : "unknown";
        const room = roomSessions.get(roomId) ?? {
          sessions: 0,
          users: new Set<string>(),
        };
        room.sessions += 1;
        room.users.add(row.userId);
        roomSessions.set(roomId, room);
        hourSessions[istanbulHour(row.createdAt)] =
          (hourSessions[istanbulHour(row.createdAt)] ?? 0) + 1;
      }
    }

    const currentHourStart = Math.floor(now.getTime() / HOUR_MS) * HOUR_MS;
    const hourly24 = Array.from({ length: 24 }, (_, index) => {
      const bucketStart = new Date(
        currentHourStart - (23 - index) * HOUR_MS,
      );
      const bucketEnd = new Date(
        Math.min(bucketStart.getTime() + HOUR_MS, now.getTime()),
      );
      const players = new Set(
        startRows
          .filter(
            (row) =>
              row.createdAt >= bucketStart && row.createdAt < bucketEnd,
          )
          .map((row) => row.userId),
      );
      return { label: hourLabel(bucketStart), value: players.size };
    });

    const todayKey = istanbulDayKey(now);
    const daily7 = Array.from({ length: 7 }, (_, index) => {
      const day = addDayKey(todayKey, index - 6);
      return { label: dayLabel(day), value: dayUsers.get(day)?.size ?? 0 };
    });
    const daily30 = Array.from({ length: 30 }, (_, index) => {
      const day = addDayKey(todayKey, index - 29);
      return { label: dayLabel(day), value: dayUsers.get(day)?.size ?? 0 };
    });

    const peakHours = Array.from({ length: 24 }, (_, hour) => ({
      label: hour.toString().padStart(2, "0") + ":00",
      value: hourSessions[hour] ?? 0,
    }));

    const popularRooms = [...roomSessions.entries()]
      .map(([roomId, value]) => ({
        roomId,
        sessions: value.sessions,
        uniquePlayers: value.users.size,
      }))
      .sort((a, b) => b.sessions - a.sessions)
      .slice(0, 10);

    const firstActivityByUser = new Map<string, Date>();
    for (const row of firstActivityRows) {
      if (row.userId && row.firstActiveAt)
        firstActivityByUser.set(row.userId, new Date(row.firstActiveAt));
    }

    const returningPlayers = [...activeLast30].filter((userId) => {
      const first = firstActivityByUser.get(userId);
      return first ? first < last30d : false;
    }).length;

    function retentionFor(offset: number) {
      let eligible = 0;
      let returned = 0;
      const maturedCutoff = istanbulDayKey(
        new Date(now.getTime() - offset * DAY_MS),
      );
      for (const [userId, firstAt] of firstActivityByUser) {
        const firstDay = istanbulDayKey(firstAt);
        if (firstAt < last60d || firstDay > maturedCutoff) continue;
        eligible += 1;
        const expectedReturnDay = addDayKey(firstDay, offset);
        if (userDays.get(userId)?.has(expectedReturnDay)) returned += 1;
      }
      return {
        available: eligible > 0,
        eligible,
        returned,
        rate: eligible > 0 ? Number(((returned / eligible) * 100).toFixed(1)) : null,
      };
    }

    const endedDurations = endedSessionRows
      .map((row) => Number(row.metadata.durationSeconds))
      .filter((value) => Number.isFinite(value) && value >= 0);
    const averageSessionSeconds = endedDurations.length
      ? Number(
          (
            endedDurations.reduce((sum, value) => sum + value, 0) /
            endedDurations.length
          ).toFixed(1),
        )
      : null;

    const newUserIds = new Set(newUsers30dRows.map((row) => row.id));
    const firstMatchUserIds = new Set(
      startRows
        .filter((row) => newUserIds.has(row.userId))
        .map((row) => row.userId),
    );

    const matchCountsByDay = new Map<string, number>();
    const matchCountsByHourBucket = new Map<number, number>();
    for (const match of matchRows) {
      if (!match.startedAt) continue;
      const day = istanbulDayKey(match.startedAt);
      matchCountsByDay.set(day, (matchCountsByDay.get(day) ?? 0) + 1);
      if (match.startedAt >= last24h) {
        const bucket = Math.floor(match.startedAt.getTime() / HOUR_MS);
        matchCountsByHourBucket.set(
          bucket,
          (matchCountsByHourBucket.get(bucket) ?? 0) + 1,
        );
      }
    }
    const dailyMatches30 = Array.from({ length: 30 }, (_, index) => {
      const day = addDayKey(todayKey, index - 29);
      return { label: dayLabel(day), value: matchCountsByDay.get(day) ?? 0 };
    });
    const firstMatchHourBucket = Math.floor(last24h.getTime() / HOUR_MS);
    const hourlyMatches24 = Array.from({ length: 24 }, (_, index) => {
      const bucket = firstMatchHourBucket + index;
      return {
        label: hourLabel(new Date(bucket * HOUR_MS)),
        value: matchCountsByHourBucket.get(bucket) ?? 0,
      };
    });

    let concurrentPlayers: number | null = null;
    const serverUrls = getGameServerAdminUrls();
    if (hasGameServerAdminToken() && serverUrls.length) {
      const telemetry = await Promise.all(
        serverUrls.map((url) =>
          callGameServerAdmin<Record<string, unknown>>(
            url,
            "/admin/telemetry",
            { timeoutMs: 5000 },
          ),
        ),
      );
      if (telemetry.some((result) => result.ok && result.data)) {
        concurrentPlayers = telemetry.reduce((sum, result) => {
          const runtime = result.ok ? result.data?.runtime : null;
          const players =
            runtime && typeof runtime === "object"
              ? (runtime as Record<string, unknown>).players
              : null;
          return sum + (typeof players === "number" ? players : 0);
        }, 0);
      }
    }

    const earliestActivity = firstActivityByUser.size
      ? [...firstActivityByUser.values()].sort(
          (a, b) => a.getTime() - b.getTime(),
        )[0] ?? null
      : null;
    const trackingAvailable = startRows.length > 0;
    const dailyNewUsers = newUsers30dRows.length;
    const firstMatchUsers = firstMatchUserIds.size;

    return NextResponse.json(
      {
        checkedAt: now.toISOString(),
        tracking: {
          available: trackingAvailable,
          startedAt: earliestActivity?.toISOString() ?? null,
          message: trackingAvailable
            ? "Oyun oturumları kalıcı olarak kaydediliyor. Retention yalnızca izleme başladıktan sonraki gerçek oyun aktivitelerinden hesaplanır."
            : "Gerçek oyun oturumu verisi henüz kaydedilmedi. Bu ekran geçmiş web girişlerini oyun aktivitesi saymaz; ilk oyuncu oturumları kaydedildikçe grafikler dolacaktır.",
        },
        metrics: {
          totalUsers: totalUsers?.value ?? 0,
          dau: trackingAvailable ? dau : null,
          wau: trackingAvailable ? wau : null,
          mau: trackingAvailable ? mau : null,
          concurrentPlayers,
          averageSessionSeconds,
          newUsers24h: newUsers24h?.value ?? 0,
          newUsers30d: dailyNewUsers,
          returningPlayers: trackingAvailable ? returningPlayers : null,
          retention: {
            d1: retentionFor(1),
            d7: retentionFor(7),
            d30: retentionFor(30),
          },
          firstMatch: {
            newUsers: dailyNewUsers,
            reached: firstMatchUsers,
            rate:
              trackingAvailable && dailyNewUsers > 0
                ? Number(((firstMatchUsers / dailyNewUsers) * 100).toFixed(1))
                : null,
          },
        },
        charts: {
          hourlyPlayers24h: hourly24,
          dailyPlayers7d: daily7,
          dailyPlayers30d: daily30,
          peakHours,
          popularRooms,
          topWinners: winners.map((winner) => ({
            playerName: winner.publicName ?? winner.playerName,
            wins: winner.wins,
          })),
          hourlyMatches24,
          dailyMatches30,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin game analytics lookup failed", error);
    return NextResponse.json(
      { error: "Oyun analitiği alınamadı." },
      { status: 503 },
    );
  }
}
