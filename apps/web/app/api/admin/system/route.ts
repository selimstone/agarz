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
  })
  .strict();

const roomMapSchema = z
  .object({
    "ffa-1": roomSchema,
    "ffa-2": roomSchema,
    "ffa-3": roomSchema,
    "ffa-4": roomSchema,
    "ffa-5": roomSchema,
  })
  .strict();

const updateSchema = z.object({ rooms: roomMapSchema }).strict();

type RoomSettings = z.infer<typeof roomSchema>;

function defaults(roomId: string): RoomSettings {
  return {
    enabled: true,
    durationMinutes:
      roomId === "ffa-1" || roomId === "ffa-2" ? 30 : 10,
    maxPlayers: 100,
    startingMass: 30,
    foodTargetCount: 1_450,
    virusTargetCount: 42,
    goldBoostSmallCost: 10,
    goldBoostSmallMass: 50,
    goldBoostLargeCost: 100,
    goldBoostLargeMass: 250,
  };
}

function normalizeSettings(value: Record<string, unknown> | undefined) {
  const raw = value?.rooms;
  const source =
    raw && typeof raw === "object"
      ? (raw as Record<string, unknown>)
      : {};
  return Object.fromEntries(
    (["ffa-1", "ffa-2", "ffa-3", "ffa-4", "ffa-5"] as const).map(
      (roomId) => {
        const candidate = source[roomId];
        const parsed = roomSchema.safeParse(candidate);
        return [roomId, parsed.success ? parsed.data : defaults(roomId)];
      },
    ),
  ) as z.infer<typeof roomMapSchema>;
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "auditor",
  ]);
  if (!access.ok) return access.response;

  try {
    const [settingsRow] = await db
      .select({ value: appSettings.value, updatedAt: appSettings.updatedAt })
      .from(appSettings)
      .where(eq(appSettings.key, "game_system"))
      .limit(1);
    const rooms = normalizeSettings(settingsRow?.value);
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
        ? (result.data?.status as string) ?? "online"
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
    const saved = await db.transaction(async (tx) => {
      const [before] = await tx
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, "game_system"))
        .for("update")
        .limit(1);
      const value = { rooms: parsed.data.rooms };
      const [after] = await tx
        .insert(appSettings)
        .values({
          key: "game_system",
          value,
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value,
            updatedByUserId: access.user.id,
            updatedAt: new Date(),
          },
        })
        .returning({ value: appSettings.value, updatedAt: appSettings.updatedAt });

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "game.ffa.settings.updated",
        targetType: "game_system",
        targetId: "all-ffa-rooms",
        reason: "FFA oda ayarları admin/system üzerinden güncellendi.",
        beforeState: before?.value ?? { rooms: normalizeSettings(undefined) },
        afterState: value,
      });
      return after;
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
        rooms: normalizeSettings(saved?.value),
        updatedAt: saved?.updatedAt ?? new Date(),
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
