import { createHash, randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { SignJWT } from "jose";
import { consumeApiRateLimit, db, getSession } from "@agarz/database";
import {
  appSettings,
  nameOwnerships,
  playerProfiles,
  skins,
  tournamentGames,
  tournaments,
} from "@agarz/database/schema";
import { and, eq, or, sql } from "drizzle-orm";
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
    room: z
      .string()
      .regex(/^(?:(?:ffa|safe-zone)-[1-9]\d{0,2}|tournament-[1-9]\d*)$/),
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
  let webRedis: Awaited<ReturnType<typeof getWebRedisClient>> | null = null;
  try {
    let allowed: boolean;
    if (process.env.REDIS_URL) {
      webRedis = await getWebRedisClient();
      const addressHash = createHash("sha256").update(address).digest("hex");
      const requestCount = await webRedis.eval(
        "local count = redis.call('INCR', KEYS[1]); if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]); end; return count",
        {
          keys: [`agarz:rate-limit:game-ticket:${addressHash}`],
          arguments: ["60000"],
        },
      );
      allowed = Number(requestCount) <= 20;
    } else {
      allowed = await consumeApiRateLimit("ticket:" + address, 20, 60_000);
    }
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

  const {
    name: guestName,
    room,
    mode,
    skinId,
    sessionId,
    tournamentGameId,
  } = parsedBody.data;
  const requestedName = guestName.normalize("NFKC").trim();
  const isManagedTournamentRoom = /^tournament-[1-9]\d*$/.test(room);
  if (isManagedTournamentRoom) {
    const [settingsRow] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "tournament_rooms"))
      .limit(1);
    const roomMap = settingsRow?.value?.rooms;
    const roomSettings =
      roomMap && typeof roomMap === "object" && !Array.isArray(roomMap)
        ? (roomMap as Record<string, unknown>)[room]
        : null;
    const tournamentRoom =
      roomSettings && typeof roomSettings === "object"
        ? (roomSettings as Record<string, unknown>)
        : null;
    const endsAt =
      typeof tournamentRoom?.endsAt === "string"
        ? Date.parse(tournamentRoom.endsAt)
        : Number.NaN;
    if (
      tournamentRoom?.status !== "running" ||
      !Number.isFinite(endsAt) ||
      endsAt <= Date.now()
    ) {
      return NextResponse.json(
        { error: "Bu turnuva odası henüz başlamadı veya süresi doldu." },
        { status: 409 },
      );
    }
    // Entry-lock enforcement happens in game-server, where a reconnecting
    // player can be distinguished from a new entrant. Spectators stay allowed.
  }
  const nameKey = requestedName.toLowerCase();
  const name = requestedName;
  const sessionToken = request.cookies.get("agarz_session")?.value;

  let sessionLookupError: unknown = null;
  let identityLookupError: unknown = null;
  const accountPromise = sessionToken
    ? getSession(sessionToken).catch((error: unknown) => {
        sessionLookupError = error;
        return null;
      })
    : Promise.resolve(null);
  const identityPromise = Promise.all([
    db
      .select({
        ownerUserId: nameOwnerships.ownerUserId,
        reserved: nameOwnerships.reserved,
      })
      .from(nameOwnerships)
      .where(eq(nameOwnerships.nameKey, nameKey))
      .limit(1),
    db
      .select({ userId: playerProfiles.userId })
      .from(playerProfiles)
      .where(sql`lower(${playerProfiles.publicName}) = ${nameKey}`)
      .limit(1),
  ]).catch((error: unknown) => {
    identityLookupError = error;
    return [[], []] as const;
  });
  const [account, [ownershipRows, profileRows]] = await Promise.all([
    accountPromise,
    identityPromise,
  ]);
  if (sessionLookupError) {
    console.error("Game ticket session lookup failed", sessionLookupError);
    return NextResponse.json(
      { error: "Hesap oturumu doğrulanamadı." },
      { status: 503 },
    );
  }
  if (sessionToken && !account) {
    return NextResponse.json(
      { error: "Oturumun geçersiz veya süresi dolmuş. Yeniden giriş yap." },
      { status: 401 },
    );
  }
  if (identityLookupError) {
    console.error("Game name ownership validation failed", identityLookupError);
    return NextResponse.json(
      { error: "Oyuncu adı sahipliği doğrulanamadı." },
      { status: 503 },
    );
  }
  const ownership = ownershipRows[0];
  const defaultGuestName = nameKey === "guest";
  if (
    ownership &&
    !defaultGuestName &&
    (ownership.reserved || ownership.ownerUserId !== (account?.id ?? null))
  ) {
    return NextResponse.json(
      {
        error: "Bu oyuncu adı başka bir oyuncuya ait. Lütfen başka bir ad seç.",
      },
      { status: 409 },
    );
  }
  const profileOwner = profileRows[0];
  if (profileOwner && profileOwner.userId !== account?.id) {
    return NextResponse.json(
      { error: "Bu oyuncu adı başka bir hesap tarafından kullanılıyor." },
      { status: 409 },
    );
  }
  const playerSessionId = sessionId ?? randomUUID();
  let ticketRoomId: string = room;
  let routingRoomId = room;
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
  const configuredHealthUrl = process.env.GAME_SERVER_HEALTH_URL;
  let healthUrl = configuredHealthUrl;
  if (!healthUrl) {
    try {
      const base = new URL(gameServerUrl);
      base.protocol = base.protocol === "wss:" ? "https:" : "http:";
      base.pathname = "/health";
      base.search = "";
      base.hash = "";
      healthUrl = base.toString();
    } catch {
      healthUrl = undefined;
    }
  }
  if (healthUrl) {
    try {
      const healthResponse = await fetch(healthUrl, {
        cache: "no-store",
        signal: AbortSignal.timeout(3500),
      });
      const health = (await healthResponse.json().catch(() => null)) as {
        status?: string;
        ffaEnabled?: boolean;
        availableRooms?: string[];
        roomStats?: Array<{ roomId: string; status: string; players: number }>;
      } | null;
      if (!healthResponse.ok || health?.status !== "ok") {
        return NextResponse.json(
          { error: "FFA sunucusu şu anda çevrimdışı veya sağlıksız." },
          { status: 503 },
        );
      }
      if (!isManagedTournamentRoom) {
        if (health.ffaEnabled === false) {
          return NextResponse.json(
            {
              error: "FFA sunucusu yönetim tarafından geçici olarak kapatıldı.",
            },
            { status: 503 },
          );
        }
        if (!health.availableRooms?.includes(room)) {
          return NextResponse.json(
            { error: "Seçilen FFA odası şu anda kullanılabilir değil." },
            { status: 503 },
          );
        }
        // Observing an available FFA room does not require connected players.
        // The game server creates the room world when the observer connects.
      }
    } catch (error) {
      console.error("Game server health check failed", error);
      return NextResponse.json(
        { error: "FFA sunucusunun durumu doğrulanamadı. Lütfen tekrar dene." },
        { status: 503 },
      );
    }
  }
  if (process.env.REDIS_URL) {
    try {
      const redis = webRedis ?? (await getWebRedisClient());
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
