import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function getHealthUrls(): string[] {
  const many = (process.env.GAME_SERVER_HEALTH_URLS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  if (many.length) return many;
  if (process.env.GAME_SERVER_HEALTH_URL)
    return [process.env.GAME_SERVER_HEALTH_URL];
  const publicUrl =
    process.env.GAME_SERVER_PUBLIC_URL ?? process.env.NEXT_PUBLIC_GAME_WS_URL;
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

export async function GET() {
  const urls = getHealthUrls();
  const checkedAt = new Date().toISOString();
  if (!urls.length) {
    return NextResponse.json({
      status: "offline",
      ffaEnabled: false,
      players: null,
      rooms: null,
      uptimeSeconds: null,
      availableRooms: [],
      roomStats: [],
      checkedAt,
      message: "GAME_SERVER_HEALTH_URL yapılandırılmamış.",
    });
  }

  const responses = await Promise.all(
    urls.map(async (url) => {
      try {
        const response = await fetch(url, {
          cache: "no-store",
          signal: AbortSignal.timeout(3500),
        });
        const data = (await response.json().catch(() => null)) as Record<
          string,
          unknown
        > | null;
        if (!response.ok || data?.status !== "ok") return null;
        return data;
      } catch {
        return null;
      }
    }),
  );

  const healthy = responses.filter(
    (value): value is Record<string, unknown> => value !== null,
  );
  if (!healthy.length) {
    return NextResponse.json({
      status: "offline",
      ffaEnabled: false,
      players: null,
      rooms: null,
      uptimeSeconds: null,
      availableRooms: [],
      roomStats: [],
      checkedAt,
      message: "FFA oyun sunucularından sağlık yanıtı alınamadı.",
    });
  }

  const roomMap = new Map<
    string,
    {
      roomId: string;
      status: string;
      players: number;
      observers: number;
      remainingSeconds: number | null;
      isTournamentRoom: boolean;
      tournamentStatus: string | null;
      entryLockSeconds: number | null;
      playerEntryOpen: boolean | null;
      observerEntryOpen: boolean | null;
      durationMinutes: number | null;
    }
  >();
  for (const server of healthy) {
    const roomStats = Array.isArray(server.roomStats) ? server.roomStats : [];
    for (const item of roomStats) {
      if (!item || typeof item !== "object") continue;
      const row = item as Record<string, unknown>;
      if (typeof row.roomId !== "string") continue;
      const current = roomMap.get(row.roomId) ?? {
        roomId: row.roomId,
        status: "idle",
        players: 0,
        observers: 0,
        remainingSeconds: null,
        isTournamentRoom: row.isTournamentRoom === true,
        tournamentStatus:
          typeof row.tournamentStatus === "string"
            ? row.tournamentStatus
            : null,
        entryLockSeconds:
          typeof row.entryLockSeconds === "number"
            ? row.entryLockSeconds
            : null,
        playerEntryOpen:
          typeof row.playerEntryOpen === "boolean"
            ? row.playerEntryOpen
            : null,
        observerEntryOpen:
          typeof row.observerEntryOpen === "boolean"
            ? row.observerEntryOpen
            : null,
        durationMinutes:
          typeof row.durationMinutes === "number"
            ? row.durationMinutes
            : null,
      };
      current.players += typeof row.players === "number" ? row.players : 0;
      current.observers +=
        typeof row.observers === "number" ? row.observers : 0;
      if (typeof row.remainingSeconds === "number")
        current.remainingSeconds = row.remainingSeconds;
      if (typeof row.isTournamentRoom === "boolean")
        current.isTournamentRoom = row.isTournamentRoom;
      if (typeof row.tournamentStatus === "string")
        current.tournamentStatus = row.tournamentStatus;
      if (typeof row.entryLockSeconds === "number")
        current.entryLockSeconds = row.entryLockSeconds;
      if (typeof row.playerEntryOpen === "boolean")
        current.playerEntryOpen = row.playerEntryOpen;
      if (typeof row.observerEntryOpen === "boolean")
        current.observerEntryOpen = row.observerEntryOpen;
      if (typeof row.durationMinutes === "number")
        current.durationMinutes = row.durationMinutes;
      if (row.status === "active") current.status = "active";
      if (row.status === "disabled" && current.status !== "active")
        current.status = "disabled";
      roomMap.set(row.roomId, current);
    }
  }

  const availableRooms = [
    ...new Set(
      healthy.flatMap((item) =>
        Array.isArray(item.availableRooms)
          ? item.availableRooms.filter(
              (room): room is string => typeof room === "string",
            )
          : [],
      ),
    ),
  ].sort();

  return NextResponse.json(
    {
      status: "online",
      ffaEnabled: healthy.every((item) => item.ffaEnabled !== false),
      players: healthy.reduce(
        (sum, item) =>
          sum + (typeof item.players === "number" ? item.players : 0),
        0,
      ),
      rooms: healthy.reduce(
        (sum, item) => sum + (typeof item.rooms === "number" ? item.rooms : 0),
        0,
      ),
      uptimeSeconds: Math.min(
        ...healthy.map((item) =>
          typeof item.uptimeSeconds === "number" ? item.uptimeSeconds : 0,
        ),
      ),
      availableRooms,
      roomStats: [...roomMap.values()].sort((a, b) =>
        a.roomId.localeCompare(b.roomId),
      ),
      checkedAt,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
