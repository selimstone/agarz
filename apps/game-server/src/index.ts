import { randomUUID, timingSafeEqual } from "node:crypto";
import { monitorEventLoopDelay } from "node:perf_hooks";
import { createServer } from "node:http";
import { isIP } from "node:net";
import { WebSocket, WebSocketServer } from "ws";
import { createClient } from "redis";
import { jwtVerify } from "jose";
import { db, isAccountAllowedToPlay } from "@agarz/database";
import {
  accountActivityLogs,
  adminLoginIpControls,
  adminAuditLog,
  appSettings,
  chatMutes,
  chatMessages,
  clanMembers,
  clans,
  gameScoreAdjustments,
  matches,
  matchFrames,
  matchRewards,
  nameOwnerships,
  playerProfiles,
  playerRecords,
  skins,
  teamMembers,
  teams,
  tournamentGames,
  tournaments,
  walletBalances,
  walletLedger,
} from "@agarz/database/schema";
import {
  and,
  asc,
  desc,
  eq,
  gt,
  gte,
  inArray,
  isNull,
  like,
  or,
  sql,
} from "drizzle-orm";
import { ClientMessageSchema, PROTOCOL_VERSION } from "@agarz/protocol";
import { getRoomWinnerHistory } from "./room-highlights.js";
import {
  applySafeZoneDamage,
  createSafeZoneSnapshot,
  createPlayer,
  ejectMass,
  GAME_RULES,
  movePlayer,
  moveEjectedFood,
  resolveCellMerging,
  resolveFoodConsumption,
  resolvePlayerConsumption,
  resolveVirusCollisions,
  resolveVirusFeeding,
  randomPositionInSafeZones,
  splitPlayer,
  type Food,
  type Player,
  type Vec2,
  type Virus,
  type World,
} from "@agarz/game-core";

const port = Number(process.env.GAME_SERVER_PORT ?? 4000);
const allowedOrigins = new Set(
  (process.env.ALLOWED_WEB_ORIGINS ?? "http://localhost:3000")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
);
let maxPlayersPerRoom = 100;
let runtimeSettings = {
  maintenanceMode: false,
  chatEnabled: true,
  ffaEnabled: true,
  matchDurationMinutes: 10,
};

type TournamentRoomRuntimeSettings = {
  status: "inactive" | "running" | "closed" | "completed";
  durationMinutes: number;
  entryLockSeconds: number;
  maxPlayers: number;
  startedAt: string | null;
  endsAt: string | null;
};

type RoomRuntimeSettings = {
  enabled: boolean;
  durationMinutes: number;
  maxPlayers: number;
  startingMass: number;
  foodTargetCount: number;
  virusTargetCount: number;
  goldBoostSmallCost: number;
  goldBoostSmallMass: number;
  goldBoostLargeCost: number;
  goldBoostLargeMass: number;
  winnerRewardGold: number;
  safeZoneEnabled: boolean;
  safeZoneCount: number;
  safeZoneStartDelaySeconds: number;
  safeZoneShrinkIntervalSeconds: number;
  safeZoneShrinkFactor: number;
  safeZoneMinimumRadius: number;
  safeZoneDamagePerSecond: number;
};

function defaultRoomRuntimeSettings(roomId: string): RoomRuntimeSettings {
  const isSafeZoneRoom = roomId.startsWith("safe-zone-");
  return {
    enabled: true,
    durationMinutes: roomId === "ffa-1" || roomId === "ffa-2" ? 30 : 10,
    maxPlayers: 100,
    startingMass: 30,
    foodTargetCount: 1_450,
    virusTargetCount: 42,
    goldBoostSmallCost: 10,
    goldBoostSmallMass: 50,
    goldBoostLargeCost: 100,
    goldBoostLargeMass: 250,
    winnerRewardGold: 50_000,
    safeZoneEnabled: isSafeZoneRoom,
    safeZoneCount: 1,
    safeZoneStartDelaySeconds: 60,
    safeZoneShrinkIntervalSeconds: 90,
    safeZoneShrinkFactor: 0.82,
    safeZoneMinimumRadius: 600,
    safeZoneDamagePerSecond: 0,
  };
}
const defaultConfiguredRoomIds = [
  "ffa-1",
  "ffa-2",
  "ffa-3",
  "ffa-4",
  "ffa-5",
  "ffa-6",
  "safe-zone-1",
  "safe-zone-2",
] as const;

// Supabase app_settings.game_system.rooms is authoritative. The built-in list
// is only a safe startup fallback before the first database settings read.
const configuredRooms = new Set<string>(defaultConfiguredRoomIds);
const environmentAssignedRoomIds = new Set(
  (process.env.GAME_SERVER_ROOMS ?? "")
    .split(",")
    .map((roomId) => roomId.trim())
    .filter((roomId) => /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/.test(roomId)),
);

function isRoomAssignedToThisInstance(roomId: string): boolean {
  // Keep optional static allocation for the built-in rooms. Dynamic rooms
  // created in Supabase are lease-assigned automatically and need no .env edit.
  if (
    !defaultConfiguredRoomIds.includes(
      roomId as (typeof defaultConfiguredRoomIds)[number],
    )
  ) {
    return true;
  }
  return (
    environmentAssignedRoomIds.size === 0 ||
    environmentAssignedRoomIds.has(roomId)
  );
}

const roomRuntimeSettings = new Map<string, RoomRuntimeSettings>(
  [...configuredRooms].map((roomId) => [
    roomId,
    defaultRoomRuntimeSettings(roomId),
  ]),
);
const tournamentRoomRuntimeSettings = new Map<
  string,
  TournamentRoomRuntimeSettings
>();

function isPersistentTournamentRoom(roomId: string): boolean {
  return /^tournament-[1-9]\d*$/.test(roomId);
}

function getTournamentRoomAccess(roomId: string, now = Date.now()) {
  const settings = tournamentRoomRuntimeSettings.get(roomId);
  if (!settings) return null;
  const endTime = settings.endsAt ? Date.parse(settings.endsAt) : Number.NaN;
  const remainingSeconds =
    settings.status === "running" && Number.isFinite(endTime)
      ? Math.max(0, Math.ceil((endTime - now) / 1_000))
      : null;
  const active = remainingSeconds !== null && remainingSeconds > 0;
  return {
    status:
      settings.status === "running" && !active ? "completed" : settings.status,
    remainingSeconds,
    entryLockSeconds: settings.entryLockSeconds,
    playerEntryOpen: active && remainingSeconds! > settings.entryLockSeconds,
    observerEntryOpen: active,
  };
}

function getRoomRuntimeSettings(roomId: string): RoomRuntimeSettings {
  return (
    roomRuntimeSettings.get(roomId) ?? {
      ...defaultRoomRuntimeSettings(roomId),
      durationMinutes: runtimeSettings.matchDurationMinutes,
      maxPlayers: maxPlayersPerRoom,
    }
  );
}
const gameServerInstanceId =
  process.env.GAME_SERVER_INSTANCE_ID ?? randomUUID();
const gameServerPublicUrl =
  process.env.GAME_SERVER_PUBLIC_URL ?? `ws://localhost:${port}`;
const roomLeaseMs = 15_000;
const eventLoopDelayHistogram = monitorEventLoopDelay({ resolution: 20 });
eventLoopDelayHistogram.enable();
const tickDurationSamplesMs: number[] = [];
let snapshotMessagesSent = 0;
let snapshotBytesSent = 0;
let reconnectCount = 0;
let gameErrorMessagesSent = 0;
let previousTelemetryCpuUsage = process.cpuUsage();
let previousTelemetryCpuAt = Date.now();

function percentile(values: number[], percentileValue: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil(percentileValue * sorted.length) - 1),
  );
  return Number((sorted[index] ?? 0).toFixed(2));
}

type MatchParticipant = {
  userId: string | null;
  playerName: string;
  score: number;
  skinImageUrl: string | null;
  skinIsPublic: boolean;
};

type RoomHighlight = {
  playerName: string;
  score: number;
  roomId: string;
  recordTitle?: string | null;
};

type RoomState = {
  id: string;
  world: World;
  sockets: Map<string, WebSocket>;
  observers: Map<string, WebSocket>;
  matchId: string | null;
  matchStartedAt: Date;
  settings: RoomRuntimeSettings;
  tournamentStarted: boolean;
  matchCreation: Promise<void> | null;
  rotationInFlight: boolean;
  matchEndingNotified: boolean;
  participants: Map<string, MatchParticipant>;
  roomRecord: RoomHighlight | null;
  lastRecordRefreshAt: number;
  replayFrameNumber: number;
  lastReplayFrameAt: number;
  replayCaptureInFlight: boolean;
};

function getRoomSafeZones(room: RoomState, now = Date.now()) {
  return createSafeZoneSnapshot(
    room.world,
    room.matchStartedAt.getTime(),
    now,
    {
      enabled: room.settings.safeZoneEnabled,
      zoneCount: room.settings.safeZoneCount,
      startDelayMs: room.settings.safeZoneStartDelaySeconds * 1_000,
      shrinkIntervalMs: room.settings.safeZoneShrinkIntervalSeconds * 1_000,
      shrinkFactor: room.settings.safeZoneShrinkFactor,
      minimumRadius: room.settings.safeZoneMinimumRadius,
      damagePerSecond: room.settings.safeZoneDamagePerSecond,
    },
  );
}

const rooms = new Map<string, RoomState>();
let lastFfaWinners: RoomHighlight[] = [];
let lastFfaWinnersLoadedAt = 0;
let lastFfaWinnerLoad: Promise<void> | null = null;
const ownedRooms = new Map<string, string>();
const consumedTickets = new Map<string, number>();
const disconnectedPlayerTimers = new Map<
  string,
  ReturnType<typeof setTimeout>
>();
const PLAYER_RECONNECT_GRACE_MS = 30_000;
const goldBoostCooldown = new Map<string, number>();
const playerSessionStartedAt = new Map<string, number>();

function reconnectKey(roomId: string, playerId: string) {
  return roomId + ":" + playerId;
}

function trackPlayerSessionStart(room: RoomState, player: Player) {
  const key = reconnectKey(room.id, player.id);
  if (playerSessionStartedAt.has(key)) return;
  playerSessionStartedAt.set(key, Date.now());
  if (!player.accountId) return;
  void db
    .insert(accountActivityLogs)
    .values({
      actorUserId: player.accountId,
      subjectUserId: player.accountId,
      action: "game.player_session_started",
      targetType: "game_room",
      targetId: room.id,
      source: "game_server",
      metadata: {
        roomId: room.id,
        matchId: room.matchId,
        playerName: player.name,
      },
    })
    .catch((error: unknown) =>
      process.stderr.write(
        `Player activity start log failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      ),
    );
}

function trackPlayerSessionEnd(room: RoomState, player: Player) {
  const key = reconnectKey(room.id, player.id);
  const startedAt = playerSessionStartedAt.get(key);
  if (!startedAt) return;
  playerSessionStartedAt.delete(key);
  if (!player.accountId) return;
  const durationSeconds = Math.max(
    0,
    Math.floor((Date.now() - startedAt) / 1_000),
  );
  void db
    .insert(accountActivityLogs)
    .values({
      actorUserId: player.accountId,
      subjectUserId: player.accountId,
      action: "game.player_session_ended",
      targetType: "game_room",
      targetId: room.id,
      source: "game_server",
      metadata: {
        roomId: room.id,
        matchId: room.matchId,
        durationSeconds,
      },
    })
    .catch((error: unknown) =>
      process.stderr.write(
        `Player activity end log failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      ),
    );
}

async function signPrivateSkinImage(
  value: string | null | undefined,
): Promise<string | undefined> {
  if (!value) return undefined;
  const prefix = "private-skins/";
  if (!value.startsWith(prefix)) return value;
  const baseUrl = (
    process.env.SUPABASE_URL ??
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
    ""
  ).replace(/\/$/, "");
  const serviceKey =
    process.env.SUPABASE_SECRET_KEY?.trim() ||
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  if (!baseUrl || !serviceKey) return undefined;
  const objectPath = value.slice(prefix.length);
  if (!objectPath || objectPath.includes("..")) return undefined;
  const headers: Record<string, string> = {
    apikey: serviceKey,
    "Content-Type": "application/json",
  };
  if (!serviceKey.startsWith("sb_secret_"))
    headers.Authorization = "Bearer " + serviceKey;
  try {
    const response = await fetch(
      baseUrl +
        "/storage/v1/object/sign/private-skins/" +
        objectPath.split("/").map(encodeURIComponent).join("/"),
      {
        method: "POST",
        headers,
        body: JSON.stringify({ expiresIn: 7_200 }),
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!response.ok) return undefined;
    const result = (await response.json()) as { signedURL?: string };
    if (!result.signedURL) return undefined;
    if (result.signedURL.startsWith("http")) {
      const signedUrl = new URL(result.signedURL);
      if (!signedUrl.pathname.startsWith("/storage/v1/")) {
        signedUrl.pathname = "/storage/v1" + signedUrl.pathname;
      }
      return signedUrl.toString();
    }
    const signedPath = result.signedURL.startsWith("/storage/v1/")
      ? result.signedURL
      : "/storage/v1" +
        (result.signedURL.startsWith("/") ? "" : "/") +
        result.signedURL;
    return baseUrl + signedPath;
  } catch {
    return undefined;
  }
}
const redisClient = process.env.REDIS_URL
  ? createClient({ url: process.env.REDIS_URL })
  : null;
let redisSubscriber: ReturnType<typeof createClient> | null = null;
let redisReady = false;
let roomLeaseTimer: ReturnType<typeof setInterval> | null = null;
let losingOwnership = false;

function broadcastChat(
  roomId: string,
  event: {
    type: "chat";
    id: string;
    channel: "everyone" | "team" | "clan";
    sender: string;
    membershipNumber: number | null;
    clanTag: string | null;
    teamId: string | null;
    message: string;
    sentAt: number;
  },
): void {
  const room = rooms.get(roomId);
  if (!room) return;
  for (const [recipientId, recipientSocket] of room.sockets) {
    const recipient = room.world.players.get(recipientId);
    if (!recipient) continue;
    if (
      event.channel === "team" &&
      (!event.teamId || recipient.teamId !== event.teamId)
    )
      continue;
    if (
      event.channel === "clan" &&
      (!event.clanTag || recipient.clanTag !== event.clanTag)
    )
      continue;
    send(recipientSocket, event);
  }
}

function roomLeaseKey(roomId: string): string {
  return `agarz:room-owner:${roomId}`;
}

function canServeRoom(roomId: string): boolean {
  if (redisClient) return redisReady && ownedRooms.has(roomId);
  return (
    (configuredRooms.has(roomId) && isRoomAssignedToThisInstance(roomId)) ||
    (/^tournament-[1-9]\d*$/.test(roomId) && configuredRooms.size > 0)
  );
}

async function abandonRoom(room: RoomState, reason: string): Promise<void> {
  const matchId = room.matchId;
  if (matchId) {
    try {
      await db
        .update(matches)
        .set({
          endedAt: new Date(),
          result: {
            status: "abandoned",
            reason: reason.slice(0, 120),
            playerCount: room.world.players.size,
          },
        })
        .where(eq(matches.id, matchId));
    } catch (error) {
      process.stderr.write(
        `Could not mark match ${matchId} abandoned: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      );
    }
  }
  for (const socket of room.sockets.values()) socket.close(1013, reason);
  for (const socket of room.observers.values()) socket.close(1013, reason);
  room.sockets.clear();
  room.observers.clear();
  rooms.delete(room.id);
}

async function dropOwnedRooms(reason: string): Promise<void> {
  if (losingOwnership) return;
  losingOwnership = true;
  const localRooms = [...rooms.values()];
  await Promise.all(localRooms.map((room) => abandonRoom(room, reason)));
  rooms.clear();
  ownedRooms.clear();
  losingOwnership = false;
}

async function claimRoomLeases(): Promise<void> {
  if (!redisClient || !redisReady) return;
  const leaseValue = JSON.stringify({
    instanceId: gameServerInstanceId,
    publicUrl: gameServerPublicUrl,
  });
  for (const roomId of configuredRooms) {
    if (!isRoomAssignedToThisInstance(roomId)) continue;
    const key = roomLeaseKey(roomId);
    const claimed = await redisClient.set(key, leaseValue, {
      EX: Math.ceil(roomLeaseMs / 1_000),
      NX: true,
    });
    if (claimed === "OK") {
      ownedRooms.set(roomId, leaseValue);
      process.stdout.write(
        `Room ${roomId} lease acquired by ${gameServerInstanceId}\\n`,
      );
      continue;
    }
    const current = await redisClient.get(key);
    if (current === leaseValue) {
      const renewed = await redisClient.eval(
        "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('EXPIRE', KEYS[1], ARGV[2]) else return 0 end",
        {
          keys: [key],
          arguments: [leaseValue, String(Math.ceil(roomLeaseMs / 1_000))],
        },
      );
      if (Number(renewed) === 1) ownedRooms.set(roomId, leaseValue);
    } else {
      process.stdout.write(
        `Room ${roomId} is owned by another game-server instance; skipping.\\n`,
      );
    }
  }
}

async function renewRoomLeases(): Promise<void> {
  if (!redisClient || !redisReady) return;
  for (const [roomId, leaseValue] of [...ownedRooms.entries()]) {
    try {
      const renewed = await redisClient.eval(
        "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('EXPIRE', KEYS[1], ARGV[2]) else return 0 end",
        {
          keys: [roomLeaseKey(roomId)],
          arguments: [leaseValue, String(Math.ceil(roomLeaseMs / 1_000))],
        },
      );
      if (Number(renewed) !== 1) {
        ownedRooms.delete(roomId);
        const room = rooms.get(roomId);
        if (room) {
          await abandonRoom(
            room,
            "Room ownership was transferred to another game server",
          );
        }
      }
    } catch (error) {
      redisReady = false;
      process.stderr.write(
        `Room lease renewal failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      );
      await dropOwnedRooms("Room ownership could not be confirmed");
      return;
    }
  }
  // Automatically take over rooms whose previous owner stopped renewing its lease.
  await claimRoomLeases();
}

async function releaseSpecificRoomLease(roomId: string): Promise<void> {
  const leaseValue = ownedRooms.get(roomId);
  ownedRooms.delete(roomId);
  if (!leaseValue || !redisClient?.isOpen) return;
  try {
    await redisClient.eval(
      "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
      { keys: [roomLeaseKey(roomId)], arguments: [leaseValue] },
    );
  } catch (error) {
    process.stderr.write(
      `Room lease release failed for ${roomId}: ${error instanceof Error ? error.message : "unknown error"}\\n`,
    );
  }
}

async function releaseRoomLeases(): Promise<void> {
  if (!redisClient?.isOpen) return;
  for (const [roomId, leaseValue] of ownedRooms) {
    try {
      await redisClient.eval(
        "if redis.call('GET', KEYS[1]) == ARGV[1] then return redis.call('DEL', KEYS[1]) else return 0 end",
        { keys: [roomLeaseKey(roomId)], arguments: [leaseValue] },
      );
    } catch (error) {
      process.stderr.write(
        `Room lease release failed for ${roomId}: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      );
    }
  }
  ownedRooms.clear();
}

async function connectRedis(): Promise<void> {
  if (!redisClient) return;
  redisClient.on("error", (error) => {
    redisReady = false;
    void dropOwnedRooms("Redis connection lost; room ownership is uncertain");
    process.stderr.write(
      `Redis connection error: ${error instanceof Error ? error.message : "unknown error"}\\n`,
    );
  });
  redisClient.on("reconnecting", () => {
    redisReady = false;
    void dropOwnedRooms("Redis is reconnecting; room ownership is uncertain");
  });
  redisClient.on("ready", () => {
    if (redisSubscriber?.isReady) {
      redisReady = true;
      void claimRoomLeases();
    }
  });
  try {
    await redisClient.connect();
    const subscriber = redisClient.duplicate();
    subscriber.on("error", (error) => {
      redisReady = false;
      void dropOwnedRooms("Redis subscriber lost; room ownership is uncertain");
      process.stderr.write(
        `Redis subscriber error: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      );
    });
    subscriber.on("reconnecting", () => {
      redisReady = false;
      void dropOwnedRooms("Redis subscriber is reconnecting");
    });
    subscriber.on("ready", () => {
      if (redisClient?.isReady) {
        redisReady = true;
        void claimRoomLeases();
      }
    });
    await subscriber.connect();
    await subscriber.pSubscribe("agarz:room:*:chat", (message, channel) => {
      try {
        const event = JSON.parse(message) as {
          type: "chat";
          id: string;
          channel: "everyone" | "team" | "clan";
          sender: string;
          membershipNumber: number | null;
          clanTag: string | null;
          teamId: string | null;
          message: string;
          sentAt: number;
        };
        const roomId = channel.split(":")[2];
        if (roomId && event.type === "chat") broadcastChat(roomId, event);
      } catch {
        process.stderr.write("Ignored malformed Redis chat event\\n");
      }
    });
    redisSubscriber = subscriber;
    redisReady = true;
    await claimRoomLeases();
    roomLeaseTimer = setInterval(
      () => {
        void renewRoomLeases();
      },
      Math.ceil(roomLeaseMs / 3),
    );
    process.stdout.write(
      `Redis connected; owned rooms: ${[...ownedRooms.keys()].join(", ") || "none"}\\n`,
    );
  } catch (error) {
    redisReady = false;
    ownedRooms.clear();
    process.stderr.write(
      `Redis unavailable; room ownership cannot be guaranteed, all game-room joins are disabled: ${error instanceof Error ? error.message : "unknown error"}\\n`,
    );
  }
}

void connectRedis();

async function refreshRuntimeSettings(): Promise<void> {
  try {
    const [gameRow, systemRow, tournamentRoomsRow] = await Promise.all([
      db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, "game"))
        .limit(1)
        .then((rows) => rows[0]),
      db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, "game_system"))
        .limit(1)
        .then((rows) => rows[0]),
      db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, "tournament_rooms"))
        .limit(1)
        .then((rows) => rows[0]),
    ]);
    const value = gameRow?.value ?? {};
    runtimeSettings = {
      maintenanceMode:
        typeof value.maintenanceMode === "boolean"
          ? value.maintenanceMode
          : false,
      chatEnabled:
        typeof value.chatEnabled === "boolean" ? value.chatEnabled : true,
      ffaEnabled:
        typeof value.ffaEnabled === "boolean" ? value.ffaEnabled : true,
      matchDurationMinutes:
        typeof value.matchDurationMinutes === "number"
          ? Math.max(5, Math.min(120, Math.floor(value.matchDurationMinutes)))
          : 10,
    };
    maxPlayersPerRoom =
      typeof value.maxPlayersPerRoom === "number"
        ? Math.max(2, Math.min(100, Math.floor(value.maxPlayersPerRoom)))
        : 100;

    const rawRooms = systemRow?.value.rooms;
    const configured = (
      rawRooms && typeof rawRooms === "object" ? rawRooms : {}
    ) as Record<string, unknown>;
    const databaseRoomIds = Object.keys(configured)
      .filter((roomId) => /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/.test(roomId))
      .slice(0, 100);
    const hasStoredRoomMap = Boolean(
      rawRooms && typeof rawRooms === "object" && !Array.isArray(rawRooms),
    );
    const activeFfaRoomIds = hasStoredRoomMap
      ? databaseRoomIds
      : [...defaultConfiguredRoomIds];
    const rawTournamentRoomMap = tournamentRoomsRow?.value?.rooms;
    const tournamentRoomRecords =
      rawTournamentRoomMap &&
      typeof rawTournamentRoomMap === "object" &&
      !Array.isArray(rawTournamentRoomMap)
        ? (rawTournamentRoomMap as Record<string, unknown>)
        : {};
    const tournamentRoomEntries = Object.entries(tournamentRoomRecords).filter(
      ([roomId, value]) =>
        isPersistentTournamentRoom(roomId) &&
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value),
    );
    const activeTournamentRoomIds = tournamentRoomEntries.map(
      ([roomId]) => roomId,
    );
    const activeRoomIds = [
      ...new Set([...activeFfaRoomIds, ...activeTournamentRoomIds]),
    ];
    const databaseRoomSet = new Set(activeRoomIds);
    for (const roomId of activeRoomIds) {
      configuredRooms.add(roomId);
      if (!roomRuntimeSettings.has(roomId))
        roomRuntimeSettings.set(roomId, defaultRoomRuntimeSettings(roomId));
    }
    for (const roomId of [...configuredRooms]) {
      if (databaseRoomSet.has(roomId)) {
        continue;
      }
      const room = rooms.get(roomId);
      if (room && (room.world.players.size > 0 || room.observers.size > 0)) {
        room.settings.enabled = false;
        continue;
      }
      if (room) await abandonRoom(room, "Oda yönetici tarafından kaldırıldı.");
      await releaseSpecificRoomLease(roomId);
      rooms.delete(roomId);
      configuredRooms.delete(roomId);
      roomRuntimeSettings.delete(roomId);
    }

    for (const roomId of configuredRooms) {
      const raw = configured[roomId];
      const record =
        raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
      const defaults = defaultRoomRuntimeSettings(roomId);
      const next: RoomRuntimeSettings = {
        enabled:
          typeof record.enabled === "boolean"
            ? record.enabled
            : defaults.enabled,
        durationMinutes:
          typeof record.durationMinutes === "number"
            ? Math.max(1, Math.min(180, Math.floor(record.durationMinutes)))
            : defaults.durationMinutes,
        maxPlayers:
          typeof record.maxPlayers === "number"
            ? Math.max(2, Math.min(200, Math.floor(record.maxPlayers)))
            : maxPlayersPerRoom,
        startingMass:
          typeof record.startingMass === "number"
            ? Math.max(10, Math.min(10_000, Math.floor(record.startingMass)))
            : defaults.startingMass,
        foodTargetCount:
          typeof record.foodTargetCount === "number"
            ? Math.max(
                100,
                Math.min(10_000, Math.floor(record.foodTargetCount)),
              )
            : defaults.foodTargetCount,
        virusTargetCount:
          typeof record.virusTargetCount === "number"
            ? Math.max(0, Math.min(500, Math.floor(record.virusTargetCount)))
            : defaults.virusTargetCount,
        goldBoostSmallCost:
          typeof record.goldBoostSmallCost === "number"
            ? Math.max(
                1,
                Math.min(100_000, Math.floor(record.goldBoostSmallCost)),
              )
            : defaults.goldBoostSmallCost,
        goldBoostSmallMass:
          typeof record.goldBoostSmallMass === "number"
            ? Math.max(
                1,
                Math.min(100_000, Math.floor(record.goldBoostSmallMass)),
              )
            : defaults.goldBoostSmallMass,
        goldBoostLargeCost:
          typeof record.goldBoostLargeCost === "number"
            ? Math.max(
                1,
                Math.min(1_000_000, Math.floor(record.goldBoostLargeCost)),
              )
            : defaults.goldBoostLargeCost,
        goldBoostLargeMass:
          typeof record.goldBoostLargeMass === "number"
            ? Math.max(
                1,
                Math.min(1_000_000, Math.floor(record.goldBoostLargeMass)),
              )
            : defaults.goldBoostLargeMass,
        winnerRewardGold:
          typeof record.winnerRewardGold === "number"
            ? Math.max(
                0,
                Math.min(1_000_000, Math.floor(record.winnerRewardGold)),
              )
            : defaults.winnerRewardGold,
        safeZoneEnabled:
          typeof record.safeZoneEnabled === "boolean"
            ? record.safeZoneEnabled
            : defaults.safeZoneEnabled,
        safeZoneCount:
          typeof record.safeZoneCount === "number"
            ? Math.max(1, Math.min(4, Math.floor(record.safeZoneCount)))
            : defaults.safeZoneCount,
        safeZoneStartDelaySeconds:
          typeof record.safeZoneStartDelaySeconds === "number"
            ? Math.max(
                0,
                Math.min(3_600, Math.floor(record.safeZoneStartDelaySeconds)),
              )
            : defaults.safeZoneStartDelaySeconds,
        safeZoneShrinkIntervalSeconds:
          typeof record.safeZoneShrinkIntervalSeconds === "number"
            ? Math.max(
                10,
                Math.min(
                  3_600,
                  Math.floor(record.safeZoneShrinkIntervalSeconds),
                ),
              )
            : defaults.safeZoneShrinkIntervalSeconds,
        safeZoneShrinkFactor:
          typeof record.safeZoneShrinkFactor === "number"
            ? Math.max(0.5, Math.min(0.99, record.safeZoneShrinkFactor))
            : defaults.safeZoneShrinkFactor,
        safeZoneMinimumRadius:
          typeof record.safeZoneMinimumRadius === "number"
            ? Math.max(
                100,
                Math.min(5_000, Math.floor(record.safeZoneMinimumRadius)),
              )
            : defaults.safeZoneMinimumRadius,
        safeZoneDamagePerSecond:
          typeof record.safeZoneDamagePerSecond === "number"
            ? Math.max(0, Math.min(1_000, record.safeZoneDamagePerSecond))
            : defaults.safeZoneDamagePerSecond,
      };
      roomRuntimeSettings.set(roomId, next);

      const room = rooms.get(roomId);
      if (room) {
        room.settings = { ...next };
        while (room.world.food.size > next.foodTargetCount) {
          const foodId = room.world.food.keys().next().value;
          if (foodId === undefined) break;
          room.world.food.delete(foodId);
        }
        if (room.world.viruses) {
          while (room.world.viruses.size > next.virusTargetCount) {
            const virusId = room.world.viruses.keys().next().value;
            if (virusId === undefined) break;
            room.world.viruses.delete(virusId);
          }
        }
        while (room.world.food.size < next.foodTargetCount) {
          addFood(room, {
            position: randomPosition(room.world),
            mass: GAME_RULES.foodMass,
            color: "#70c1b3",
          });
        }
        while (room.world.food.size > next.foodTargetCount) {
          const first = room.world.food.keys().next().value as
            string | undefined;
          if (!first) break;
          room.world.food.delete(first);
        }
        const viruses = room.world.viruses;
        if (viruses) {
          while (viruses.size < next.virusTargetCount) {
            addVirus(room, {
              position: randomPosition(room.world),
              mass: GAME_RULES.virusMass,
            });
          }
          while (viruses.size > next.virusTargetCount) {
            const first = viruses.keys().next().value as string | undefined;
            if (!first) break;
            viruses.delete(first);
          }
        }
      }
    }
    const nextTournamentSettings = new Map<
      string,
      TournamentRoomRuntimeSettings
    >();
    for (const [roomId, raw] of tournamentRoomEntries) {
      const record = raw as Record<string, unknown>;
      const status =
        record.status === "running" ||
        record.status === "closed" ||
        record.status === "completed"
          ? record.status
          : "inactive";
      const settings: TournamentRoomRuntimeSettings = {
        status,
        durationMinutes:
          typeof record.durationMinutes === "number"
            ? Math.max(1, Math.min(180, Math.floor(record.durationMinutes)))
            : 30,
        entryLockSeconds:
          typeof record.entryLockSeconds === "number"
            ? Math.max(0, Math.min(3_600, Math.floor(record.entryLockSeconds)))
            : 90,
        maxPlayers:
          typeof record.maxPlayers === "number"
            ? Math.max(2, Math.min(200, Math.floor(record.maxPlayers)))
            : 100,
        startedAt:
          typeof record.startedAt === "string" ? record.startedAt : null,
        endsAt: typeof record.endsAt === "string" ? record.endsAt : null,
      };
      nextTournamentSettings.set(roomId, settings);
      const defaults = defaultRoomRuntimeSettings(roomId);
      roomRuntimeSettings.set(roomId, {
        ...defaults,
        enabled: status === "running" && Boolean(settings.endsAt),
        durationMinutes: settings.durationMinutes,
        maxPlayers: settings.maxPlayers,
      });
      const room = rooms.get(roomId);
      if (room) {
        const previous = tournamentRoomRuntimeSettings.get(roomId);
        const startChanged =
          settings.status === "running" &&
          Boolean(settings.startedAt) &&
          (previous?.status !== "running" ||
            previous.startedAt !== settings.startedAt);
        if (startChanged) {
          if (!room.matchId) await ensureMatchRecord(room);
          const startedAt = new Date(settings.startedAt!);
          room.matchStartedAt = startedAt;
          room.matchEndingNotified = false;
          if (room.matchId) {
            await db
              .update(matches)
              .set({ startedAt })
              .where(eq(matches.id, room.matchId));
          }
        }
        room.settings = {
          ...room.settings,
          ...roomRuntimeSettings.get(roomId)!,
        };
      }
    }
    for (const roomId of [...tournamentRoomRuntimeSettings.keys()]) {
      if (!nextTournamentSettings.has(roomId))
        tournamentRoomRuntimeSettings.delete(roomId);
    }
    for (const [roomId, settings] of nextTournamentSettings)
      tournamentRoomRuntimeSettings.set(roomId, settings);

    await claimRoomLeases();
  } catch (error) {
    process.stderr.write(
      `Runtime settings refresh failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
    );
  }
}

function randomPosition(world: World): Vec2 {
  return { x: Math.random() * world.width, y: Math.random() * world.height };
}

function randomPlayerSpawn(room: RoomState, world: World): Vec2 {
  if (!room.settings.safeZoneEnabled) return randomPosition(world);
  const startDelayMs = room.settings.safeZoneStartDelaySeconds * 1_000;
  const zones = getRoomSafeZones(
    room,
    room.matchStartedAt.getTime() + startDelayMs,
  );
  return randomPositionInSafeZones(world, zones);
}

function addFood(room: RoomState, food: Omit<Food, "id">): void {
  const id = randomUUID();
  room.world.food.set(id, { ...food, id });
}

function addVirus(room: RoomState, virus: Omit<Virus, "id">): void {
  const id = randomUUID();
  room.world.viruses?.set(id, { ...virus, id });
}

function createRoom(id: string): RoomState {
  const world: World = {
    width: GAME_RULES.worldWidth,
    height: GAME_RULES.worldHeight,
    players: new Map(),
    food: new Map(),
    viruses: new Map(),
    tick: 0,
  };
  const room: RoomState = {
    id,
    world,
    sockets: new Map(),
    observers: new Map(),
    matchId: null,
    matchStartedAt: new Date(Date.now() + 5_000),
    settings: { ...getRoomRuntimeSettings(id) },
    tournamentStarted: false,
    matchCreation: null,
    rotationInFlight: false,
    matchEndingNotified: false,
    participants: new Map(),
    roomRecord: null,
    lastRecordRefreshAt: 0,
    replayFrameNumber: 0,
    lastReplayFrameAt: 0,
    replayCaptureInFlight: false,
  };

  for (let i = 0; i < room.settings.foodTargetCount; i += 1) {
    addFood(room, {
      position: randomPosition(world),
      mass: GAME_RULES.foodMass,
      color: ["#f7b267", "#70c1b3", "#b2dbbf", "#f79d84"][i % 4]!,
    });
  }
  for (let i = 0; i < room.settings.virusTargetCount; i += 1) {
    addVirus(room, {
      position: randomPosition(world),
      mass: GAME_RULES.virusMass,
    });
  }
  return room;
}

function rememberMatchParticipant(room: RoomState, player: Player): void {
  const score = Math.max(
    0,
    Math.floor(player.cells.reduce((total, cell) => total + cell.mass, 0)),
  );
  const previous = room.participants.get(player.id);
  const isNewHighScore = !previous || score > previous.score;
  room.participants.set(player.id, {
    userId: player.accountId ?? previous?.userId ?? null,
    playerName: isNewHighScore ? player.name.slice(0, 24) : previous.playerName,
    score: Math.max(previous?.score ?? 0, score),
    skinImageUrl: isNewHighScore
      ? (player.skinSourceUrl ?? null)
      : previous.skinImageUrl,
    skinIsPublic: isNewHighScore
      ? (player.skinIsPublic ?? false)
      : previous.skinIsPublic,
  });
}

async function captureReplayFrame(room: RoomState): Promise<void> {
  const now = Date.now();
  if (
    !room.matchId ||
    room.rotationInFlight ||
    room.replayCaptureInFlight ||
    now - room.lastReplayFrameAt < 5_000
  )
    return;
  room.replayCaptureInFlight = true;
  room.lastReplayFrameAt = now;
  const matchId = room.matchId;
  const frameNumber = room.replayFrameNumber + 1;
  try {
    const players = [...room.world.players.values()]
      .map((player) => ({
        id: player.id,
        name: player.name,
        clanTag: player.clanTag ?? null,
        mass: Math.floor(
          player.cells.reduce((total, cell) => total + cell.mass, 0),
        ),
        cells: player.cells.slice(0, 8).map((cell) => ({
          id: cell.id,
          x: Math.round(cell.position.x),
          y: Math.round(cell.position.y),
          mass: Math.floor(cell.mass),
        })),
      }))
      .sort((a, b) => b.mass - a.mass)
      .slice(0, 30);
    const state = {
      roomId: room.id,
      tick: room.world.tick,
      world: { width: room.world.width, height: room.world.height },
      safeZones: getRoomSafeZones(room, now),
      players,
      food: [...room.world.food.values()].slice(0, 100).map((food) => ({
        x: Math.round(food.position.x),
        y: Math.round(food.position.y),
        mass: food.mass,
        color: food.color,
      })),
      viruses: [...(room.world.viruses?.values() ?? [])]
        .slice(0, 40)
        .map((virus) => ({
          x: Math.round(virus.position.x),
          y: Math.round(virus.position.y),
          mass: Math.floor(virus.mass),
        })),
    };
    await db.insert(matchFrames).values({ matchId, frameNumber, state });
    if (room.matchId === matchId) room.replayFrameNumber = frameNumber;
  } catch (error) {
    process.stderr.write(
      `Replay frame write failed for ${room.id}: ${error instanceof Error ? error.message : "unknown error"}\\n`,
    );
  } finally {
    room.replayCaptureInFlight = false;
  }
}

async function ensureMatchRecord(room: RoomState): Promise<void> {
  if (room.matchId || room.matchCreation) {
    await room.matchCreation;
    return;
  }
  room.matchCreation = (async () => {
    try {
      const [existing] = await db
        .select({
          id: matches.id,
          startedAt: matches.startedAt,
        })
        .from(matches)
        .where(and(eq(matches.roomId, room.id), isNull(matches.endedAt)))
        .orderBy(desc(matches.startedAt))
        .limit(1);

      if (existing) {
        room.matchId = existing.id;
        room.matchStartedAt = existing.startedAt;
        const [frameCursor] = await db
          .select({
            lastFrameNumber: sql<number>`coalesce(max(${matchFrames.frameNumber}), 0)::int`,
          })
          .from(matchFrames)
          .where(eq(matchFrames.matchId, existing.id));
        room.replayFrameNumber = Number(frameCursor?.lastFrameNumber ?? 0);
        return;
      }

      const [created] = await db
        .insert(matches)
        .values({
          roomId: room.id,
          startedAt: room.matchStartedAt,
          result: { status: "in-progress" },
        })
        .returning({ id: matches.id });
      if (created) {
        room.matchId = created.id;
        if (room.id.startsWith("tournament-")) {
          await db
            .update(tournamentGames)
            .set({ matchId: created.id })
            .where(eq(tournamentGames.roomId, room.id));
        }
      }
    } catch (error) {
      process.stderr.write(
        `Match creation failed for ${room.id}: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      );
    } finally {
      room.matchCreation = null;
    }
  })();
  await room.matchCreation;
}

async function persistMatchAndRotate(
  room: RoomState,
  rotate = true,
): Promise<void> {
  if (room.rotationInFlight) return;
  room.rotationInFlight = true;
  try {
    if (
      rotate &&
      room.id.startsWith("tournament-") &&
      !room.tournamentStarted
    ) {
      // The tournament clock starts only after both registered players connect.
      room.matchStartedAt = new Date();
      if (room.matchId) {
        await db
          .update(matches)
          .set({ startedAt: room.matchStartedAt })
          .where(eq(matches.id, room.matchId));
      }
      return;
    }
    await ensureMatchRecord(room);
    const matchId = room.matchId;
    if (!matchId) return;

    for (const current of room.world.players.values())
      rememberMatchParticipant(room, current);
    const ranked = [...room.participants.values()]
      .map((participant) => ({
        userId: participant.userId,
        playerName: participant.playerName,
        roomId: room.id,
        score: participant.score,
        skinImageUrl: participant.skinImageUrl,
        skinIsPublic: participant.skinIsPublic,
      }))
      .sort(
        (a, b) =>
          b.score - a.score ||
          a.playerName.localeCompare(b.playerName, "tr", {
            sensitivity: "base",
          }),
      );
    const now = new Date();
    const winner = ranked[0] ?? null;
    const [rewardSchema] = await db
      .select({
        available: sql<boolean>`to_regclass('public.match_rewards') IS NOT NULL`,
      })
      .from(matches)
      .where(eq(matches.id, matchId))
      .limit(1);
    const matchRewardsAvailable = rewardSchema?.available === true;
    if (!matchRewardsAvailable) {
      process.stderr.write(
        "FFA match_rewards table is missing; this round will finish without a Gold payout. Apply migration 0030_admin_ffa_schema_repair.sql.\\n",
      );
    }
    const outcome = await db.transaction(async (tx) => {
      let paidReward: {
        userId: string;
        balance: number;
        amount: number;
      } | null = null;
      if (ranked.length) {
        await tx.insert(playerRecords).values(
          ranked.map((entry, index) => ({
            matchId,
            userId: entry.userId,
            playerName: entry.playerName,
            roomId: entry.roomId,
            score: entry.score,
            rank: index + 1,
            // The record name is the in-game name used when this score was achieved.
            recordTitle: entry.playerName,
            skinImageUrl: entry.skinImageUrl,
            skinIsPublic: entry.skinIsPublic,
          })),
        );
      }
      let rewardPaid = false;
      const rewardAmount = room.settings.winnerRewardGold;
      if (
        matchRewardsAvailable &&
        winner?.userId &&
        /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/.test(room.id) &&
        rewardAmount > 0
      ) {
        const [reward] = await tx
          .insert(matchRewards)
          .values({
            matchId,
            winnerUserId: winner.userId,
            amountGold: rewardAmount,
          })
          .onConflictDoNothing()
          .returning({ id: matchRewards.id });
        if (reward) {
          await tx
            .insert(walletBalances)
            .values({ userId: winner.userId })
            .onConflictDoNothing();
          const [wallet] = await tx
            .update(walletBalances)
            .set({
              bonusGold: sql`${walletBalances.bonusGold} + ${rewardAmount}`,
              updatedAt: now,
            })
            .where(eq(walletBalances.userId, winner.userId))
            .returning({ bonusGold: walletBalances.bonusGold });
          if (!wallet) throw new Error("FFA_WINNER_WALLET_UPDATE_FAILED");
          await tx.insert(walletLedger).values({
            userId: winner.userId,
            currency: "bonus_gold",
            entryType: "credit",
            amount: rewardAmount,
            balanceAfter: wallet.bonusGold,
            reason: "FFA maç birincisi Bonus Gold ödülü",
            referenceId: matchId,
            metadata: {
              source: "ffa_winner_reward",
              roomId: room.id,
              matchId,
            },
          });
          rewardPaid = true;
          paidReward = {
            userId: winner.userId,
            balance: wallet.bonusGold,
            amount: rewardAmount,
          };
        }
      }

      await tx
        .update(matches)
        .set({
          endedAt: now,
          winnerUserId: winner?.userId ?? null,
          result: {
            status: "completed",
            playerCount: ranked.length,
            topScore: ranked[0]?.score ?? 0,
            topPlayer: ranked[0]?.playerName ?? null,
            winnerRewardGold: rewardPaid ? rewardAmount : 0,
          },
        })
        .where(eq(matches.id, matchId));

      if (rotate) {
        const [tournamentGame] = await tx
          .select({
            id: tournamentGames.id,
            tournamentId: tournamentGames.tournamentId,
            roundNumber: tournamentGames.roundNumber,
            playerOneUserId: tournamentGames.playerOneUserId,
            playerTwoUserId: tournamentGames.playerTwoUserId,
            status: tournamentGames.status,
          })
          .from(tournamentGames)
          .innerJoin(
            tournaments,
            eq(tournaments.id, tournamentGames.tournamentId),
          )
          .where(
            and(
              eq(tournamentGames.roomId, room.id),
              eq(tournamentGames.status, "pending"),
              eq(tournaments.status, "running"),
            ),
          )
          .for("update")
          .limit(1);

        if (tournamentGame) {
          const winnerUserId = winner?.userId ?? null;
          if (
            !winnerUserId ||
            ![
              tournamentGame.playerOneUserId,
              tournamentGame.playerTwoUserId,
            ].includes(winnerUserId)
          ) {
            throw new Error("TOURNAMENT_MATCH_HAS_NO_VALID_WINNER");
          }
          await tx
            .update(tournamentGames)
            .set({
              winnerUserId,
              matchId,
              status: "completed",
              playedAt: now,
            })
            .where(eq(tournamentGames.id, tournamentGame.id));

          const roundGames = await tx
            .select({
              id: tournamentGames.id,
              matchNumber: tournamentGames.matchNumber,
              status: tournamentGames.status,
              winnerUserId: tournamentGames.winnerUserId,
            })
            .from(tournamentGames)
            .where(
              and(
                eq(tournamentGames.tournamentId, tournamentGame.tournamentId),
                eq(tournamentGames.roundNumber, tournamentGame.roundNumber),
              ),
            )
            .orderBy(tournamentGames.matchNumber)
            .for("update");
          const completeRound = roundGames.every(
            (game) => game.status === "completed",
          );
          if (completeRound) {
            const winners = roundGames
              .map((game) => game.winnerUserId)
              .filter((value): value is string => Boolean(value));
            if (winners.length === 1) {
              await tx
                .update(tournaments)
                .set({
                  status: "completed",
                  endedAt: now,
                  updatedAt: now,
                })
                .where(eq(tournaments.id, tournamentGame.tournamentId));
            } else if (winners.length >= 2 && winners.length % 2 === 0) {
              const nextRound = tournamentGame.roundNumber + 1;
              const nextGames = [];
              for (let index = 0; index < winners.length; index += 2) {
                const nextGameId = randomUUID();
                nextGames.push({
                  id: nextGameId,
                  tournamentId: tournamentGame.tournamentId,
                  roundNumber: nextRound,
                  matchNumber: index / 2 + 1,
                  playerOneUserId: winners[index]!,
                  playerTwoUserId: winners[index + 1]!,
                  roomId: `tournament-${nextGameId}`,
                });
              }
              await tx.insert(tournamentGames).values(nextGames);
            } else {
              throw new Error("TOURNAMENT_BRACKET_INVALID");
            }
          }
          return { nextMatch: null, tournamentRoom: true, paidReward };
        }
      }

      if (!rotate)
        return { nextMatch: null, tournamentRoom: false, paidReward };
      const [created] = await tx
        .insert(matches)
        .values({
          roomId: room.id,
          startedAt: now,
          result: { status: "in-progress" },
        })
        .returning({ id: matches.id });
      return { nextMatch: created ?? null, tournamentRoom: false, paidReward };
    });

    for (const socket of [
      ...room.sockets.values(),
      ...room.observers.values(),
    ]) {
      send(socket, {
        type: "match:ended",
        winner: winner?.playerName ?? null,
        score: winner?.score ?? 0,
        rankings: ranked.slice(0, 5).map((entry) => ({
          playerName: entry.playerName,
          score: entry.score,
        })),
        rewardGold: outcome.paidReward?.amount ?? 0,
        rewardUnavailable:
          !matchRewardsAvailable &&
          Boolean(winner?.userId && room.settings.winnerRewardGold > 0),
      });
    }
    const paidReward = outcome.paidReward;
    if (paidReward) {
      const winningPlayer = [...room.world.players.values()].find(
        (player) => player.accountId === paidReward.userId,
      );
      const winnerSocket = winningPlayer
        ? room.sockets.get(winningPlayer.id)
        : undefined;
      if (winnerSocket) {
        send(winnerSocket, {
          type: "bonus-gold:balance",
          balance: paidReward.balance,
          massGain: 0,
          rewardAmount: paidReward.amount,
        });
      }
    }

    if (winner) {
      const highlight = {
        playerName: winner.playerName,
        score: winner.score,
        roomId: room.id,
      };
      lastFfaWinners = [
        highlight,
        ...lastFfaWinners.filter(
          (entry) =>
            entry.playerName !== highlight.playerName ||
            entry.roomId !== highlight.roomId,
        ),
      ].slice(0, 20);
      if (!room.roomRecord || winner.score > room.roomRecord.score) {
        room.roomRecord = highlight;
      }
    }

    if (outcome.nextMatch) {
      room.matchId = outcome.nextMatch.id;
      room.matchStartedAt = new Date(now.getTime() + 5_000);
      room.matchEndingNotified = false;
      room.participants.clear();
      room.replayFrameNumber = 0;
      room.lastReplayFrameAt = 0;

      // Reset the round while preserving each Player object held by its socket callback.
      const previousPlayers = [...room.world.players.values()];
      const nextWorld: World = {
        width: GAME_RULES.worldWidth,
        height: GAME_RULES.worldHeight,
        players: new Map(),
        food: new Map(),
        viruses: new Map(),
        tick: 0,
      };
      room.world = nextWorld;
      for (const currentPlayer of previousPlayers) {
        const freshPlayer = createPlayer(
          currentPlayer.id,
          currentPlayer.name,
          randomPlayerSpawn(room, nextWorld),
          currentPlayer.accountId,
          currentPlayer.clanTag,
          currentPlayer.skinUrl,
          currentPlayer.teamId,
          currentPlayer.teamCode,
          currentPlayer.skinSourceUrl,
          currentPlayer.skinIsPublic,
        );
        Object.assign(currentPlayer, freshPlayer);
        if (currentPlayer.cells[0])
          currentPlayer.cells[0].mass = room.settings.startingMass;
        nextWorld.players.set(currentPlayer.id, currentPlayer);
      }
      for (let index = 0; index < room.settings.foodTargetCount; index += 1) {
        addFood(room, {
          position: randomPosition(nextWorld),
          mass: GAME_RULES.foodMass,
          color: ["#f7b267", "#70c1b3", "#b2dbbf", "#f79d84"][index % 4]!,
        });
      }
    } else if (outcome.tournamentRoom) {
      for (const socket of room.sockets.values())
        socket.close(1000, "Tournament match completed");
      for (const socket of room.observers.values())
        socket.close(1000, "Tournament match completed");
      room.matchId = null;
      room.participants.clear();
      rooms.delete(room.id);
      await releaseSpecificRoomLease(room.id);
    } else if (!rotate) {
      room.matchId = null;
      room.participants.clear();
    }
  } catch (error) {
    process.stderr.write(
      `Match persistence failed for ${room.id}: ${error instanceof Error ? error.message : "unknown error"}\\n`,
    );
  } finally {
    room.rotationInFlight = false;
  }
}

async function loadLastFfaWinner(): Promise<void> {
  if (lastFfaWinnerLoad) return lastFfaWinnerLoad;
  if (Date.now() - lastFfaWinnersLoadedAt < 15_000) return;
  lastFfaWinnerLoad = (async () => {
    try {
      const [systemSettings] = await db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, "game_system"))
        .limit(1);
      const rawRooms = systemSettings?.value?.rooms;
      const configuredRooms =
        rawRooms && typeof rawRooms === "object" && !Array.isArray(rawRooms)
          ? Object.keys(rawRooms).filter((id) =>
              /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/.test(id),
            )
          : [];
      const roomFilter = configuredRooms.length
        ? inArray(matches.roomId, configuredRooms)
        : or(
            like(matches.roomId, "ffa-%"),
            like(matches.roomId, "safe-zone-%"),
          );
      const [overrideRow] = await db
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, "last_winner_overrides"))
        .limit(1);
      const overrides =
        overrideRow?.value && typeof overrideRow.value === "object"
          ? (overrideRow.value as Record<
              string,
              { playerName?: unknown; updatedAt?: unknown }
            >)
          : {};
      const latestWinners = await db
        .select({
          playerName: playerRecords.playerName,
          score: playerRecords.score,
          roomId: playerRecords.roomId,
          endedAt: matches.endedAt,
        })
        .from(playerRecords)
        .innerJoin(matches, eq(matches.id, playerRecords.matchId))
        .where(
          and(
            roomFilter,
            eq(playerRecords.rank, 1),
            gt(matches.endedAt, new Date(0)),
          ),
        )
        .orderBy(desc(matches.endedAt))
        .limit(1_000);
      lastFfaWinners = latestWinners.map((winner) => {
        const override = overrides[winner.roomId];
        const overrideTime =
          typeof override?.updatedAt === "string"
            ? Date.parse(override.updatedAt)
            : Number.NaN;
        const overrideIsCurrent =
          typeof override?.playerName === "string" &&
          (!winner.endedAt ||
            !Number.isFinite(overrideTime) ||
            overrideTime >= winner.endedAt.getTime());
        return {
          ...winner,
          playerName: overrideIsCurrent
            ? (override.playerName as string)
            : winner.playerName,
        };
      });
      lastFfaWinnersLoadedAt = Date.now();
    } catch (error) {
      process.stderr.write(
        `Last FFA winner lookup failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      );
      lastFfaWinnersLoadedAt = 0;
    } finally {
      lastFfaWinnerLoad = null;
    }
  })();
  return lastFfaWinnerLoad;
}

async function loadRoomHighlights(room: RoomState): Promise<void> {
  try {
    const [recordHolder] = await db
      .select({
        playerName: playerRecords.playerName,
        score: playerRecords.score,
        roomId: playerRecords.roomId,
        recordTitle: playerRecords.recordTitle,
      })
      .from(playerRecords)
      .where(eq(playerRecords.roomId, room.id))
      .orderBy(
        desc(playerRecords.score),
        asc(playerRecords.createdAt),
        asc(playerRecords.id),
      )
      .limit(1);
    if (recordHolder)
      room.roomRecord = {
        ...recordHolder,
        recordTitle: recordHolder.playerName,
      };
    room.lastRecordRefreshAt = Date.now();
    await loadLastFfaWinner();
  } catch (error) {
    process.stderr.write(
      `Room highlight lookup failed for ${room.id}: ${error instanceof Error ? error.message : "unknown error"}\\n`,
    );
  }
}

function getRoom(id: string): RoomState {
  const existing = rooms.get(id);
  if (existing) return existing;
  const created = createRoom(id);
  const tournamentSettings = tournamentRoomRuntimeSettings.get(id);
  if (
    isPersistentTournamentRoom(id) &&
    tournamentSettings?.status === "running" &&
    tournamentSettings.startedAt
  ) {
    const scheduledStart = new Date(tournamentSettings.startedAt);
    if (Number.isFinite(scheduledStart.getTime()))
      created.matchStartedAt = scheduledStart;
  }
  rooms.set(id, created);
  void loadRoomHighlights(created);
  if (
    !isPersistentTournamentRoom(id) ||
    getTournamentRoomAccess(id)?.status === "running"
  )
    void ensureMatchRecord(created);
  return created;
}

function send(socket: WebSocket, payload: unknown): void {
  if (
    socket.readyState === WebSocket.OPEN &&
    socket.bufferedAmount < 1_000_000
  ) {
    const serialized = JSON.stringify(payload);
    if (payload && typeof payload === "object" && "type" in payload) {
      const type = (payload as { type?: unknown }).type;
      if (type === "snapshot") {
        snapshotMessagesSent += 1;
        snapshotBytesSent += Buffer.byteLength(serialized);
      } else if (
        typeof type === "string" &&
        (type === "error" || type.endsWith(":error"))
      ) {
        gameErrorMessagesSent += 1;
      }
    }
    socket.send(serialized);
  }
}

function writeJson(
  response: import("node:http").ServerResponse,
  status: number,
  value: unknown,
): void {
  response.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  response.end(JSON.stringify(value));
}

function internalAdminAuthorized(
  request: import("node:http").IncomingMessage,
): boolean {
  const expected = process.env.GAME_SERVER_ADMIN_TOKEN;
  const suppliedHeader = request.headers["x-agarz-admin-token"];
  const supplied = Array.isArray(suppliedHeader)
    ? suppliedHeader[0]
    : suppliedHeader;
  if (!expected || expected.length < 32 || !supplied) return false;
  const expectedBytes = Buffer.from(expected);
  const suppliedBytes = Buffer.from(supplied);
  return (
    expectedBytes.length === suppliedBytes.length &&
    timingSafeEqual(expectedBytes, suppliedBytes)
  );
}

async function readInternalJson(
  request: import("node:http").IncomingMessage,
): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    totalBytes += buffer.length;
    if (totalBytes > 16_384) throw new Error("Request body too large");
    chunks.push(buffer);
  }
  const parsed = JSON.parse(Buffer.concat(chunks).toString("utf8")) as unknown;
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed))
    throw new Error("JSON object required");
  return parsed as Record<string, unknown>;
}

async function handleInternalAdminRequest(
  request: import("node:http").IncomingMessage,
  response: import("node:http").ServerResponse,
  pathname: string,
): Promise<boolean> {
  if (!pathname.startsWith("/admin/")) return false;
  if (!internalAdminAuthorized(request)) {
    writeJson(response, 401, { error: "Unauthorized" });
    return true;
  }

  if (pathname === "/admin/telemetry" && request.method === "GET") {
    const checkedAt = new Date();
    const cpuNow = process.cpuUsage();
    const cpuDelta = {
      user: Math.max(0, cpuNow.user - previousTelemetryCpuUsage.user),
      system: Math.max(0, cpuNow.system - previousTelemetryCpuUsage.system),
    };
    const elapsedMs = Math.max(1, checkedAt.getTime() - previousTelemetryCpuAt);
    previousTelemetryCpuUsage = cpuNow;
    previousTelemetryCpuAt = checkedAt.getTime();
    const memory = process.memoryUsage();
    const localRooms = [...rooms.values()];
    const players = localRooms.reduce(
      (total, room) => total + room.world.players.size,
      0,
    );
    const sockets = localRooms.reduce(
      (total, room) => total + room.sockets.size + room.observers.size,
      0,
    );
    const tickSamples = [...tickDurationSamplesMs];
    let databaseLatencyMs: number | null = null;
    let databaseOk = false;
    try {
      const dbStarted = performance.now();
      await db.execute(sql`SELECT 1`);
      databaseLatencyMs = Number((performance.now() - dbStarted).toFixed(2));
      databaseOk = true;
    } catch {
      databaseLatencyMs = null;
    }
    let redisLatencyMs: number | null = null;
    if (redisClient && redisReady) {
      try {
        const redisStarted = performance.now();
        await redisClient.ping();
        redisLatencyMs = Number((performance.now() - redisStarted).toFixed(2));
      } catch {
        redisReady = false;
      }
    }
    const loopMeanMs = eventLoopDelayHistogram.mean / 1_000_000;
    const telemetryRooms = localRooms.map((room) => ({
      roomId: room.id,
      players: room.world.players.size,
      observers: room.observers.size,
      maxPlayers: room.settings.maxPlayers,
      status: !room.settings.enabled
        ? "disabled"
        : room.world.players.size + room.observers.size > 0
          ? "active"
          : "idle",
    }));
    writeJson(response, 200, {
      checkedAt: checkedAt.toISOString(),
      instanceId: gameServerInstanceId,
      startedAt: new Date(
        checkedAt.getTime() - process.uptime() * 1_000,
      ).toISOString(),
      process: {
        uptimeSeconds: Math.floor(process.uptime()),
        pid: process.pid,
        cpuPercent: Number(
          (
            ((cpuDelta.user + cpuDelta.system) / (elapsedMs * 1_000)) *
            100
          ).toFixed(2),
        ),
        memory: {
          rssBytes: memory.rss,
          heapUsedBytes: memory.heapUsed,
          heapTotalBytes: memory.heapTotal,
          externalBytes: memory.external,
        },
      },
      runtime: {
        rooms: localRooms.length,
        players,
        websocketConnections: sockets,
        observers: localRooms.reduce(
          (total, room) => total + room.observers.size,
          0,
        ),
        redisEnabled: Boolean(redisClient),
        redisReady: redisClient ? redisReady : null,
        redisLatencyMs,
      },
      roomStats: telemetryRooms,
      traffic: {
        snapshotMessagesSent,
        snapshotBytesSent,
      },
      connections: {
        websocketReconnections: reconnectCount,
      },
      errors: {
        gameErrorMessagesSent,
      },
      tick: {
        targetMs: Number(tickMs.toFixed(2)),
        samples: tickSamples.length,
        p50Ms: percentile(tickSamples, 0.5),
        p95Ms: percentile(tickSamples, 0.95),
        p99Ms: percentile(tickSamples, 0.99),
        maxMs: Number(Math.max(0, ...tickSamples).toFixed(2)),
      },
      eventLoopDelay: {
        meanMs: Number.isFinite(loopMeanMs)
          ? Number(loopMeanMs.toFixed(2))
          : null,
        p95Ms: Number(
          (eventLoopDelayHistogram.percentile(95) / 1_000_000).toFixed(2),
        ),
        p99Ms: Number(
          (eventLoopDelayHistogram.percentile(99) / 1_000_000).toFixed(2),
        ),
        maxMs: Number((eventLoopDelayHistogram.max / 1_000_000).toFixed(2)),
      },
      database: { ok: databaseOk, latencyMs: databaseLatencyMs },
    });
    return true;
  }

  if (pathname === "/admin/state" && request.method === "GET") {
    const localRoomIds = redisClient
      ? [...ownedRooms.keys()]
      : [...configuredRooms].filter(isRoomAssignedToThisInstance);
    const localRooms = localRoomIds.map((roomId) => getRoom(roomId));
    await Promise.all(
      localRooms
        .filter(
          (room) =>
            !isPersistentTournamentRoom(room.id) ||
            getTournamentRoomAccess(room.id)?.status === "running",
        )
        .map((room) => ensureMatchRecord(room)),
    );

    const players = localRooms.flatMap((room) =>
      [...room.world.players.values()].map((player) => ({
        roomId: room.id,
        playerId: player.id,
        accountId: player.accountId ?? null,
        membershipNumber: player.membershipNumber ?? null,
        name: player.name,
        score: Math.max(
          0,
          Math.floor(
            player.cells.reduce((total, cell) => total + cell.mass, 0),
          ),
        ),
        cells: player.cells.length,
        alive: player.alive,
      })),
    );
    const accountIds = [
      ...new Set(
        players
          .map((player) => player.accountId)
          .filter((value): value is string => Boolean(value)),
      ),
    ];
    const wallets = accountIds.length
      ? await db
          .select({
            userId: walletBalances.userId,
            gold: walletBalances.gold,
          })
          .from(walletBalances)
          .where(inArray(walletBalances.userId, accountIds))
      : [];
    const walletByUser = new Map(
      wallets.map((wallet) => [wallet.userId, wallet.gold]),
    );

    writeJson(response, 200, {
      status: redisClient && !redisReady ? "degraded" : "ok",
      instanceId: gameServerInstanceId,
      ownedRooms: [...ownedRooms.keys()],
      rooms: localRooms.map((room) => ({
        roomId: room.id,
        enabled: isPersistentTournamentRoom(room.id)
          ? Boolean(getTournamentRoomAccess(room.id)?.observerEntryOpen)
          : room.settings.enabled && runtimeSettings.ffaEnabled,
        durationMinutes: room.settings.durationMinutes,
        maxPlayers: room.settings.maxPlayers,
        startingMass: room.settings.startingMass,
        foodTargetCount: room.settings.foodTargetCount,
        virusTargetCount: room.settings.virusTargetCount,
        goldBoostSmallCost: room.settings.goldBoostSmallCost,
        goldBoostSmallMass: room.settings.goldBoostSmallMass,
        goldBoostLargeCost: room.settings.goldBoostLargeCost,
        goldBoostLargeMass: room.settings.goldBoostLargeMass,
        winnerRewardGold: room.settings.winnerRewardGold,
        remainingSeconds: Math.max(
          0,
          Math.ceil(
            (room.matchStartedAt.getTime() +
              room.settings.durationMinutes * 60_000 -
              Date.now()) /
              1_000,
          ),
        ),
        matchId: room.matchId,
        observers: room.observers.size,
        players: [...room.world.players.values()].map((player) => ({
          playerId: player.id,
          accountId: player.accountId ?? null,
          membershipNumber: player.membershipNumber ?? null,
          name: player.name,
          score: Math.max(
            0,
            Math.floor(
              player.cells.reduce((total, cell) => total + cell.mass, 0),
            ),
          ),
          cells: player.cells.length,
          alive: player.alive,
          gold: player.accountId
            ? (walletByUser.get(player.accountId) ?? 0)
            : null,
        })),
      })),
      checkedAt: new Date().toISOString(),
    });
    return true;
  }

  if (pathname === "/admin/reload" && request.method === "POST") {
    await refreshRuntimeSettings();
    writeJson(response, 200, {
      success: true,
      instanceId: gameServerInstanceId,
      rooms: [...roomRuntimeSettings.entries()].map(([roomId, settings]) => ({
        roomId,
        ...settings,
      })),
    });
    return true;
  }

  if (pathname === "/admin/room-action" && request.method === "POST") {
    try {
      const body = await readInternalJson(request);
      const roomId = body.roomId;
      const action = body.action;
      const actorUserId = body.actorUserId;
      const reason =
        typeof body.reason === "string" && body.reason.trim().length >= 5
          ? body.reason.trim().slice(0, 240)
          : "Admin tarafından FFA maç zamanlayıcısı güncellendi.";
      if (
        typeof roomId !== "string" ||
        !configuredRooms.has(roomId) ||
        (action !== "end" && action !== "start") ||
        typeof actorUserId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(actorUserId)
      ) {
        writeJson(response, 400, { error: "Invalid room action" });
        return true;
      }
      const room = rooms.get(roomId);
      if (!room) {
        writeJson(response, 409, {
          error: "This instance does not currently own the selected room.",
        });
        return true;
      }
      const previousMatchId = room.matchId;
      const previousStartedAt = room.matchStartedAt.toISOString();
      const previousPlayerCount = room.world.players.size;
      if (action === "start") {
        const startedAt = new Date();
        if (!room.matchId) await ensureMatchRecord(room);
        if (!room.matchId) {
          writeJson(response, 503, {
            error: "Active match could not be created for this room.",
          });
          return true;
        }
        // Set the in-memory clock after ensureMatchRecord: that helper restores
        // an existing persisted start time when it finds an open match.
        room.matchStartedAt = startedAt;
        await db
          .update(matches)
          .set({ startedAt })
          .where(eq(matches.id, room.matchId));
        await db.insert(adminAuditLog).values({
          actorUserId,
          action: "game.match.admin_started",
          targetType: "match",
          targetId: room.matchId,
          reason,
          beforeState: {
            roomId,
            matchId: room.matchId,
            startedAt: previousStartedAt,
            playerCount: previousPlayerCount,
          },
          afterState: {
            roomId,
            matchId: room.matchId,
            startedAt: startedAt.toISOString(),
            durationMinutes: room.settings.durationMinutes,
          },
        });
        writeJson(response, 200, {
          success: true,
          roomId,
          action: "start",
          matchId: room.matchId,
          startedAt: startedAt.toISOString(),
          remainingSeconds: room.settings.durationMinutes * 60,
        });
        return true;
      }

      await persistMatchAndRotate(room);
      await db.insert(adminAuditLog).values({
        actorUserId,
        action: "game.match.admin_ended",
        targetType: "match",
        targetId: previousMatchId ?? roomId,
        reason,
        beforeState: {
          roomId,
          matchId: previousMatchId,
          startedAt: previousStartedAt,
          playerCount: previousPlayerCount,
        },
        afterState: {
          roomId,
          endedAt: new Date().toISOString(),
          nextMatchId: room.matchId,
        },
      });
      writeJson(response, 200, {
        success: true,
        roomId,
        action: "end",
        previousMatchId,
        nextMatchId: room.matchId,
      });
    } catch (error) {
      writeJson(response, 400, {
        error: error instanceof Error ? error.message : "Invalid request",
      });
    }
    return true;
  }

  if (pathname === "/admin/player-adjust" && request.method === "POST") {
    try {
      const body = await readInternalJson(request);
      const roomId = body.roomId;
      const accountId = body.accountId;
      const actorUserId = body.actorUserId;
      const reason =
        typeof body.reason === "string" && body.reason.trim()
          ? body.reason.trim().slice(0, 240)
          : "Admin FFA player adjustment";
      const scoreDelta =
        typeof body.scoreDelta === "number" ? body.scoreDelta : 0;
      const goldDelta = typeof body.goldDelta === "number" ? body.goldDelta : 0;
      if (
        typeof roomId !== "string" ||
        !/^ffa-[1-6]$/.test(roomId) ||
        typeof accountId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(accountId) ||
        typeof actorUserId !== "string" ||
        !/^[0-9a-f-]{36}$/i.test(actorUserId) ||
        !Number.isSafeInteger(scoreDelta) ||
        !Number.isSafeInteger(goldDelta) ||
        scoreDelta < 0 ||
        scoreDelta > 100_000 ||
        goldDelta < 0 ||
        goldDelta > 1_000_000 ||
        (scoreDelta === 0 && goldDelta === 0)
      ) {
        writeJson(response, 400, { error: "Invalid player adjustment" });
        return true;
      }
      const room = rooms.get(roomId);
      const player = room
        ? [...room.world.players.values()].find(
            (candidate) => candidate.accountId === accountId,
          )
        : undefined;
      if (!room || !player || !player.alive) {
        writeJson(response, 404, {
          error:
            "The selected account is not alive in this room on this server.",
        });
        return true;
      }

      if (scoreDelta > 0) {
        await ensureMatchRecord(room);
        if (!room.matchId) {
          writeJson(response, 503, { error: "Active match is unavailable." });
          return true;
        }
      }

      const previousScore = Math.max(
        0,
        Math.floor(player.cells.reduce((total, cell) => total + cell.mass, 0)),
      );
      let newGold: number | null = null;
      await db.transaction(async (tx) => {
        if (scoreDelta > 0 && room.matchId) {
          await tx.insert(gameScoreAdjustments).values({
            matchId: room.matchId,
            roomId,
            userId: accountId,
            actorUserId,
            scoreDelta,
            reason,
          });
          await tx.insert(adminAuditLog).values({
            actorUserId,
            action: "game.score.adjusted",
            targetType: "player",
            targetId: accountId,
            reason,
            beforeState: { roomId, score: previousScore },
            afterState: {
              roomId,
              score: previousScore + scoreDelta,
              scoreDelta,
              matchId: room.matchId,
            },
          });
        }

        if (goldDelta > 0) {
          await tx
            .insert(walletBalances)
            .values({ userId: accountId })
            .onConflictDoNothing();
          const [wallet] = await tx
            .select({ gold: walletBalances.gold })
            .from(walletBalances)
            .where(eq(walletBalances.userId, accountId))
            .for("update")
            .limit(1);
          if (!wallet) throw new Error("Wallet not found");
          newGold = wallet.gold + goldDelta;
          await tx
            .update(walletBalances)
            .set({ gold: newGold, updatedAt: new Date() })
            .where(eq(walletBalances.userId, accountId));
          await tx.insert(walletLedger).values({
            userId: accountId,
            actorUserId,
            currency: "gold",
            entryType: "adjustment",
            amount: goldDelta,
            balanceAfter: newGold,
            reason,
            metadata: { roomId, source: "admin_ffa_system" },
          });
          await tx.insert(adminAuditLog).values({
            actorUserId,
            action: "game.gold.adjusted",
            targetType: "player",
            targetId: accountId,
            reason,
            beforeState: { roomId, gold: wallet.gold },
            afterState: { roomId, gold: newGold, goldDelta },
          });
        }
      });

      if (scoreDelta > 0) {
        const largestCell = [...player.cells].sort(
          (a, b) => b.mass - a.mass,
        )[0];
        if (largestCell) largestCell.mass += scoreDelta;
        rememberMatchParticipant(room, player);
      }

      const currentScore = Math.max(
        0,
        Math.floor(player.cells.reduce((total, cell) => total + cell.mass, 0)),
      );
      writeJson(response, 200, {
        success: true,
        roomId,
        accountId,
        score: currentScore,
        scoreDelta,
        gold: newGold,
        goldDelta,
      });
    } catch (error) {
      process.stderr.write(
        `Admin FFA player adjustment failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
      );
      writeJson(response, 503, {
        error:
          error instanceof Error ? error.message : "Player adjustment failed",
      });
    }
    return true;
  }

  writeJson(response, 404, { error: "Not found" });
  return true;
}

const server = createServer(async (request, response) => {
  const pathname = new URL(request.url ?? "/", "http://localhost").pathname;

  if (pathname.startsWith("/admin/")) {
    await handleInternalAdminRequest(request, response, pathname);
    return;
  }

  if (pathname === "/health") {
    // Materialize every room owned by this instance so an empty room can still
    // be observed and its server-side match timer remains authoritative.
    const localRoomIds = redisClient
      ? [...ownedRooms.keys()]
      : [...configuredRooms].filter(isRoomAssignedToThisInstance);
    for (const roomId of localRoomIds) getRoom(roomId);
    const playerCount = [...rooms.values()].reduce(
      (total, room) => total + room.world.players.size,
      0,
    );
    const healthReady =
      !redisClient ||
      (redisReady && (ownedRooms.size > 0 || configuredRooms.size === 0));
    writeJson(response, healthReady ? 200 : 503, {
      status: healthReady ? "ok" : "degraded",
      rooms: rooms.size,
      players: playerCount,
      ffaEnabled: runtimeSettings.ffaEnabled,
      availableRooms: [...configuredRooms].filter((roomId) => {
        if (isPersistentTournamentRoom(roomId))
          return Boolean(getTournamentRoomAccess(roomId)?.observerEntryOpen);
        return (
          runtimeSettings.ffaEnabled && getRoomRuntimeSettings(roomId).enabled
        );
      }),
      roomStats: [
        ...new Set([...configuredRooms, ...ownedRooms.keys(), ...rooms.keys()]),
      ]
        .sort()
        .map((roomId) => {
          const room = rooms.get(roomId);
          const settings = room?.settings ?? getRoomRuntimeSettings(roomId);
          const tournamentAccess = getTournamentRoomAccess(roomId);
          return {
            roomId,
            status: tournamentAccess
              ? tournamentAccess.status === "running"
                ? "active"
                : "disabled"
              : !runtimeSettings.ffaEnabled || !settings.enabled
                ? "disabled"
                : room &&
                    (room.world.players.size > 0 || room.observers.size > 0)
                  ? "active"
                  : "idle",
            players: room?.world.players.size ?? 0,
            observers: room?.observers.size ?? 0,
            remainingSeconds: tournamentAccess
              ? tournamentAccess.remainingSeconds
              : room
                ? Math.max(
                    0,
                    Math.ceil(
                      (room.matchStartedAt.getTime() +
                        settings.durationMinutes * 60_000 -
                        Date.now()) /
                        1_000,
                    ),
                  )
                : null,
            durationMinutes: settings.durationMinutes,
            enabled: tournamentAccess
              ? tournamentAccess.observerEntryOpen
              : settings.enabled,
            maxPlayers: settings.maxPlayers,
            isTournamentRoom: isPersistentTournamentRoom(roomId),
            tournamentStatus: tournamentAccess?.status ?? null,
            entryLockSeconds: tournamentAccess?.entryLockSeconds ?? null,
            playerEntryOpen: tournamentAccess?.playerEntryOpen ?? null,
            observerEntryOpen: tournamentAccess?.observerEntryOpen ?? null,
          };
        }),
    });
    return;
  }

  writeJson(response, 404, { error: "Not found" });
});

const wss = new WebSocketServer({
  server,
  maxPayload: 2_048,
  verifyClient: ({ origin, req }, done) => {
    void (async () => {
      try {
        const headerValue = (
          value: string | string[] | undefined,
        ): string | null => {
          if (Array.isArray(value)) return value.at(-1)?.trim() || null;
          return value?.trim() || null;
        };
        const rawIp =
          headerValue(req.headers["x-real-ip"]) ??
          headerValue(req.headers["cf-connecting-ip"]) ??
          headerValue(req.headers["x-forwarded-for"])
            ?.split(",")
            .at(-1)
            ?.trim() ??
          req.socket.remoteAddress ??
          "";
        const ipAddress = rawIp.toLowerCase().startsWith("::ffff:")
          ? rawIp.slice(7)
          : rawIp;
        if (!isIP(ipAddress)) {
          done(false, 503, "Client IP could not be verified");
          return;
        }

        const [ipControl] = await db
          .select({ bannedAt: adminLoginIpControls.bannedAt })
          .from(adminLoginIpControls)
          .where(eq(adminLoginIpControls.ipAddress, ipAddress))
          .limit(1);
        if (ipControl?.bannedAt) {
          done(false, 403, "This IP address is permanently blocked");
          return;
        }

        const requestOrigin = origin?.trim() ?? "";
        if (!requestOrigin && process.env.NODE_ENV !== "production") {
          done(true);
        } else if (requestOrigin && allowedOrigins.has(requestOrigin)) {
          done(true);
        } else {
          process.stderr.write(
            `WebSocket handshake rejected: origin=${requestOrigin || "<missing>"}; allowed=${[...allowedOrigins].join(", ") || "<none>"}\\n`,
          );
          done(false, 403, "Origin not allowed");
        }
      } catch (error) {
        process.stderr.write(
          `WebSocket IP restriction check failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
        );
        done(false, 503, "Connection access check unavailable");
      }
    })();
  },
});

wss.on("connection", (socket, request) => {
  const requestUrl = new URL(request.url ?? "/", "http://localhost");
  const roomId = requestUrl.searchParams.get("room") ?? "";
  let authenticated = false;

  socket.on("close", (code, reason) => {
    if (!authenticated) {
      const reasonText = reason.toString("utf8").slice(0, 160) || "<none>";
      process.stderr.write(
        `WebSocket closed before authentication: room=${roomId || "<missing>"} code=${code} reason=${reasonText}\\n`,
      );
    }
  });
  socket.on("error", (error) => {
    process.stderr.write(
      `WebSocket transport error for ${roomId || "<missing>"}: ${error.message.slice(0, 200)}\\n`,
    );
  });

  if (!configuredRooms.has(roomId) && !/^tournament-[1-9]\d*$/.test(roomId)) {
    socket.close(1008, "Invalid room");
    return;
  }

  let room: RoomState | null = null;
  let player: Player | null = null;
  let playerId = "";
  let isObserver = false;
  let windowStartedAt = Date.now();
  let messageCount = 0;
  let lastSplitAt = 0;
  let lastEjectAt = 0;
  let lastChatAt = 0;
  let lastSequence = -1;

  const authTimeout = setTimeout(() => {
    if (!authenticated) socket.close(1008, "Authentication timeout");
  }, 8_000);

  const removePlayer = (
    code = 1006,
    reason: Uint8Array = Buffer.from("transport closed"),
  ) => {
    clearTimeout(authTimeout);
    if (!room || !playerId) return;
    if (isObserver) {
      if (room.observers.get(playerId) === socket)
        room.observers.delete(playerId);
      return;
    }

    // A delayed close from an old socket must not detach a resumed session.
    if (room.sockets.get(playerId) !== socket) return;
    room.sockets.delete(playerId);
    const currentPlayer = room.world.players.get(playerId);
    if (!currentPlayer) return;

    const reasonText = Buffer.from(reason)
      .toString("utf8")
      .trim()
      .toLowerCase();
    const intentionalLeave = code === 1000 && reasonText === "leave";
    const permanentClose = intentionalLeave || code === 1008 || code === 4003;
    const key = reconnectKey(room.id, playerId);
    const previousTimer = disconnectedPlayerTimers.get(key);
    if (previousTimer) clearTimeout(previousTimer);
    disconnectedPlayerTimers.delete(key);

    if (permanentClose) {
      rememberMatchParticipant(room, currentPlayer);
      trackPlayerSessionEnd(room, currentPlayer);
      room.world.players.delete(playerId);
      return;
    }

    const timer = setTimeout(() => {
      disconnectedPlayerTimers.delete(key);
      if (room!.sockets.has(playerId)) return;
      if (room!.world.players.get(playerId) !== currentPlayer) return;
      rememberMatchParticipant(room!, currentPlayer);
      trackPlayerSessionEnd(room!, currentPlayer);
      room!.world.players.delete(playerId);
    }, PLAYER_RECONNECT_GRACE_MS);
    disconnectedPlayerTimers.set(key, timer);
  };

  socket.on("message", async (raw) => {
    if (raw.toString().length > 4_096) {
      socket.close(1009, "Message too large");
      return;
    }

    const now = Date.now();
    if (now - windowStartedAt >= 1_000) {
      windowStartedAt = now;
      messageCount = 0;
    }
    messageCount += 1;
    if (messageCount > (authenticated ? 60 : 5)) {
      socket.close(1008, "Message rate exceeded");
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw.toString());
    } catch {
      socket.close(1007, "Invalid JSON");
      return;
    }
    const result = ClientMessageSchema.safeParse(parsed);
    if (!result.success) {
      if (!authenticated) socket.close(1008, "Authentication required");
      return;
    }
    const data = result.data;

    if (!authenticated) {
      if (data.type !== "auth") {
        socket.close(1008, "Authentication required");
        return;
      }

      void (async () => {
        const secret = process.env.GAME_TICKET_SECRET;
        if (!secret || new TextEncoder().encode(secret).byteLength < 32) {
          socket.close(1011, "Game ticket service is not configured");
          return;
        }

        let claims;
        try {
          const verified = await jwtVerify(
            data.ticket,
            new TextEncoder().encode(secret),
            {
              issuer: "agarz-web",
              audience: "agarz-game",
              algorithms: ["HS256"],
            },
          );
          claims = verified.payload;
        } catch {
          socket.close(1008, "Invalid or expired game ticket");
          return;
        }

        const ticketId = claims.jti;
        const subject = claims.sub;
        const ticketRoom = claims.roomId;
        const playerName = claims.name;
        const tournamentGameId = claims.tournamentGameId;
        const expiresAt =
          typeof claims.exp === "number" ? claims.exp * 1_000 : 0;
        const isTournamentRoom =
          typeof tournamentGameId === "string" &&
          /^[0-9a-f-]{36}$/i.test(tournamentGameId) &&
          ticketRoom === `tournament-${tournamentGameId}`;
        if (
          typeof ticketId !== "string" ||
          typeof subject !== "string" ||
          !/^[0-9a-f-]{36}$/i.test(subject) ||
          typeof ticketRoom !== "string" ||
          typeof playerName !== "string" ||
          playerName.length < 1 ||
          playerName.length > 24 ||
          !/^[\p{L}\p{N}_ .-]+$/u.test(playerName) ||
          typeof claims.exp !== "number" ||
          expiresAt <= Date.now() ||
          typeof claims.guest !== "boolean" ||
          (claims.mode !== undefined &&
            claims.mode !== "player" &&
            claims.mode !== "observer") ||
          (claims.guest === true && claims.userId !== undefined) ||
          (claims.guest === false && typeof claims.userId !== "string") ||
          roomId !== ticketRoom ||
          (!configuredRooms.has(ticketRoom) && !isTournamentRoom)
        ) {
          socket.close(1008, "Invalid game ticket claims");
          return;
        }

        if (isTournamentRoom) {
          if (claims.guest || typeof claims.userId !== "string") {
            socket.close(1008, "Tournament play requires an account");
            return;
          }
          const [tournamentGame] = await db
            .select({
              roomId: tournamentGames.roomId,
              playerOneUserId: tournamentGames.playerOneUserId,
              playerTwoUserId: tournamentGames.playerTwoUserId,
              gameStatus: tournamentGames.status,
              tournamentStatus: tournaments.status,
            })
            .from(tournamentGames)
            .innerJoin(
              tournaments,
              eq(tournaments.id, tournamentGames.tournamentId),
            )
            .where(
              and(
                eq(tournamentGames.id, tournamentGameId),
                eq(tournamentGames.roomId, ticketRoom),
              ),
            )
            .limit(1);
          if (
            !tournamentGame ||
            tournamentGame.gameStatus !== "pending" ||
            tournamentGame.tournamentStatus !== "running" ||
            (claims.mode !== "observer" &&
              ![
                tournamentGame.playerOneUserId,
                tournamentGame.playerTwoUserId,
              ].includes(claims.userId))
          ) {
            socket.close(1008, "Tournament match ticket is no longer valid");
            return;
          }

          if (redisClient) {
            try {
              const leaseValue = await redisClient.get(
                roomLeaseKey(ticketRoom),
              );
              if (!leaseValue) {
                socket.close(
                  1013,
                  "Tournament match server lease is unavailable",
                );
                return;
              }
              const lease = JSON.parse(leaseValue) as { instanceId?: unknown };
              if (lease.instanceId !== gameServerInstanceId) {
                socket.close(
                  1013,
                  "Tournament match belongs to another game server",
                );
                return;
              }
              ownedRooms.set(ticketRoom, leaseValue);
            } catch (error) {
              process.stderr.write(
                `Tournament room lease lookup failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
              );
              socket.close(
                1013,
                "Tournament room ownership could not be confirmed",
              );
              return;
            }
          }
        }

        if (redisClient && !canServeRoom(ticketRoom)) {
          socket.close(
            1013,
            "This game server does not own the requested room",
          );
          return;
        }

        if (socket.readyState !== WebSocket.OPEN) return;
        const observerRequested = claims.mode === "observer";
        if (runtimeSettings.maintenanceMode && !observerRequested) {
          socket.close(1013, "The game is temporarily under maintenance");
          return;
        }
        for (const [usedId, expiry] of consumedTickets) {
          if (expiry <= Date.now()) consumedTickets.delete(usedId);
        }

        let ticketAlreadyUsed = false;
        if (redisClient && redisReady) {
          try {
            const ttlSeconds = Math.max(
              1,
              Math.ceil((expiresAt - Date.now()) / 1_000),
            );
            const stored = await redisClient.set(
              `agarz:ticket:${ticketId}`,
              "1",
              {
                EX: ttlSeconds,
                NX: true,
              },
            );
            ticketAlreadyUsed = stored !== "OK";
          } catch (error) {
            redisReady = false;
            process.stderr.write(
              `Redis ticket claim failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
            );
            socket.close(1011, "Ticket validation temporarily unavailable");
            return;
          }
        } else {
          ticketAlreadyUsed = consumedTickets.has(ticketId);
        }
        if (ticketAlreadyUsed) {
          socket.close(1008, "Game ticket has already been used");
          return;
        }
        // Keep a short local replay cache as a safe single-instance fallback if Redis drops.
        consumedTickets.set(ticketId, expiresAt);

        const accountId =
          typeof claims.userId === "string" ? claims.userId : undefined;
        const requestedSkinId =
          typeof claims.skinId === "string" ? claims.skinId : undefined;
        let verifiedPlayerName = "Guest";
        try {
          const normalizedName = playerName.normalize("NFKC");
          const [ownershipRows, accountAllowed] = await Promise.all([
            db
              .select({
                ownerUserId: nameOwnerships.ownerUserId,
                reserved: nameOwnerships.reserved,
              })
              .from(nameOwnerships)
              .where(eq(nameOwnerships.nameKey, normalizedName.toLowerCase()))
              .limit(1),
            accountId
              ? isAccountAllowedToPlay(accountId)
              : Promise.resolve(true),
          ]);
          const ownership = ownershipRows[0];
          if (accountId && !accountAllowed) {
            socket.close(1008, "Account is suspended or banned");
            return;
          }
          if (accountId) {
            verifiedPlayerName =
              !ownership ||
              (ownership.ownerUserId === accountId && !ownership.reserved)
                ? normalizedName
                : "Guest";
          } else {
            verifiedPlayerName = ownership ? "Guest" : normalizedName;
          }
        } catch (error) {
          process.stderr.write(
            "Player ticket validation failed: " +
              (error instanceof Error ? error.message : "unknown error") +
              "\\n",
          );
          socket.close(1011, "Player validation service unavailable");
          return;
        }

        if (socket.readyState !== WebSocket.OPEN) return;
        const managedTournamentRoom = isPersistentTournamentRoom(ticketRoom);
        const tournamentAccess = managedTournamentRoom
          ? getTournamentRoomAccess(ticketRoom)
          : null;
        if (managedTournamentRoom) {
          if (!tournamentAccess?.observerEntryOpen) {
            send(socket, {
              type: "error",
              message: "Bu turnuva odası şu anda izlemeye kapalı.",
            });
            socket.close(1013, "Tournament room is not running");
            return;
          }
        } else {
          if (!runtimeSettings.ffaEnabled) {
            send(socket, {
              type: "error",
              message: "FFA sunucusu yönetim tarafından kapatıldı.",
            });
            socket.close(1013, "FFA is offline");
            return;
          }
          if (!getRoomRuntimeSettings(ticketRoom).enabled) {
            send(socket, {
              type: "error",
              message: "Bu FFA odası yönetici tarafından kapatıldı.",
            });
            socket.close(1013, "FFA room is disabled");
            return;
          }
        }
        const selectedRoom = getRoom(ticketRoom);
        const world = selectedRoom.world;
        const existingPlayer = world.players.get(subject);
        const existingTournamentParticipant =
          managedTournamentRoom && selectedRoom.participants.has(subject);
        if (
          managedTournamentRoom &&
          !observerRequested &&
          !tournamentAccess?.playerEntryOpen &&
          !existingPlayer &&
          !existingTournamentParticipant
        ) {
          send(socket, {
            type: "error",
            message:
              "Turnuvanın son giriş süresinde yeni oyuncu alınmıyor. İzleyici olarak katılabilirsin.",
          });
          socket.close(1013, "Tournament player entry is locked");
          return;
        }
        if (observerRequested) {
          if (
            selectedRoom.observers.size >=
            selectedRoom.settings.maxPlayers * 2
          ) {
            socket.close(1013, "Observer capacity reached");
            return;
          }
          if (selectedRoom.observers.has(subject)) {
            socket.close(1008, "Observer session is already connected");
            return;
          }
          room = selectedRoom;
          playerId = subject;
          isObserver = true;
          selectedRoom.observers.set(subject, socket);
          authenticated = true;
          clearTimeout(authTimeout);
          send(socket, {
            type: "welcome",
            mode: "observer",
            playerId: null,
            roomId: ticketRoom,
            protocolVersion: PROTOCOL_VERSION,
            world: { width: world.width, height: world.height },
            tickRate: 30,
          });
          return;
        }
        if (
          !existingPlayer &&
          world.players.size >= selectedRoom.settings.maxPlayers
        ) {
          socket.close(1013, "Room is full");
          return;
        }
        if (existingPlayer) {
          if ((existingPlayer.accountId ?? undefined) !== accountId) {
            socket.close(1008, "Reconnect identity does not match");
            return;
          }
          const currentSocket = selectedRoom.sockets.get(subject);
          if (currentSocket && currentSocket.readyState === WebSocket.OPEN) {
            socket.close(1008, "Player is already connected");
            return;
          }
          reconnectCount += 1;
          const timerKey = reconnectKey(ticketRoom, subject);
          const graceTimer = disconnectedPlayerTimers.get(timerKey);
          if (graceTimer) clearTimeout(graceTimer);
          disconnectedPlayerTimers.delete(timerKey);

          // A resumed session must use the latest selected skin, not the stale
          // URL retained on the in-memory Player from before the disconnect.
          let deferredResumedSkinImageUrl: string | undefined;
          try {
            let resumedSkinId = requestedSkinId;
            if (accountId && !resumedSkinId) {
              const [profile] = await db
                .select({ equippedSkinId: playerProfiles.equippedSkinId })
                .from(playerProfiles)
                .where(eq(playerProfiles.userId, accountId))
                .limit(1);
              resumedSkinId = profile?.equippedSkinId ?? undefined;
            }

            if (!resumedSkinId) {
              existingPlayer.skinUrl = undefined;
              existingPlayer.skinSourceUrl = undefined;
              existingPlayer.skinIsPublic = false;
            } else {
              const skinAccess = accountId
                ? or(
                    eq(skins.ownerUserId, accountId),
                    eq(skins.visibility, "public"),
                  )
                : eq(skins.visibility, "public");
              const [selectedSkin] = await db
                .select({
                  imageUrl: skins.imageUrl,
                  visibility: skins.visibility,
                })
                .from(skins)
                .where(
                  and(
                    eq(skins.id, resumedSkinId),
                    eq(skins.isActive, true),
                    eq(skins.moderationStatus, "approved"),
                    skinAccess,
                  ),
                )
                .limit(1);
              if (!selectedSkin) {
                existingPlayer.skinUrl = undefined;
                existingPlayer.skinSourceUrl = undefined;
                existingPlayer.skinIsPublic = false;
              } else {
                existingPlayer.skinSourceUrl = selectedSkin.imageUrl;
                existingPlayer.skinIsPublic =
                  selectedSkin.visibility === "public";
                const isPrivateSkin =
                  selectedSkin.imageUrl.startsWith("private-skins/");
                deferredResumedSkinImageUrl = isPrivateSkin
                  ? selectedSkin.imageUrl
                  : undefined;
                existingPlayer.skinUrl = isPrivateSkin
                  ? undefined
                  : selectedSkin.imageUrl;
              }
            }
          } catch (error) {
            process.stderr.write(
              `Resumed player skin refresh failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
            );
          }

          room = selectedRoom;
          player = existingPlayer;
          // A new lobby launch can resume the same browser session ID. Apply
          // its newly validated nickname instead of retaining the old one.
          existingPlayer.name = verifiedPlayerName;
          playerId = subject;
          trackPlayerSessionStart(selectedRoom, existingPlayer);
          selectedRoom.sockets.set(subject, socket);
          authenticated = true;
          clearTimeout(authTimeout);
          send(socket, {
            type: "welcome",
            mode: "player",
            playerId: subject,
            roomId: ticketRoom,
            protocolVersion: PROTOCOL_VERSION,
            world: { width: world.width, height: world.height },
            tickRate: 30,
            clanTag: existingPlayer.clanTag ?? null,
            teamId: existingPlayer.teamId ?? null,
            teamCode: existingPlayer.teamCode ?? null,
            resumed: true,
          });
          if (deferredResumedSkinImageUrl) {
            const privateSkinSource = deferredResumedSkinImageUrl;
            void signPrivateSkinImage(privateSkinSource).then((signedUrl) => {
              if (
                !signedUrl ||
                socket.readyState !== WebSocket.OPEN ||
                selectedRoom.sockets.get(subject) !== socket ||
                selectedRoom.world.players.get(subject) !== existingPlayer
              )
                return;
              existingPlayer.skinUrl = signedUrl;
            });
          }
          return;
        }

        let clanTag: string | undefined;
        let skinUrl: string | undefined;
        let skinSourceUrl: string | undefined;
        let deferredSkinImageUrl: string | undefined;
        let skinIsPublic = false;
        let teamId: string | undefined;
        let teamCode: string | undefined;
        let membershipNumber: number | undefined;
        if (accountId) {
          try {
            const [profile] = await db
              .select({
                tag: clans.tag,
                membershipNumber: playerProfiles.membershipNumber,
                skinUrl: skins.imageUrl,
                skinVisibility: skins.visibility,
                teamId: teams.id,
                teamCode: teams.code,
              })
              .from(playerProfiles)
              .leftJoin(
                clanMembers,
                eq(clanMembers.userId, playerProfiles.userId),
              )
              .leftJoin(clans, eq(clans.id, clanMembers.clanId))
              .leftJoin(
                skins,
                and(
                  eq(
                    skins.id,
                    requestedSkinId ?? playerProfiles.equippedSkinId,
                  ),
                  eq(skins.isActive, true),
                  eq(skins.moderationStatus, "approved"),
                  or(
                    eq(skins.ownerUserId, accountId),
                    eq(skins.visibility, "public"),
                  ),
                ),
              )
              .leftJoin(
                teamMembers,
                eq(teamMembers.userId, playerProfiles.userId),
              )
              .leftJoin(
                teams,
                and(
                  eq(teams.id, teamMembers.teamId),
                  gt(teams.expiresAt, new Date()),
                ),
              )
              .where(eq(playerProfiles.userId, accountId))
              .limit(1);
            clanTag = profile?.tag ?? undefined;
            membershipNumber = profile?.membershipNumber ?? undefined;
            skinSourceUrl = profile?.skinUrl ?? undefined;
            skinIsPublic = profile?.skinVisibility === "public";
            const isPrivateSkin =
              profile?.skinUrl?.startsWith("private-skins/") ?? false;
            deferredSkinImageUrl = isPrivateSkin
              ? (profile?.skinUrl ?? undefined)
              : undefined;
            skinUrl = isPrivateSkin
              ? undefined
              : (profile?.skinUrl ?? undefined);
            teamId = profile?.teamId ?? undefined;
            teamCode = profile?.teamCode ?? undefined;
          } catch (error) {
            process.stderr.write(
              `Player appearance lookup failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
            );
          }
        }
        if (!accountId && requestedSkinId) {
          try {
            const [publicSkin] = await db
              .select({
                imageUrl: skins.imageUrl,
                visibility: skins.visibility,
              })
              .from(skins)
              .where(
                and(
                  eq(skins.id, requestedSkinId),
                  eq(skins.isActive, true),
                  eq(skins.moderationStatus, "approved"),
                  eq(skins.visibility, "public"),
                ),
              )
              .limit(1);
            const publicImageUrl = publicSkin?.imageUrl;
            skinSourceUrl = publicImageUrl ?? undefined;
            skinIsPublic = publicSkin?.visibility === "public";
            const isPrivateSkin =
              publicImageUrl?.startsWith("private-skins/") ?? false;
            deferredSkinImageUrl = isPrivateSkin
              ? (publicImageUrl ?? undefined)
              : undefined;
            skinUrl = isPrivateSkin ? undefined : (publicImageUrl ?? undefined);
          } catch (error) {
            process.stderr.write(
              `Guest public skin lookup failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
            );
          }
        }
        await ensureMatchRecord(selectedRoom);
        const spawn = randomPlayerSpawn(selectedRoom, world);
        const createdPlayer = createPlayer(
          subject,
          verifiedPlayerName,
          spawn,
          accountId,
          clanTag,
          skinUrl,
          teamId,
          teamCode,
          skinSourceUrl,
          skinIsPublic,
        );
        createdPlayer.membershipNumber = membershipNumber;
        if (createdPlayer.cells[0]) {
          createdPlayer.cells[0].mass = selectedRoom.settings.startingMass;
        }
        if (accountId && selectedRoom.matchId) {
          const [adjustments] = await db
            .select({
              total: sql<number>`coalesce(sum(${gameScoreAdjustments.scoreDelta}), 0)`,
            })
            .from(gameScoreAdjustments)
            .where(
              and(
                eq(gameScoreAdjustments.matchId, selectedRoom.matchId),
                eq(gameScoreAdjustments.userId, accountId),
              ),
            );
          const bonusMass = Number(adjustments?.total ?? 0);
          if (bonusMass > 0 && createdPlayer.cells[0]) {
            createdPlayer.cells[0].mass += bonusMass;
          }
        }
        room = selectedRoom;
        player = createdPlayer;
        playerId = subject;
        world.players.set(subject, createdPlayer);
        trackPlayerSessionStart(selectedRoom, createdPlayer);
        selectedRoom.sockets.set(subject, socket);
        if (
          selectedRoom.id.startsWith("tournament-") &&
          selectedRoom.world.players.size === 2 &&
          !selectedRoom.tournamentStarted
        ) {
          selectedRoom.tournamentStarted = true;
          const startedAt = new Date();
          selectedRoom.matchStartedAt = startedAt;
          if (selectedRoom.matchId) {
            void db
              .update(matches)
              .set({ startedAt })
              .where(eq(matches.id, selectedRoom.matchId))
              .catch((error: unknown) =>
                process.stderr.write(
                  `Tournament timer update failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
                ),
              );
          }
        }
        authenticated = true;
        clearTimeout(authTimeout);
        send(socket, {
          type: "welcome",
          mode: "player",
          playerId: subject,
          roomId: ticketRoom,
          protocolVersion: PROTOCOL_VERSION,
          world: { width: world.width, height: world.height },
          tickRate: 30,
          clanTag: clanTag ?? null,
          teamId: teamId ?? null,
          teamCode: teamCode ?? null,
        });
        if (deferredSkinImageUrl) {
          const privateSkinSource = deferredSkinImageUrl;
          void signPrivateSkinImage(privateSkinSource).then((signedUrl) => {
            if (
              !signedUrl ||
              socket.readyState !== WebSocket.OPEN ||
              selectedRoom.sockets.get(subject) !== socket ||
              selectedRoom.world.players.get(subject) !== createdPlayer
            )
              return;
            createdPlayer.skinUrl = signedUrl;
          });
        }
      })();
      return;
    }

    if (isObserver && room) {
      if (data.type === "ping") {
        send(socket, { type: "pong", sentAt: data.sentAt, serverTime: now });
      } else {
        send(socket, {
          type: "observer:read-only",
          message: "İzleyici bağlantısı salt okunurdur.",
        });
      }
      return;
    }

    if (!player || !room || data.type === "auth") {
      socket.close(1008, "Invalid authenticated session");
      return;
    }

    if (data.type === "rename") {
      const nextName = data.name.normalize("NFKC").trim();
      if (!/^[\p{L}\p{N}_ .-]{1,24}$/u.test(nextName)) {
        send(socket, { type: "rename:error", message: "Oyuncu adı geçersiz." });
        return;
      }
      try {
        const nameKey = nextName.toLowerCase();
        const [ownership] = await db
          .select({
            ownerUserId: nameOwnerships.ownerUserId,
            reserved: nameOwnerships.reserved,
          })
          .from(nameOwnerships)
          .where(eq(nameOwnerships.nameKey, nameKey))
          .limit(1);
        if (
          ownership &&
          (ownership.reserved || ownership.ownerUserId !== player.accountId)
        ) {
          send(socket, {
            type: "rename:error",
            message: "Bu oyuncu adı başka bir hesaba ait.",
          });
          return;
        }
        const [profileOwner] = await db
          .select({ userId: playerProfiles.userId })
          .from(playerProfiles)
          .where(sql`lower(${playerProfiles.publicName}) = ${nameKey}`)
          .limit(1);
        if (profileOwner && profileOwner.userId !== player.accountId) {
          send(socket, {
            type: "rename:error",
            message: "Bu oyuncu adı başka bir hesaba ait.",
          });
          return;
        }
        player.name = nextName;
        send(socket, { type: "rename:success", name: nextName });
      } catch (error) {
        process.stderr.write(
          `In-session player rename failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
        );
        send(socket, {
          type: "rename:error",
          message: "Oyuncu adı şu anda doğrulanamadı.",
        });
      }
    } else if (data.type === "skin") {
      try {
        let nextSkinUrl: string | undefined;
        let nextSkinSourceUrl: string | undefined;
        let nextSkinIsPublic = false;
        if (data.skinId) {
          const skinAccess = player.accountId
            ? or(
                eq(skins.ownerUserId, player.accountId),
                eq(skins.visibility, "public"),
              )
            : eq(skins.visibility, "public");
          const [selectedSkin] = await db
            .select({
              imageUrl: skins.imageUrl,
              visibility: skins.visibility,
            })
            .from(skins)
            .where(
              and(
                eq(skins.id, data.skinId),
                eq(skins.isActive, true),
                eq(skins.moderationStatus, "approved"),
                skinAccess,
              ),
            )
            .limit(1);
          if (!selectedSkin) {
            send(socket, {
              type: "skin:error",
              message: "Bu skin artık kullanılamıyor.",
            });
            return;
          }
          nextSkinSourceUrl = selectedSkin.imageUrl;
          nextSkinIsPublic = selectedSkin.visibility === "public";
          nextSkinUrl = selectedSkin.imageUrl.startsWith("private-skins/")
            ? await signPrivateSkinImage(selectedSkin.imageUrl)
            : selectedSkin.imageUrl;
          if (!nextSkinUrl) {
            send(socket, {
              type: "skin:error",
              message: "Skin görseli oyun sunucusundan yüklenemedi.",
            });
            return;
          }
        }
        player.skinUrl = nextSkinUrl;
        player.skinSourceUrl = nextSkinSourceUrl;
        player.skinIsPublic = nextSkinIsPublic;
        send(socket, { type: "skin:success", skinId: data.skinId });
      } catch (error) {
        process.stderr.write(
          `In-session skin update failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
        );
        send(socket, {
          type: "skin:error",
          message: "Skin şu anda değiştirilemedi.",
        });
      }
    } else if (data.type === "input") {
      if (data.sequence <= lastSequence) return;
      lastSequence = data.sequence;
      player.target = { x: data.x, y: data.y };
    } else if (data.type === "split") {
      if (now - lastSplitAt < 180) return;
      lastSplitAt = now;
      splitPlayer(player);
    } else if (data.type === "eject") {
      if (now - lastEjectAt < 70) return;
      lastEjectAt = now;
      ejectMass(player, (food) => addFood(room!, food));
    } else if (data.type === "goldBoost") {
      const activePlayer = player;
      const activeRoom = room;
      if (!activePlayer.accountId) {
        send(socket, {
          type: "gold:error",
          message: "Gold kullanmak için giriş yapmalısın.",
        });
        return;
      }
      const lastBoostAt = goldBoostCooldown.get(activePlayer.id) ?? 0;
      if (now - lastBoostAt < 1_200) {
        send(socket, {
          type: "gold:error",
          message: "Gold güçlendirmesini çok sık kullanıyorsun.",
        });
        return;
      }
      goldBoostCooldown.set(activePlayer.id, now);
      const cost =
        data.tier === "small"
          ? activeRoom.settings.goldBoostSmallCost
          : activeRoom.settings.goldBoostLargeCost;
      const massGain =
        data.tier === "small"
          ? activeRoom.settings.goldBoostSmallMass
          : activeRoom.settings.goldBoostLargeMass;
      void (async () => {
        try {
          const result = await db.transaction(async (tx) => {
            await tx
              .insert(walletBalances)
              .values({ userId: activePlayer.accountId! })
              .onConflictDoNothing();
            const [wallet] = await tx
              .select()
              .from(walletBalances)
              .where(eq(walletBalances.userId, activePlayer.accountId!))
              .for("update")
              .limit(1);
            if (!wallet || wallet.gold < cost)
              return { error: "funds" as const, balance: wallet?.gold ?? 0 };
            const [updated] = await tx
              .update(walletBalances)
              .set({
                gold: sql`${walletBalances.gold} - ${cost}`,
                updatedAt: new Date(),
              })
              .where(
                and(
                  eq(walletBalances.userId, activePlayer.accountId!),
                  gte(walletBalances.gold, cost),
                ),
              )
              .returning({ gold: walletBalances.gold });
            if (!updated)
              return { error: "funds" as const, balance: wallet.gold };
            await tx.insert(walletLedger).values({
              userId: activePlayer.accountId!,
              actorUserId: activePlayer.accountId!,
              currency: "gold",
              entryType: "debit",
              amount: cost,
              balanceAfter: updated.gold,
              reason:
                data.tier === "small"
                  ? "Arena small mass boost"
                  : "Arena large mass boost",
              metadata: { roomId: activeRoom.id, massGain },
            });
            return { error: null as null, balance: updated.gold };
          });
          if (result.error) {
            goldBoostCooldown.delete(activePlayer.id);
            if (socket.readyState === WebSocket.OPEN) {
              send(socket, {
                type: "gold:error",
                message: "Yetersiz Gold bakiyesi.",
                balance: result.balance,
              });
            }
            return;
          }
          const largestCell = [...activePlayer.cells].sort(
            (a, b) => b.mass - a.mass,
          )[0];
          if (largestCell) largestCell.mass += massGain;
          rememberMatchParticipant(activeRoom, activePlayer);
          if (socket.readyState === WebSocket.OPEN) {
            send(socket, {
              type: "gold:balance",
              balance: result.balance,
              massGain,
            });
          }
        } catch (error) {
          goldBoostCooldown.delete(activePlayer.id);
          process.stderr.write(
            `Gold boost failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
          );
          if (socket.readyState === WebSocket.OPEN) {
            send(socket, {
              type: "gold:error",
              message: "Gold işlemi şu anda tamamlanamadı.",
            });
          }
        }
      })();
    } else if (data.type === "chat") {
      if (!runtimeSettings.chatEnabled) {
        send(socket, {
          type: "chat:error",
          message: "Sohbet geçici olarak devre dışı.",
        });
        return;
      }
      if (now - lastChatAt < 650) {
        send(socket, {
          type: "chat:error",
          message: "Sohbete çok hızlı mesaj gönderiyorsun.",
        });
        return;
      }
      lastChatAt = now;
      void (async () => {
        if (player?.accountId) {
          const [activeMute] = await db
            .select({ expiresAt: chatMutes.expiresAt })
            .from(chatMutes)
            .where(
              and(
                eq(chatMutes.userId, player.accountId),
                isNull(chatMutes.revokedAt),
                or(
                  isNull(chatMutes.expiresAt),
                  gt(chatMutes.expiresAt, new Date()),
                ),
              ),
            )
            .orderBy(desc(chatMutes.createdAt))
            .limit(1);
          if (activeMute) {
            const until = activeMute.expiresAt
              ? activeMute.expiresAt.toLocaleString("tr-TR")
              : "süresiz";
            send(socket, {
              type: "chat:error",
              message: "Sohbet yasağın var. Bitiş: " + until,
            });
            return;
          }
        }

        const message = data.message
          .replace(/[\u0000-\u001f\u007f]/g, " ")
          .replace(/\s+/g, " ")
          .trim()
          .slice(0, 200);
        if (!message || !player || !room) return;
        if (data.channel === "team" && !player.teamId) {
          send(socket, {
            type: "chat:error",
            message:
              "Takım sohbeti için takım koduyla bir takıma katılmalısın.",
          });
          return;
        }
        if (data.channel === "clan" && !player.clanTag) {
          send(socket, {
            type: "chat:error",
            message: "Klan sohbeti için bir klana katılmalısın.",
          });
          return;
        }
        const chatEvent = {
          type: "chat" as const,
          id: randomUUID(),
          channel: data.channel,
          sender: player.name,
          membershipNumber: player.membershipNumber ?? null,
          clanTag: player.clanTag ?? null,
          teamId: player.teamId ?? null,
          message,
          sentAt: now,
        };
        const chatRoomId = room.id;
        // Chat history did not exist in the previous schema. Persist new
        // authenticated-player messages so future reports can freeze evidence.
        if (player.accountId) {
          try {
            await db.insert(chatMessages).values({
              messageId: chatEvent.id,
              senderUserId: player.accountId,
              senderMembershipNumber: player.membershipNumber ?? null,
              senderName: player.name,
              channel: data.channel === "everyone" ? "general" : data.channel,
              roomId: chatRoomId,
              teamId: player.teamId ?? null,
              clanTag: player.clanTag ?? null,
              message,
              sentAt: new Date(now),
            });
          } catch (error) {
            process.stderr.write(
              `Chat history persistence failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
            );
          }
        }
        if (redisClient && redisReady) {
          void redisClient
            .publish(`agarz:room:${chatRoomId}:chat`, JSON.stringify(chatEvent))
            .catch((error: unknown) => {
              redisReady = false;
              process.stderr.write(
                `Redis chat publish failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
              );
              broadcastChat(chatRoomId, chatEvent);
            });
        } else {
          broadcastChat(chatRoomId, chatEvent);
        }
      })().catch((error: unknown) => {
        process.stderr.write(
          `Chat moderation check failed: ${error instanceof Error ? error.message : "unknown error"}\\n`,
        );
        send(socket, {
          type: "chat:error",
          message: "Sohbet yetkisi şu anda doğrulanamıyor.",
        });
      });
    } else if (data.type === "ping") {
      send(socket, { type: "pong", sentAt: data.sentAt, serverTime: now });
    }
  });

  socket.on("close", (code, reason) => removePlayer(code, reason));
  socket.on("error", () => removePlayer(1006, Buffer.from("socket error")));
});
const accountBanCheckInFlight = new Set<string>();
setInterval(() => {
  const socketsByAccount = new Map<string, WebSocket[]>();
  for (const room of rooms.values()) {
    for (const player of room.world.players.values()) {
      if (!player.accountId) continue;
      const socket = room.sockets.get(player.id);
      if (!socket || socket.readyState !== WebSocket.OPEN) continue;
      const current = socketsByAccount.get(player.accountId) ?? [];
      current.push(socket);
      socketsByAccount.set(player.accountId, current);
    }
  }

  for (const [accountId, sockets] of socketsByAccount) {
    if (accountBanCheckInFlight.has(accountId)) continue;
    accountBanCheckInFlight.add(accountId);
    void isAccountAllowedToPlay(accountId)
      .then((allowed) => {
        if (!allowed) {
          for (const socket of sockets)
            socket.close(4003, "Account is banned or suspended");
        }
      })
      .catch((error: unknown) => {
        process.stderr.write(
          `Account ban recheck failed: ${error instanceof Error ? error.message : "unknown error"}\n`,
        );
      })
      .finally(() => accountBanCheckInFlight.delete(accountId));
  }
}, 15_000);

void refreshRuntimeSettings();
setInterval(() => {
  void refreshRuntimeSettings();
}, 10_000);

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    if (
      now - room.matchStartedAt.getTime() >=
      room.settings.durationMinutes * 60_000
    ) {
      if (!room.matchEndingNotified) {
        room.matchEndingNotified = true;
        for (const socket of [
          ...room.sockets.values(),
          ...room.observers.values(),
        ])
          send(socket, { type: "match:ending" });
      }
      void persistMatchAndRotate(room);
    } else if (!room.matchId && !room.matchCreation) {
      void ensureMatchRecord(room);
    }
  }
}, 1_000);

const tickMs = 1_000 / 30;
let previous = performance.now();
setInterval(() => {
  const tickStartedAt = performance.now();
  try {
    const now = performance.now();
    const delta = Math.min(now - previous, 50);
    previous = now;

    for (const room of rooms.values()) {
      if (Date.now() < room.matchStartedAt.getTime()) continue;
      const matchExpired =
        Date.now() - room.matchStartedAt.getTime() >=
        room.settings.durationMinutes * 60_000;
      if (matchExpired || room.rotationInFlight) {
        if (matchExpired && !room.matchEndingNotified) {
          room.matchEndingNotified = true;
          for (const socket of [
            ...room.sockets.values(),
            ...room.observers.values(),
          ])
            send(socket, { type: "match:ending" });
          void persistMatchAndRotate(room);
        }
        continue;
      }
      const world = room.world;
      world.tick += 1;
      const safeZones = getRoomSafeZones(room);

      for (const player of world.players.values()) {
        if (
          !player.alive &&
          player.deadAt &&
          Date.now() - player.deadAt >= 2_500
        ) {
          const spawn = randomPlayerSpawn(room, world);
          const respawned = createPlayer(
            player.id,
            player.name,
            spawn,
            player.accountId,
            player.clanTag,
            player.skinUrl,
            player.teamId,
            player.teamCode,
          );
          if (respawned.cells[0]) {
            respawned.cells[0].mass = room.settings.startingMass;
          }
          player.cells = respawned.cells;
          player.target = spawn;
          player.alive = true;
          player.deadAt = undefined;
        }
        if (!player.alive) continue;
        movePlayer(player, delta, world);
        applySafeZoneDamage(
          player,
          safeZones,
          room.settings.safeZoneDamagePerSecond,
          delta,
        );
        if (!player.alive) continue;
        resolveCellMerging(player);
        rememberMatchParticipant(room, player);
      }

      moveEjectedFood(world, delta);
      resolveVirusFeeding(world);
      resolveFoodConsumption(world);
      resolvePlayerConsumption(world);
      resolveVirusCollisions(world);

      while (world.food.size < room.settings.foodTargetCount) {
        addFood(room, {
          position: randomPosition(world),
          mass: GAME_RULES.foodMass,
          color: "#70c1b3",
        });
      }
      while ((world.viruses?.size ?? 0) < room.settings.virusTargetCount) {
        addVirus(room, {
          position: randomPosition(world),
          mass: GAME_RULES.virusMass,
        });
      }

      if (world.tick % 30 === 0) void captureReplayFrame(room);
      if (Date.now() - room.lastRecordRefreshAt >= 15_000) {
        room.lastRecordRefreshAt = Date.now();
        void loadRoomHighlights(room);
      }
      if (world.tick % 2 !== 0) continue;
      const roomWinnerHistory = getRoomWinnerHistory(lastFfaWinners, room.id);
      const snapshot = {
        type: "snapshot",
        tick: world.tick,
        roomId: room.id,
        matchId: room.matchId,
        world: { width: world.width, height: world.height },
        lastWinner: roomWinnerHistory.lastWinner,
        roomRecord: room.roomRecord,
        safeZones,
        lastWinners: roomWinnerHistory.lastWinners,
        startsInSeconds: Math.max(
          0,
          Math.ceil((room.matchStartedAt.getTime() - Date.now()) / 1_000),
        ),
        remainingSeconds: Math.max(
          0,
          Math.ceil(
            (room.matchStartedAt.getTime() +
              room.settings.durationMinutes * 60_000 -
              Date.now()) /
              1_000,
          ),
        ),
        winnerRewardGold: room.settings.winnerRewardGold,
        observerCount: room.observers.size,
        virusCount: world.viruses?.size ?? 0,
        players: [...world.players.values()].map((current: Player) => ({
          id: current.id,
          name: current.name,
          accountId: current.accountId ?? null,
          membershipNumber: current.membershipNumber ?? null,
          clanTag: current.clanTag ?? null,
          teamId: current.teamId ?? null,
          teamCode: current.teamCode ?? null,
          skinUrl: current.skinUrl ?? null,
          connected:
            room.sockets.get(current.id)?.readyState === WebSocket.OPEN,
          cells: current.cells.map((cell) => ({
            id: cell.id,
            x: cell.position.x,
            y: cell.position.y,
            mass: cell.mass,
          })),
        })),
        food: [...world.food.values()].map((food) => ({
          id: food.id,
          x: food.position.x,
          y: food.position.y,
          mass: food.mass,
          color: food.color,
        })),
        viruses: [...(world.viruses?.values() ?? [])].map((virus) => ({
          id: virus.id,
          x: virus.position.x,
          y: virus.position.y,
          mass: virus.mass,
        })),
      };
      for (const socket of room.sockets.values()) send(socket, snapshot);
      for (const socket of room.observers.values()) send(socket, snapshot);
    }
  } finally {
    tickDurationSamplesMs.push(
      Number((performance.now() - tickStartedAt).toFixed(2)),
    );
    if (tickDurationSamplesMs.length > 900) tickDurationSamplesMs.shift();
  }
}, tickMs);

server.listen(port, () => {
  process.stdout.write(`AGARZ game server listening on :${port}\n`);
});

async function shutdown(): Promise<void> {
  for (const room of rooms.values()) {
    for (const player of room.world.players.values())
      trackPlayerSessionEnd(room, player);
    for (const socket of room.sockets.values())
      socket.close(1001, "Server shutting down");
    for (const socket of room.observers.values())
      socket.close(1001, "Server shutting down");
  }
  if (roomLeaseTimer) clearInterval(roomLeaseTimer);
  await Promise.all(
    [...rooms.values()].map((room) =>
      abandonRoom(room, "Game server is shutting down"),
    ),
  );
  await releaseRoomLeases();
  if (redisSubscriber?.isOpen)
    await redisSubscriber.quit().catch(() => undefined);
  if (redisClient?.isOpen) await redisClient.quit().catch(() => undefined);
  server.close(() => process.exit(0));
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
