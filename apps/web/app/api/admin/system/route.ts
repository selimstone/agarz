import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, appSettings } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";
import {
  callGameServerAdmin,
  getGameServerAdminUrls,
  hasGameServerAdminToken,
} from "@/lib/game-server-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roomSchema = z
  .object({
    enabled: z.boolean(),
    durationMinutes: z.number().int().min(1).max(180),
    maxPlayers: z.number().int().min(2).max(200),
    startingMass: z.number().int().min(10).max(10_000),
    foodTargetCount: z.number().int().min(100).max(10_000),
    virusTargetCount: z.number().int().min(0).max(500),
    goldBoostSmallCost: z.number().int().min(1).max(100_000),
    goldBoostSmallMass: z.number().int().min(1).max(100_000),
    goldBoostLargeCost: z.number().int().min(1).max(1_000_000),
    goldBoostLargeMass: z.number().int().min(1).max(1_000_000),
    winnerRewardGold: z.number().int().min(0).max(1_000_000),
    safeZoneEnabled: z.boolean(),
    safeZoneCount: z.number().int().min(1).max(4),
    safeZoneStartDelaySeconds: z.number().int().min(0).max(3_600),
    safeZoneShrinkIntervalSeconds: z.number().int().min(10).max(3_600),
    safeZoneShrinkFactor: z.number().min(0.5).max(0.99),
    safeZoneMinimumRadius: z.number().int().min(100).max(5_000),
    safeZoneDamagePerSecond: z.number().min(0).max(1_000),
  })
  .strict();

const baseRoomIds = [
  "ffa-1",
  "ffa-2",
  "ffa-3",
  "ffa-4",
  "ffa-5",
  "ffa-6",
  "safe-zone-1",
  "safe-zone-2",
] as const;
const roomMapSchema = z
  .record(z.string(), roomSchema)
  .refine(
    (rooms) =>
      Object.keys(rooms).length >= 1 &&
      Object.keys(rooms).length <= 100 &&
      Object.keys(rooms).every((roomId) =>
        /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/.test(roomId),
      ),
    "En az bir ve en fazla 100 geçerli oyun odası tanımlanmalı.",
  );

const globalSettingsSchema = z
  .object({
    maintenanceMode: z.boolean(),
    chatEnabled: z.boolean(),
    ffaEnabled: z.boolean(),
    maxPlayersPerRoom: z.number().int().min(2).max(100),
    matchDurationMinutes: z.number().int().min(5).max(120),
  })
  .strict();

const globalDefaults: z.infer<typeof globalSettingsSchema> = {
  maintenanceMode: false,
  chatEnabled: true,
  ffaEnabled: true,
  maxPlayersPerRoom: 100,
  matchDurationMinutes: 10,
};

const updateSchema = z
  .object({
    rooms: roomMapSchema,
    globalSettings: globalSettingsSchema.optional(),
  })
  .strict();

type RoomSettings = z.infer<typeof roomSchema>;
type GlobalSettings = z.infer<typeof globalSettingsSchema>;

function defaults(roomId: string): RoomSettings {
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
    safeZoneEnabled: roomId.startsWith("safe-zone-"),
    safeZoneCount: 1,
    safeZoneStartDelaySeconds: 60,
    safeZoneShrinkIntervalSeconds: 90,
    safeZoneShrinkFactor: 0.82,
    safeZoneMinimumRadius: 600,
    safeZoneDamagePerSecond: 0,
  };
}

function normalizeGlobalSettings(
  value: Record<string, unknown> | undefined,
): GlobalSettings {
  const parsed = globalSettingsSchema.safeParse(value ?? {});
  return parsed.success ? parsed.data : globalDefaults;
}

function normalizeSettings(value: Record<string, unknown> | undefined) {
  const raw = value?.rooms;
  const source =
    raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
  const hasStoredRoomMap = Boolean(
    raw && typeof raw === "object" && !Array.isArray(raw),
  );
  const roomIds = (hasStoredRoomMap
    ? Object.keys(source).filter((roomId) =>
        /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/.test(roomId),
      )
    : [...baseRoomIds]
  ).slice(0, 100);
  return Object.fromEntries(
    roomIds.map((roomId) => {
      const candidate = source[roomId];
      const mergedCandidate =
        candidate && typeof candidate === "object"
          ? { ...defaults(roomId), ...(candidate as Record<string, unknown>) }
          : defaults(roomId);
      const parsed = roomSchema.safeParse(mergedCandidate);
      return [
        roomId,
        {
          ...(parsed.success ? parsed.data : defaults(roomId)),
          safeZoneEnabled: roomId.startsWith("safe-zone-"),
        },
      ];
    }),
  ) as z.infer<typeof roomMapSchema>;
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  try {
    const [settingsRow, globalRow] = await Promise.all([
      db
        .select({ value: appSettings.value, updatedAt: appSettings.updatedAt })
        .from(appSettings)
        .where(eq(appSettings.key, "game_system"))
        .limit(1)
        .then((rows) => rows[0]),
      db
        .select({ value: appSettings.value, updatedAt: appSettings.updatedAt })
        .from(appSettings)
        .where(eq(appSettings.key, "game"))
        .limit(1)
        .then((rows) => rows[0]),
    ]);
    const rooms = normalizeSettings(settingsRow?.value);
    const globalSettings = normalizeGlobalSettings(globalRow?.value);
    const urls = getGameServerAdminUrls();
    const results = await Promise.all(
      urls.map((url) =>
        callGameServerAdmin<Record<string, unknown>>(url, "/admin/state"),
      ),
    );
    const servers = results.map((result) => ({
      url: result.url,
      ok: result.ok,
      status: result.ok
        ? ((result.data?.status as string) ?? "online")
        : "offline",
      instanceId:
        typeof result.data?.instanceId === "string"
          ? result.data.instanceId
          : null,
      ownedRooms: Array.isArray(result.data?.ownedRooms)
        ? result.data.ownedRooms
        : [],
      rooms: Array.isArray(result.data?.rooms) ? result.data.rooms : [],
      error: result.error ?? null,
    }));

    return NextResponse.json(
      {
        rooms,
        globalSettings,
        globalUpdatedAt: globalRow?.updatedAt ?? null,
        servers,
        serverAdminConfigured: hasGameServerAdminToken(),
        configuredServers: urls.length,
        updatedAt: settingsRow?.updatedAt ?? null,
        permissions: {
          canEdit: access.roles.some(
            (role) => role === "owner" || role === "administrator",
          ),
        },
        checkedAt: new Date().toISOString(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("FFA system overview failed", error);
    return NextResponse.json(
      { error: "FFA sistem bilgileri alınamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const parsed = updateSchema.safeParse(await readJsonBody(request, 32_768));
  if (!parsed.success)
    return NextResponse.json(
      { error: "FFA oda ayarları geçersiz. Değerleri kontrol et." },
      { status: 400 },
    );

  try {
    const [currentRoomRow] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "game_system"))
      .limit(1);
    const currentRoomValue =
      currentRoomRow?.value && typeof currentRoomRow.value === "object"
        ? (currentRoomRow.value as Record<string, unknown>)
        : {};
    const hasCurrentRoomMap = Boolean(
      currentRoomValue.rooms &&
        typeof currentRoomValue.rooms === "object" &&
        !Array.isArray(currentRoomValue.rooms),
    );
    const currentRooms =
      hasCurrentRoomMap && currentRoomValue.rooms
        ? (currentRoomValue.rooms as Record<string, unknown>)
        : {};
    const previousRoomIds = hasCurrentRoomMap
      ? Object.keys(currentRooms)
      : [...baseRoomIds];
    const removedRooms = previousRoomIds.filter(
      (roomId) =>
        /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/.test(roomId) &&
        !(roomId in parsed.data.rooms),
    );
    if (removedRooms.length) {
      const serverUrls = getGameServerAdminUrls();
      if (!hasGameServerAdminToken() || serverUrls.length === 0)
        return NextResponse.json(
          {
            error:
              "Oda silinmeden önce canlı sunucu durumu doğrulanmalı.",
          },
          { status: 409 },
        );
      const liveStates = await Promise.all(
        serverUrls.map((url) =>
          callGameServerAdmin<Record<string, unknown>>(url, "/admin/state"),
        ),
      );
      if (liveStates.some((state) => !state.ok))
        return NextResponse.json(
          {
            error:
              "Oda silinemedi: tüm oyun sunucularının durumu doğrulanamadı.",
          },
          { status: 503 },
        );
      for (const roomId of removedRooms) {
        const liveRoom = liveStates
          .flatMap((state) =>
            Array.isArray(state.data?.rooms)
              ? (state.data.rooms as Array<Record<string, unknown>>)
              : [],
          )
          .find((room) => room.roomId === roomId);
        const players = Array.isArray(liveRoom?.players)
          ? liveRoom.players
          : [];
        const observers =
          typeof liveRoom?.observers === "number" ? liveRoom.observers : 0;
        if (players.length > 0 || observers > 0) {
          return NextResponse.json(
            {
              error:
                roomId.toUpperCase() +
                " odasında oyuncu veya izleyici var; oda silinemez.",
            },
            { status: 409 },
          );
        }
      }
    }
    const saved = await db.transaction(async (tx) => {
      const [beforeRooms, beforeGlobal] = await Promise.all([
        tx
          .select({ value: appSettings.value })
          .from(appSettings)
          .where(eq(appSettings.key, "game_system"))
          .for("update")
          .limit(1)
          .then((rows) => rows[0]),
        tx
          .select({ value: appSettings.value })
          .from(appSettings)
          .where(eq(appSettings.key, "game"))
          .for("update")
          .limit(1)
          .then((rows) => rows[0]),
      ]);
      const previousValue =
        beforeRooms?.value && typeof beforeRooms.value === "object"
          ? (beforeRooms.value as Record<string, unknown>)
          : {};
      const previousRooms =
        previousValue.rooms && typeof previousValue.rooms === "object"
          ? (previousValue.rooms as Record<string, unknown>)
          : {};
      const mergedRooms: Record<string, unknown> = {};
      for (const [roomId, roomSettings] of Object.entries(parsed.data.rooms)) {
        const previousRoom = previousRooms[roomId];
        mergedRooms[roomId] = {
          ...(previousRoom && typeof previousRoom === "object"
            ? (previousRoom as Record<string, unknown>)
            : {}),
          ...roomSettings,
          safeZoneEnabled: roomId.startsWith("safe-zone-"),
        };
      }
      const roomValue = { ...previousValue, rooms: mergedRooms };
      const [afterRooms] = await tx
        .insert(appSettings)
        .values({
          key: "game_system",
          value: roomValue,
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: roomValue,
            updatedByUserId: access.user.id,
            updatedAt: new Date(),
          },
        })
        .returning({
          value: appSettings.value,
          updatedAt: appSettings.updatedAt,
        });

      let afterGlobal = beforeGlobal
        ? {
            value: beforeGlobal.value,
            updatedAt: new Date(),
          }
        : null;
      if (parsed.data.globalSettings) {
        afterGlobal =
          (
            await tx
              .insert(appSettings)
              .values({
                key: "game",
                value: parsed.data.globalSettings,
                updatedByUserId: access.user.id,
              })
              .onConflictDoUpdate({
                target: appSettings.key,
                set: {
                  value: parsed.data.globalSettings,
                  updatedByUserId: access.user.id,
                  updatedAt: new Date(),
                },
              })
              .returning({
                value: appSettings.value,
                updatedAt: appSettings.updatedAt,
              })
          )[0] ?? null;
      }

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "game.ffa.settings.updated",
        targetType: "game_system",
        targetId: "all-ffa-rooms",
        reason: "FFA oda ayarları admin/system üzerinden güncellendi.",
        beforeState: beforeRooms?.value ?? {
          rooms: normalizeSettings(undefined),
        },
        afterState: roomValue,
      });
      if (parsed.data.globalSettings) {
        await tx.insert(adminAuditLog).values({
          actorUserId: access.user.id,
          action: "game.global_settings.updated",
          targetType: "settings",
          targetId: "game",
          reason:
            "Genel oyun çalışma ayarları FFA System üzerinden güncellendi.",
          beforeState: beforeGlobal?.value ?? globalDefaults,
          afterState: parsed.data.globalSettings,
        });
      }
      return {
        rooms: afterRooms,
        global: afterGlobal,
      };
    });

    const urls = getGameServerAdminUrls();
    const reloadResults = await Promise.all(
      urls.map((url) =>
        callGameServerAdmin<Record<string, unknown>>(url, "/admin/reload", {
          method: "POST",
          body: {},
        }),
      ),
    );
    const reloaded = reloadResults.some((result) => result.ok);

    return NextResponse.json(
      {
        success: true,
        rooms: normalizeSettings(saved.rooms?.value),
        globalSettings: normalizeGlobalSettings(saved.global?.value),
        updatedAt: saved.rooms?.updatedAt ?? new Date(),
        globalUpdatedAt: saved.global?.updatedAt ?? null,
        runtimeReloaded: reloaded,
        reloadResults: reloadResults.map((result) => ({
          url: result.url,
          ok: result.ok,
          error: result.error ?? null,
        })),
        message: reloaded
          ? "Ayarlar kaydedildi ve bağlı FFA sunucularına iletildi."
          : "Ayarlar Supabase'e kaydedildi. Sunucu admin token/adresi yapılandırılınca runtime yenilenir; oyun sunucusu ayrıca 10 saniyede bir ayarları okur.",
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("FFA system settings update failed", error);
    return NextResponse.json(
      { error: "FFA ayarları kaydedilemedi." },
      { status: 503 },
    );
  }
}
