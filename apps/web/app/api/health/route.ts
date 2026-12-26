import { NextRequest, NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@agarz/database";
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
  const checkedAt = new Date().toISOString();
  let database: "ok" | "error" = "ok";
  let gameServer: "ok" | "unreachable" = "unreachable";
  let gameDetails: unknown = null;

  try {
    await db.execute(sql`SELECT 1`);
  } catch (error) {
    database = "error";
    console.error("Health check: PostgreSQL unavailable", error);
  }

  const configuredWsUrl =
    process.env.GAME_SERVER_PUBLIC_URL ?? "ws://localhost:4000";
  const gameHttpUrl = configuredWsUrl
    .replace(/^wss:/, "https:")
    .replace(/^ws:/, "http:")
    .replace(/\/$/, "");
  try {
    const response = await fetch(gameHttpUrl + "/health", {
      cache: "no-store",
      signal: AbortSignal.timeout(2_500),
    });
    if (response.ok) {
      gameServer = "ok";
      gameDetails = await response.json().catch(() => null);
    }
  } catch {
    gameServer = "unreachable";
  }

  const redis = process.env.REDIS_URL
    ? gameDetails &&
      typeof gameDetails === "object" &&
      "redis" in gameDetails &&
      (gameDetails as { redis?: string }).redis === "ok"
      ? "ok"
      : "unavailable"
    : "not-configured";
  const healthy =
    database === "ok" &&
    gameServer === "ok" &&
    (!process.env.REDIS_URL || redis === "ok");
  return NextResponse.json(
    {
      status: healthy ? "ok" : "degraded",
      checkedAt,
      services: { database, gameServer, redis },
      gameDetails,
    },
    { status: healthy ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
