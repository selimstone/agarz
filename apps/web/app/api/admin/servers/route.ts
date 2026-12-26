import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function healthUrls() {
  const configured = (process.env.GAME_SERVER_HEALTH_URLS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (configured.length) return configured;
  if (process.env.GAME_SERVER_HEALTH_URL)
    return [process.env.GAME_SERVER_HEALTH_URL];
  const publicUrl = process.env.GAME_SERVER_PUBLIC_URL;
  if (!publicUrl) return [];
  try {
    const url = new URL(publicUrl);
    url.protocol = url.protocol === "wss:" ? "https:" : "http:";
    url.pathname = "/health";
    url.search = "";
    url.hash = "";
    return [url.toString()];
  } catch {
    return [];
  }
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "auditor",
  ]);
  if (!access.ok) return access.response;
  const urls = healthUrls();
  const servers = await Promise.all(
    urls.map(async (url, index) => {
      const started = Date.now();
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: AbortSignal.timeout(3500),
        });
        const data = (await response.json().catch(() => null)) as Record<
          string,
          unknown
        > | null;
        return {
          id: `server-${index + 1}`,
          url: url.replace(/\/health$/, ""),
          status: response.ok && data?.status === "ok" ? "online" : "degraded",
          httpStatus: response.status,
          latencyMs: Date.now() - started,
          uptimeSeconds:
            typeof data?.uptimeSeconds === "number" ? data.uptimeSeconds : null,
          startedAt:
            typeof data?.startedAt === "string" ? data.startedAt : null,
          rooms: typeof data?.rooms === "number" ? data.rooms : null,
          players: typeof data?.players === "number" ? data.players : null,
          ffaEnabled: data?.ffaEnabled !== false,
          availableRooms: Array.isArray(data?.availableRooms)
            ? data.availableRooms
            : [],
          roomStats: Array.isArray(data?.roomStats) ? data.roomStats : [],
          redis: typeof data?.redis === "string" ? data.redis : "unknown",
          instanceId:
            typeof data?.instanceId === "string" ? data.instanceId : null,
          region: typeof data?.region === "string" ? data.region : "unknown",
          metrics:
            data?.metrics && typeof data.metrics === "object"
              ? data.metrics
              : null,
        };
      } catch {
        return {
          id: `server-${index + 1}`,
          url: url.replace(/\/health$/, ""),
          status: "offline",
          httpStatus: null,
          latencyMs: Date.now() - started,
          uptimeSeconds: null,
          startedAt: null,
          rooms: null,
          players: null,
          ffaEnabled: false,
          availableRooms: [],
          roomStats: [],
          redis: "unknown",
          instanceId: null,
          region: "unknown",
          metrics: null,
        };
      }
    }),
  );
  return NextResponse.json(
    {
      configured: urls.length > 0,
      servers,
      checkedAt: new Date().toISOString(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
