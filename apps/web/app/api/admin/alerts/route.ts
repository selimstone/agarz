import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, inArray, lt } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  adminAlerts,
  adminAuditLog,
  reports,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest } from "@/lib/auth-session";
import {
  callGameServerAdmin,
  getGameServerAdminUrls,
  hasGameServerAdminToken,
} from "@/lib/game-server-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type DetectedAlert = {
  alertKey: string;
  category: string;
  severity: "critical" | "warning" | "info";
  title: string;
  message: string;
  targetType?: string;
  targetId?: string;
};
type InstanceSnapshot = {
  index: number;
  instanceId: string;
  startedAt: string;
};

const alertCategoryLabels: Record<string, string> = {
  server: "Oyun sunucusu",
  performance: "Performans",
  database: "Veritabanı",
  redis: "Önbellek bağlantısı",
  reports: "Oyuncu şikâyetleri",
  system_state: "Sistem durumu",
};

const alertTargetLabels: Record<string, string> = {
  user: "Oyuncu hesabı",
  player: "Oyuncu",
  report: "Şikâyet",
  game_server: "Oyun sunucusu",
  game_system: "Oyun sistemi",
  match: "Maç",
  admin_alert: "Yönetim uyarısı",
  tournament_room: "Turnuva odası",
  tournament: "Turnuva",
};

const alertHistoryActionLabels: Record<string, string> = {
  "alert.created": "Uyarı oluşturuldu",
  "alerts.scan_completed": "Uyarı taraması tamamlandı",
  "admin.alert.created": "Uyarı oluşturuldu",
  "admin.alert.resolved": "Uyarı çözüldü",
  "admin.alert.reopened": "Uyarı yeniden açıldı",
};

function alertReferenceLabel(value: string | null) {
  if (!value) return null;
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value))
    return "Kayıt #" + value.slice(0, 8).toUpperCase();
  const server = value.match(/^server-(\\d+)$/i);
  if (server) return "Sunucu " + server[1];
  const room = value.match(/^(ffa|safe-zone)-(\\d+)$/i);
  if (room)
    return (room[1].toLowerCase() === "ffa" ? "FFA " : "Güvenli Alan ") + room[2];
  return value.replace(/[._-]+/g, " ");
}

function objectValue(value: unknown): Record<string, unknown> {
  return value && typeof value === "object"
    ? (value as Record<string, unknown>)
    : {};
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;
  try {
    const rows = await db
      .select()
      .from(adminAlerts)
      .orderBy(desc(adminAlerts.lastSeenAt))
      .limit(300);
    const alerts = rows.filter((row) => row.category !== "system_state").slice(0, 150);
    const ids = alerts.map((alert) => alert.id);
    const history = ids.length
      ? await db
          .select({
            id: adminAuditLog.id,
            targetId: adminAuditLog.targetId,
            action: adminAuditLog.action,
            actorUserId: adminAuditLog.actorUserId,
            reason: adminAuditLog.reason,
            beforeState: adminAuditLog.beforeState,
            afterState: adminAuditLog.afterState,
            createdAt: adminAuditLog.createdAt,
          })
          .from(adminAuditLog)
          .where(
            and(
              eq(adminAuditLog.targetType, "admin_alert"),
              inArray(adminAuditLog.targetId, ids),
            ),
          )
          .orderBy(desc(adminAuditLog.createdAt))
          .limit(500)
      : [];
    const historyByAlert = new Map<string, typeof history>();
    for (const item of history) {
      if (!item.targetId) continue;
      const current = historyByAlert.get(item.targetId) ?? [];
      current.push(item);
      historyByAlert.set(item.targetId, current);
    }
    return NextResponse.json(
      {
        alerts: alerts.map((alert) => ({
          ...alert,
          categoryLabel:
            alertCategoryLabels[alert.category] ?? "Diğer sistem uyarısı",
          targetTypeLabel: alert.targetType
            ? alertTargetLabels[alert.targetType] ?? "İlgili kayıt"
            : null,
          targetIdLabel: alertReferenceLabel(alert.targetId),
          history: (historyByAlert.get(alert.id) ?? []).map((item) => ({
            ...item,
            actionLabel:
              alertHistoryActionLabels[item.action] ?? "Uyarı işlemi güncellendi",
          })),
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin alert list failed", error);
    return NextResponse.json({ error: "Uyarılar alınamadı." }, { status: 503 });
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;

  const now = new Date();
  const detected: DetectedAlert[] = [];
  const instanceSnapshots: InstanceSnapshot[] = [];

  try {
    const urls = getGameServerAdminUrls();
    if (!urls.length) {
      detected.push({
        alertKey: "game-server:not-configured",
        category: "server",
        severity: "warning",
        title: "Oyun sunucusu yapılandırılmamış",
        message: "GAME_SERVER_ADMIN_URL(S) ayarı bulunamadı.",
      });
    } else if (!hasGameServerAdminToken()) {
      detected.push({
        alertKey: "game-server:admin-token-missing",
        category: "server",
        severity: "warning",
        title: "Game-server yönetim bağlantısı eksik",
        message:
          "GAME_SERVER_ADMIN_TOKEN yapılandırılmadığı için ayrıntılı telemetri alınamıyor.",
      });
    } else {
      const results = await Promise.all(
        urls.map((url) =>
          callGameServerAdmin<Record<string, unknown>>(
            url,
            "/admin/telemetry",
            { timeoutMs: 5000 },
          ),
        ),
      );
      results.forEach((result, index) => {
        if (!result.ok || !result.data) {
          detected.push({
            alertKey: "game-server:unreachable:" + index,
            category: "server",
            severity: "critical",
            title: "Oyun sunucusu telemetri vermiyor",
            message: "Token korumalı telemetri uç noktasından yanıt alınamadı.",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });
          return;
        }

        const data = result.data;
        const processStats = objectValue(data.process);
        const runtimeStats = objectValue(data.runtime);
        const tickStats = objectValue(data.tick);
        const loopStats = objectValue(data.eventLoopDelay);
        const databaseStats = objectValue(data.database);
        const trafficStats = objectValue(data.traffic);
        const errorStats = objectValue(data.errors);
        const roomStats = Array.isArray(data.roomStats) ? data.roomStats : [];
        const instanceId =
          typeof data.instanceId === "string" ? data.instanceId : null;
        const startedAt =
          typeof data.startedAt === "string" ? data.startedAt : null;
        if (instanceId && startedAt)
          instanceSnapshots.push({ index, instanceId, startedAt });

        if (
          typeof processStats.cpuPercent === "number" &&
          processStats.cpuPercent > 85
        )
          detected.push({
            alertKey: "game-server:cpu-high:" + index,
            category: "performance",
            severity: "warning",
            title: "Game-server CPU kullanımı yüksek",
            message:
              "Son örnekte CPU kullanımı %" +
              processStats.cpuPercent.toFixed(1) +
              " ölçüldü (eşik: %85).",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });

        if (typeof tickStats.p99Ms === "number" && tickStats.p99Ms > 33.34)
          detected.push({
            alertKey: "game-server:tick-lag:" + index,
            category: "performance",
            severity: tickStats.p99Ms > 66.68 ? "critical" : "warning",
            title: "Oyun döngüsü hedef süresini aşıyor",
            message:
              "Tick p99 " +
              tickStats.p99Ms.toFixed(2) +
              " ms; 30 Hz hedef bütçesi 33.34 ms.",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });

        if (typeof loopStats.p99Ms === "number" && loopStats.p99Ms > 100)
          detected.push({
            alertKey: "game-server:event-loop-lag:" + index,
            category: "performance",
            severity: loopStats.p99Ms > 250 ? "critical" : "warning",
            title: "Node.js event loop gecikmesi yüksek",
            message:
              "Event-loop p99 " +
              loopStats.p99Ms.toFixed(2) +
              " ms (eşik: 100 ms).",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });

        if (databaseStats.ok === false)
          detected.push({
            alertKey: "game-server:database-unavailable:" + index,
            category: "database",
            severity: "critical",
            title: "Game-server veritabanına erişemiyor",
            message: "Telemetri sorgusunda PostgreSQL SELECT 1 başarısız oldu.",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });
        else if (
          typeof databaseStats.latencyMs === "number" &&
          databaseStats.latencyMs > 250
        )
          detected.push({
            alertKey: "game-server:database-latency:" + index,
            category: "database",
            severity: databaseStats.latencyMs > 1000 ? "critical" : "warning",
            title: "Veritabanı yanıt süresi yükseldi",
            message:
              "PostgreSQL SELECT 1 " +
              databaseStats.latencyMs.toFixed(1) +
              " ms sürdü.",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });

        if (
          runtimeStats.redisEnabled === true &&
          runtimeStats.redisReady === false
        )
          detected.push({
            alertKey: "game-server:redis-unavailable:" + index,
            category: "redis",
            severity: "critical",
            title: "Game-server Redis bağlantısı koptu",
            message: "Redis etkin ancak istemci hazır durumda değil.",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });
        else if (
          runtimeStats.redisEnabled === true &&
          typeof runtimeStats.redisLatencyMs === "number" &&
          runtimeStats.redisLatencyMs > 50
        )
          detected.push({
            alertKey: "game-server:redis-latency:" + index,
            category: "redis",
            severity: runtimeStats.redisLatencyMs > 150 ? "critical" : "warning",
            title: "Redis yanıt süresi yükseldi",
            message:
              "Redis PING " +
              runtimeStats.redisLatencyMs.toFixed(1) +
              " ms sürdü.",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });

        if (
          typeof errorStats.gameErrorMessagesSent === "number" &&
          errorStats.gameErrorMessagesSent >= 50
        )
          detected.push({
            alertKey: "game-server:error-volume:" + index,
            category: "application",
            severity:
              errorStats.gameErrorMessagesSent >= 200 ? "critical" : "warning",
            title: "Oyun sunucusu hata mesajı sayısı yükseldi",
            message:
              "Bu süreç açıldığından beri " +
              errorStats.gameErrorMessagesSent +
              " hata türünde WebSocket mesajı gönderildi.",
            targetType: "game_server",
            targetId: "server-" + (index + 1),
          });

        for (const room of roomStats) {
          if (!room || typeof room !== "object") continue;
          const row = room as Record<string, unknown>;
          if (
            typeof row.roomId === "string" &&
            typeof row.players === "number" &&
            typeof row.maxPlayers === "number" &&
            row.maxPlayers > 0 &&
            row.players >= row.maxPlayers
          )
            detected.push({
              alertKey:
                "game-server:room-full:" + index + ":" + row.roomId,
              category: "capacity",
              severity: "warning",
              title: "Oda oyuncu kapasitesine ulaştı",
              message:
                row.roomId.toUpperCase() +
                " odası " +
                row.players +
                "/" +
                row.maxPlayers +
                " oyuncu kapasitesinde.",
              targetType: "game_room",
              targetId: row.roomId,
            });
        }

        // The game-server process ID may remain constant across a restart.
        // Compare both the instance ID and the server start timestamp.
      });

      if (instanceSnapshots.length) {
        const keys = instanceSnapshots.map(
          (snapshot) => "monitor:last-instance:" + snapshot.index,
        );
        const previous = await db
          .select({
            alertKey: adminAlerts.alertKey,
            targetId: adminAlerts.targetId,
          })
          .from(adminAlerts)
          .where(inArray(adminAlerts.alertKey, keys));
        const previousByKey = new Map(previous.map((row) => [row.alertKey, row.targetId]));
        for (const snapshot of instanceSnapshots) {
          const key = "monitor:last-instance:" + snapshot.index;
          const prior = previousByKey.get(key);
          const current = snapshot.instanceId + "@" + snapshot.startedAt;
          if (prior && prior !== current) {
            detected.push({
              alertKey:
                "game-server:restarted:" +
                snapshot.index +
                ":" +
                encodeURIComponent(snapshot.startedAt),
              category: "server",
              severity: "warning",
              title: "Oyun sunucusu yeniden başladı",
              message:
                "Sunucunun instance kimliği veya başlangıç zamanı değişti. Yeni başlangıç: " +
                snapshot.startedAt +
                ". Bunun planlı bir dağıtım olup olmadığını kontrol et.",
              targetType: "game_server",
              targetId: "server-" + (snapshot.index + 1),
            });
          }
        }
      }
    }

    const [stale] = await db
      .select({ value: count() })
      .from(reports)
      .where(
        and(
          inArray(reports.status, ["open", "reviewing"]),
          lt(reports.createdAt, new Date(now.getTime() - 24 * 60 * 60 * 1000)),
        ),
      );
    if ((stale?.value ?? 0) > 0)
      detected.push({
        alertKey: "moderation:stale-open-reports",
        category: "moderation",
        severity: "warning",
        title: "Bekleyen raporlar 24 saati aştı",
        message:
          (stale?.value ?? 0) +
          " açık rapor 24 saatten uzun süredir işlem bekliyor.",
        targetType: "reports",
      });

    await db.transaction(async (tx) => {
      const detectedKeys = detected.map((item) => item.alertKey);
      const priorRows = detectedKeys.length
        ? await tx
            .select()
            .from(adminAlerts)
            .where(inArray(adminAlerts.alertKey, detectedKeys))
        : [];
      const priorByKey = new Map(priorRows.map((row) => [row.alertKey, row]));

      for (const alert of detected) {
        const before = priorByKey.get(alert.alertKey);
        const [after] = await tx
          .insert(adminAlerts)
          .values({
            ...alert,
            status: "active",
            firstSeenAt: now,
            lastSeenAt: now,
            updatedAt: now,
            resolvedAt: null,
          })
          .onConflictDoUpdate({
            target: adminAlerts.alertKey,
            set: {
              category: alert.category,
              severity: alert.severity,
              title: alert.title,
              message: alert.message,
              targetType: alert.targetType ?? null,
              targetId: alert.targetId ?? null,
              status: "active",
              lastSeenAt: now,
              resolvedAt: null,
              updatedAt: now,
            },
          })
          .returning();

        const changed =
          !before ||
          before.status !== "active" ||
          before.severity !== alert.severity ||
          before.message !== alert.message;
        if (changed && after) {
          await tx.insert(adminAuditLog).values({
            actorUserId: access.user.id,
            action: before ? "alert.updated" : "alert.created",
            targetType: "admin_alert",
            targetId: after.id,
            reason: alert.title,
            beforeState: before
              ? {
                  status: before.status,
                  severity: before.severity,
                  message: before.message,
                }
              : null,
            afterState: {
              alertKey: alert.alertKey,
              status: "active",
              severity: alert.severity,
              message: alert.message,
              targetType: alert.targetType ?? null,
              targetId: alert.targetId ?? null,
            },
          });
        }
      }

      // Keep last-seen server identity inside a hidden monitor-state row.
      for (const snapshot of instanceSnapshots) {
        const alertKey = "monitor:last-instance:" + snapshot.index;
        await tx
          .insert(adminAlerts)
          .values({
            alertKey,
            category: "system_state",
            severity: "info",
            title: "Server instance checkpoint",
            message: "Internal monitoring state.",
            targetType: "monitor_state",
            targetId: snapshot.instanceId + "@" + snapshot.startedAt,
            status: "resolved",
            firstSeenAt: now,
            lastSeenAt: now,
            resolvedAt: now,
            updatedAt: now,
          })
          .onConflictDoUpdate({
            target: adminAlerts.alertKey,
            set: {
              targetId: snapshot.instanceId + "@" + snapshot.startedAt,
              lastSeenAt: now,
              resolvedAt: now,
              updatedAt: now,
            },
          });
      }

      const current = await tx
        .select()
        .from(adminAlerts)
        .where(eq(adminAlerts.status, "active"));
      const activeKeys = new Set(detectedKeys);
      for (const item of current) {
        if (activeKeys.has(item.alertKey)) continue;
        await tx
          .update(adminAlerts)
          .set({ status: "resolved", resolvedAt: now, updatedAt: now })
          .where(eq(adminAlerts.id, item.id));
        await tx.insert(adminAuditLog).values({
          actorUserId: access.user.id,
          action: "alert.resolved",
          targetType: "admin_alert",
          targetId: item.id,
          reason: "Tarama sırasında uyarı koşulu artık tespit edilmedi.",
          beforeState: {
            status: item.status,
            severity: item.severity,
            message: item.message,
          },
          afterState: { status: "resolved", resolvedAt: now.toISOString() },
        });
      }
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "alerts.scan_completed",
        targetType: "admin_alerts",
        targetId: "monitoring-scan",
        reason: "Sunucu ve moderasyon uyarıları tarandı.",
        afterState: {
          detectedCount: detected.length,
          alertKeys: detected.map((item) => item.alertKey),
        },
      });
    });

    const rows = await db
      .select()
      .from(adminAlerts)
      .orderBy(desc(adminAlerts.lastSeenAt))
      .limit(300);
    const alerts = rows.filter((row) => row.category !== "system_state").slice(0, 150);
    const alertIds = alerts.map((alert) => alert.id);
    const history = alertIds.length
      ? await db
          .select({
            id: adminAuditLog.id,
            targetId: adminAuditLog.targetId,
            action: adminAuditLog.action,
            actorUserId: adminAuditLog.actorUserId,
            reason: adminAuditLog.reason,
            beforeState: adminAuditLog.beforeState,
            afterState: adminAuditLog.afterState,
            createdAt: adminAuditLog.createdAt,
          })
          .from(adminAuditLog)
          .where(
            and(
              eq(adminAuditLog.targetType, "admin_alert"),
              inArray(adminAuditLog.targetId, alertIds),
            ),
          )
          .orderBy(desc(adminAuditLog.createdAt))
          .limit(500)
      : [];
    const historyByAlert = new Map<string, typeof history>();
    for (const item of history) {
      if (!item.targetId) continue;
      const current = historyByAlert.get(item.targetId) ?? [];
      current.push(item);
      historyByAlert.set(item.targetId, current);
    }

    return NextResponse.json({
      success: true,
      detectedCount: detected.length,
      alerts: alerts.map((alert) => ({
        ...alert,
        history: historyByAlert.get(alert.id) ?? [],
      })),
    });
  } catch (error) {
    console.error("Admin alert scan failed", error);
    return NextResponse.json(
      { error: "Uyarı taraması tamamlanamadı. Şema ve veritabanı bağlantısını kontrol edin." },
      { status: 503 },
    );
  }
}
