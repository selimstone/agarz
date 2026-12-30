import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { requireAdmin } from "@/lib/admin-access";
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

  const urls = getGameServerAdminUrls();
  const configured = urls.length > 0 && hasGameServerAdminToken();
  const [servers, applicationDatabase] = await Promise.all([
    configured
      ? Promise.all(
          urls.map(async (url, index) => {
            const started = performance.now();
            const result = await callGameServerAdmin<Record<string, unknown>>(
              url,
              "/admin/telemetry",
              { timeoutMs: 5000 },
            );
            const latencyMs = Number((performance.now() - started).toFixed(2));
            const data = result.ok ? result.data ?? {} : {};
            const processData =
              data.process && typeof data.process === "object"
                ? (data.process as Record<string, unknown>)
                : {};
            const runtimeData =
              data.runtime && typeof data.runtime === "object"
                ? (data.runtime as Record<string, unknown>)
                : {};
            const databaseData =
              data.database && typeof data.database === "object"
                ? (data.database as Record<string, unknown>)
                : {};
            const redisReady = runtimeData.redisReady;
            const degraded =
              result.ok &&
              (databaseData.ok === false ||
                (runtimeData.redisEnabled === true && redisReady !== true));
            return {
              id: "server-" + (index + 1),
              label: "Oyun sunucusu " + (index + 1),
              status: !result.ok ? "offline" : degraded ? "degraded" : "online",
              latencyMs,
              ...(result.ok
                ? data
                : { error: "Sunucudan güvenli telemetry yanıtı alınamadı." }),
              process: result.ok ? processData : null,
              runtime: result.ok ? runtimeData : null,
              database: result.ok ? databaseData : null,
            };
          }),
        )
      : Promise.resolve([]),
    (async () => {
      const started = performance.now();
      try {
        await db.execute(sql`SELECT 1`);
        return {
          ok: true,
          latencyMs: Number((performance.now() - started).toFixed(2)),
        };
      } catch {
        return { ok: false, latencyMs: null };
      }
    })(),
  ]);

  return NextResponse.json(
    {
      configured,
      servers,
      applicationDatabase,
      checkedAt: new Date().toISOString(),
      configurationMessage: configured
        ? null
        : "GAME_SERVER_ADMIN_TOKEN ve GAME_SERVER_ADMIN_URL(S) yapılandırılmalı.",
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
