import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, inArray, lt } from "drizzle-orm";
import { db } from "@agarz/database";
import { adminAlerts, adminAuditLog, reports } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest } from "@/lib/auth-session";
import {
  callGameServerAdmin,
  getGameServerAdminUrls,
  hasGameServerAdminToken,
} from "@/lib/game-server-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;
  try {
    const alerts = await db
      .select()
      .from(adminAlerts)
      .orderBy(desc(adminAlerts.lastSeenAt))
      .limit(150);
    return NextResponse.json(
      { alerts },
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
  const detected: Array<{
    alertKey: string;
    category: string;
    severity: "critical" | "warning" | "info";
    title: string;
    message: string;
    targetType?: string;
    targetId?: string;
  }> = [];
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
            message:
              result.error ?? "Yönetim telemetri uç noktası yanıt vermedi.",
            targetType: "game_server",
            targetId: result.url,
          });
          return;
        }
        const data = result.data as Record<string, unknown>;
        const processStats =
          data.process && typeof data.process === "object"
            ? (data.process as Record<string, unknown>)
            : {};
        const runtimeStats =
          data.runtime && typeof data.runtime === "object"
            ? (data.runtime as Record<string, unknown>)
            : {};
        const tickStats =
          data.tick && typeof data.tick === "object"
            ? (data.tick as Record<string, unknown>)
            : {};
        const loopStats =
          data.eventLoopDelay && typeof data.eventLoopDelay === "object"
            ? (data.eventLoopDelay as Record<string, unknown>)
            : {};
        const databaseStats =
          data.database && typeof data.database === "object"
            ? (data.database as Record<string, unknown>)
            : {};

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
            targetId: result.url,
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
            targetId: result.url,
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
            targetId: result.url,
          });
        if (databaseStats.ok === false)
          detected.push({
            alertKey: "game-server:database-unavailable:" + index,
            category: "database",
            severity: "critical",
            title: "Game-server veritabanına erişemiyor",
            message: "Telemetri sorgusunda PostgreSQL SELECT 1 başarısız oldu.",
            targetType: "game_server",
            targetId: result.url,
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
            targetId: result.url,
          });
      });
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
      for (const alert of detected) {
        await tx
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
          });
      }
      const current = await tx
        .select({ id: adminAlerts.id, alertKey: adminAlerts.alertKey })
        .from(adminAlerts)
        .where(eq(adminAlerts.status, "active"));
      const activeKeys = new Set(detected.map((item) => item.alertKey));
      for (const item of current) {
        if (activeKeys.has(item.alertKey)) continue;
        await tx
          .update(adminAlerts)
          .set({ status: "resolved", resolvedAt: now, updatedAt: now })
          .where(eq(adminAlerts.id, item.id));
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
    const alerts = await db
      .select()
      .from(adminAlerts)
      .orderBy(desc(adminAlerts.lastSeenAt))
      .limit(150);
    return NextResponse.json({
      success: true,
      detectedCount: detected.length,
      alerts,
    });
  } catch (error) {
    console.error("Admin alert scan failed", error);
    return NextResponse.json(
      { error: "Uyarı taraması tamamlanamadı." },
      { status: 503 },
    );
  }
}
