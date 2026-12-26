import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SignJWT } from "jose";
import { consumeApiRateLimit, db, getSession } from "@agarz/database";
import {
  nameOwnerships,
  skins,
  tournamentGames,
  tournaments,
} from "@agarz/database/schema";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";
import { getWebRedisClient } from "@/lib/redis";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const requestSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1)
      .max(24)
      .regex(/^[\p{L}\p{N}_ .-]+$/u)
      .default("Guest"),
    room: z.enum(["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5", "auto"]),
    mode: z.enum(["player", "observer"]).default("player"),
    skinId: z.string().uuid().optional(),
    sessionId: z.string().uuid().optional(),
    tournamentGameId: z.string().uuid().optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const address = request.headers.get("x-real-ip") ?? "unknown";
  try {
    const allowed = await consumeApiRateLimit("ticket:" + address, 20, 60_000);
    if (!allowed)
      return NextResponse.json(
        { error: "Too many game tickets requested" },
        { status: 429 },
      );
  } catch (error) {
    console.error("Game ticket rate limiter unavailable", error);
    return NextResponse.json(
      { error: "Game ticket service is temporarily unavailable" },
      { status: 503 },
    );
  }

  const parsedBody = requestSchema.safeParse(await readJsonBody(request));
  if (!parsedBody.success) {
    return NextResponse.json(
      { error: "Invalid ticket request" },
      { status: 400 },
    );
  }

  const secret = process.env.GAME_TICKET_SECRET;
  if (!secret || new TextEncoder().encode(secret).byteLength < 32) {
    return NextResponse.json(
      { error: "Game ticket service is not configured" },
      { status: 503 },
    );
  }

  const sessionToken = request.cookies.get("agarz_session")?.value;
  let account: Awaited<ReturnType<typeof getSession>> = null;
  if (sessionToken) {
    try {
      account = await getSession(sessionToken);
    } catch {
      return NextResponse.json(
        { error: "Hesap oturumu doğrulanamadı." },
        { status: 503 },
      );
    }
    if (!account) {
      return NextResponse.json(
        { error: "Oturumun geçersiz veya süresi dolmuş. Yeniden giriş yap." },
        { status: 401 },
      );
    }
  }

  const {
    name: guestName,
    room,
    mode,
    skinId,
    sessionId,
    tournamentGameId,
  } = parsedBody.data;
  const requestedName = (account?.publicName ?? guestName).normalize("NFKC");
  const nameKey = requestedName.toLowerCase();
  let name = requestedName;
  try {
    const [ownership] = await db
      .select({
        ownerUserId: nameOwnerships.ownerUserId,
        reserved: nameOwnerships.reserved,
      })
      .from(nameOwnerships)
      .where(eq(nameOwnerships.nameKey, nameKey))
      .limit(1);
    if (account) {
      if (
        !ownership ||
        ownership.ownerUserId !== account.id ||
        ownership.reserved
      )
        name = "Guest";
    } else if (ownership) {
      name = "Guest";
    }
  } catch (error) {
    console.error("Game name ownership validation failed", error);
    return NextResponse.json(
      { error: "Oyuncu adı sahipliği doğrulanamadı." },
      { status: 503 },
    );
  }
  const playerSessionId = sessionId ?? randomUUID();
  let ticketRoomId: string = room === "auto" ? "" : room;
  let routingRoomId = ticketRoomId;
  if (tournamentGameId) {
    if (!account)
      return NextResponse.json(
        { error: "Turnuva maçına katılmak için giriş yapmalısın." },
        { status: 401 },
      );
    const [game] = await db
      .select({
        id: tournamentGames.id,
        roomId: tournamentGames.roomId,
        playerOneUserId: tournamentGames.playerOneUserId,
        playerTwoUserId: tournamentGames.playerTwoUserId,
        gameStatus: tournamentGames.status,
        tournamentStatus: tournaments.status,
      })
      .from(tournamentGames)
      .innerJoin(tournaments, eq(tournaments.id, tournamentGames.tournamentId))
      .where(eq(tournamentGames.id, tournamentGameId))
      .limit(1);
    if (
      !game ||
      game.gameStatus !== "pending" ||
      game.tournamentStatus !== "running" ||
      !game.roomId
    ) {
      return NextResponse.json(
        { error: "Turnuva maçı artık katılıma açık değil." },
        { status: 409 },
      );
    }
    if (
      mode === "player" &&
      ![game.playerOneUserId, game.playerTwoUserId].includes(account.id)
    ) {
      return NextResponse.json(
        { error: "Bu turnuva maçının oyuncusu değilsin." },
        { status: 403 },
      );
    }
    ticketRoomId = game.roomId;
  }
  let gameServerUrl =
    process.env.GAME_SERVER_PUBLIC_URL ??
    process.env.NEXT_PUBLIC_GAME_WS_URL ??
    "ws://localhost:4000";
  const configuredHealthUrls = (process.env.GAME_SERVER_HEALTH_URLS ?? "")
    .split(",")
    .map((value) => value.trim())
    .filter(Boolean);
  let healthUrls = configuredHealthUrls;
  if (!healthUrls.length && process.env.GAME_SERVER_HEALTH_URL) {
    healthUrls = [process.env.GAME_SERVER_HEALTH_URL];
  }
  if (!healthUrls.length) {
    try {
      const base = new URL(gameServerUrl);
      base.protocol = base.protocol === "wss:" ? "https:" : "http:";
      base.pathname = "/health";
      base.search = "";
      base.hash = "";
      healthUrls = [base.toString()];
    } catch {
      healthUrls = [];
    }
  }

  if (healthUrls.length) {
    try {
      const healthResponses = await Promise.all(
        healthUrls.map(async (healthUrl) => {
          try {
            const response = await fetch(healthUrl, {
              cache: "no-store",
              signal: AbortSignal.timeout(3500),
            });
            const health = (await response.json().catch(() => null)) as {
              status?: string;
              ffaEnabled?: boolean;
              availableRooms?: string[];
              roomStats?: Array<{
                roomId: string;
                status: string;
                players: number;
                observers?: number;
                maxPlayers?: number;
              }>;
              instanceId?: string;
              region?: string;
            } | null;
            return response.ok && health?.status === "ok" ? health : null;
          } catch {
            return null;
          }
        }),
      );
      const healthyServers = healthResponses.filter(
        (health): health is NonNullable<typeof health> => health !== null,
      );
      if (!healthyServers.length) {
        return NextResponse.json(
          { error: "FFA sunucularının tamamı çevrimdışı veya sağlıksız." },
          { status: 503 },
        );
      }
      if (!healthyServers.some((health) => health.ffaEnabled !== false)) {
        return NextResponse.json(
          { error: "FFA sunucuları yönetim tarafından geçici olarak kapatıldı." },
          { status: 503 },
        );
      }

      const availableRooms = [
        ...new Set(
          healthyServers.flatMap((health) => health.availableRooms ?? []),
        ),
      ].sort();
      const roomStats = healthyServers.flatMap((health) => health.roomStats ?? []);
      const roomLoad = new Map<
        string,
        { players: number; capacity: number; disabled: boolean }
      >();
      for (const candidate of availableRooms) {
        const entries = roomStats.filter((entry) => entry.roomId === candidate);
        roomLoad.set(candidate, {
          players: entries.reduce((sum, entry) => sum + (entry.players ?? 0), 0),
          capacity: entries.reduce(
            (sum, entry) => sum + (entry.maxPlayers ?? 100),
            0,
          ) || 100,
          disabled:
            entries.length > 0 && entries.every((entry) => entry.status === "disabled"),
        });
      }

      if (room === "auto") {
        const candidates = availableRooms
          .filter((candidate) => !roomLoad.get(candidate)?.disabled)
          .sort((left, right) => {
            const leftStats = roomLoad.get(left) ?? {
              players: 0,
              capacity: 100,
              disabled: false,
            };
            const rightStats = roomLoad.get(right) ?? {
              players: 0,
              capacity: 100,
              disabled: false,
            };
            const leftLoad = leftStats.players / Math.max(1, leftStats.capacity);
            const rightLoad = rightStats.players / Math.max(1, rightStats.capacity);
            return (
              leftLoad - rightLoad ||
              leftStats.players - rightStats.players ||
              left.localeCompare(right)
            );
          });
        if (!candidates.length) {
          return NextResponse.json(
            { error: "Otomatik eşleştirme için uygun FFA odası bulunamadı." },
            { status: 503 },
          );
        }
        ticketRoomId = candidates[0];
        routingRoomId = ticketRoomId;
      } else if (!availableRooms.includes(room)) {
        return NextResponse.json(
          { error: "Seçilen FFA odasının sahibi olan sunucu şu anda sağlıklı değil." },
          { status: 503 },
        );
      }
      // Redis room leases below resolve the selected room to its actual server.
    } catch (error) {
      console.error("Game-server fleet health check failed", error);
      return NextResponse.json(
        { error: "Oyun sunucularının durumu doğrulanamadı. Lütfen tekrar dene." },
        { status: 503 },
      );
    }
  }
  if (process.env.REDIS_URL) {
    try {
      const redis = await getWebRedisClient();
      const lease = await redis.get(`agarz:room-owner:${routingRoomId}`);
      if (!lease) {
        return NextResponse.json(
          { error: "Bu oyun odası şu anda bir oyun sunucusuna atanmadı." },
          { status: 503 },
        );
      }
      const ownership = JSON.parse(lease) as { publicUrl?: unknown };
      if (typeof ownership.publicUrl !== "string")
        throw new Error("Invalid room ownership record");
      const parsedUrl = new URL(ownership.publicUrl);
      if (parsedUrl.protocol !== "ws:" && parsedUrl.protocol !== "wss:") {
        throw new Error("Game server URL must use WebSocket protocol");
      }
      gameServerUrl = parsedUrl.toString();
      if (tournamentGameId) {
        // Tournament matches are hosted by the currently leased owner of the selected FFA room.
        await redis.set(`agarz:room-owner:${ticketRoomId}`, lease, { EX: 15 });
      }
    } catch (error) {
      console.error("Game room routing lookup failed", error);
      return NextResponse.json(
        { error: "Oyun odasının sunucusu bulunamıyor. Lütfen tekrar dene." },
        { status: 503 },
      );
    }
  }
  if (skinId) {
    const skinAccess = account
      ? or(eq(skins.ownerUserId, account.id), eq(skins.visibility, "public"))
      : eq(skins.visibility, "public");
    const [skin] = await db
      .select({ id: skins.id })
      .from(skins)
      .where(
        and(
          eq(skins.id, skinId),
          eq(skins.moderationStatus, "approved"),
          skinAccess,
        ),
      )
      .limit(1);
    if (!skin)
      return NextResponse.json(
        {
          error: "Yalnızca sahip olduğun ve onaylanmış skinleri seçebilirsin.",
        },
        { status: 404 },
      );
  }
  const ticket = await new SignJWT({
    name,
    roomId: ticketRoomId,
    mode,
    ...(tournamentGameId ? { tournamentGameId } : {}),
    ...(skinId ? { skinId } : {}),
    guest: !account,
    ...(account ? { userId: account.id } : {}),
  })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setIssuer("agarz-web")
    .setAudience("agarz-game")
    .setSubject(playerSessionId)
    .setJti(randomUUID())
    .setIssuedAt()
    .setExpirationTime("30s")
    .sign(new TextEncoder().encode(secret));

  return NextResponse.json(
    { ticket, gameServerUrl, roomId: ticketRoomId, sessionId: playerSessionId },
    {
      headers: { "Cache-Control": "no-store, private" },
    },
  );
}
