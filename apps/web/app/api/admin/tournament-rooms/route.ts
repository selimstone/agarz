import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  appSettings,
  gameAnnouncements,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";
import { completeExpiredTournamentRooms } from "@/lib/tournament-announcement-lifecycle";
import {
  callGameServerAdmin,
  getGameServerAdminUrls,
  hasGameServerAdminToken,
} from "@/lib/game-server-admin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const SETTINGS_KEY = "tournament_rooms";
const DEFAULT_ROOMS = [
  { id: "tournament-1", name: "Turnuva 1" },
  { id: "tournament-2", name: "Turnuva 2" },
] as const;

type TournamentRoomStatus = "inactive" | "running" | "closed" | "completed";
type TournamentRoom = {
  id: string;
  name: string;
  status: TournamentRoomStatus;
  durationMinutes: number;
  entryLockSeconds: number;
  maxPlayers: number;
  startedAt: string | null;
  endsAt: string | null;
  announcementId: string | null;
  createdAt: string;
};

type RoomMap = Record<string, TournamentRoom>;

function isRoomId(value: string): boolean {
  return /^tournament-[1-9]\d*$/.test(value);
}

function asRoomMap(value: unknown): RoomMap {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value as Record<string, unknown>;
  const result: RoomMap = {};
  for (const [id, raw] of Object.entries(source)) {
    if (!isRoomId(id) || !raw || typeof raw !== "object" || Array.isArray(raw))
      continue;
    const item = raw as Record<string, unknown>;
    const status: TournamentRoomStatus =
      item.status === "running" ||
      item.status === "closed" ||
      item.status === "completed"
        ? item.status
        : "inactive";
    result[id] = {
      id,
      name:
        typeof item.name === "string" && item.name.trim()
          ? item.name.trim().slice(0, 80)
          : id.replace("tournament-", "Turnuva "),
      status,
      durationMinutes:
        typeof item.durationMinutes === "number"
          ? Math.max(1, Math.min(180, Math.floor(item.durationMinutes)))
          : 30,
      entryLockSeconds:
        typeof item.entryLockSeconds === "number"
          ? Math.max(0, Math.min(3_600, Math.floor(item.entryLockSeconds)))
          : 90,
      maxPlayers:
        typeof item.maxPlayers === "number"
          ? Math.max(2, Math.min(200, Math.floor(item.maxPlayers)))
          : 100,
      startedAt: typeof item.startedAt === "string" ? item.startedAt : null,
      endsAt: typeof item.endsAt === "string" ? item.endsAt : null,
      announcementId:
        typeof item.announcementId === "string" ? item.announcementId : null,
      createdAt:
        typeof item.createdAt === "string"
          ? item.createdAt
          : new Date(0).toISOString(),
    };
  }
  return result;
}

async function ensureDefaults(): Promise<RoomMap> {
  return db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('agarz:tournament-rooms:v1'))`,
    );
    const [row] = await tx
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, SETTINGS_KEY))
      .for("update")
      .limit(1);
    if (row) return asRoomMap(row.value?.rooms);

    const now = new Date().toISOString();
    const rooms: RoomMap = Object.fromEntries(
      DEFAULT_ROOMS.map(({ id, name }) => [
        id,
        {
          id,
          name,
          status: "inactive" as const,
          durationMinutes: 30,
          entryLockSeconds: 90,
          maxPlayers: 100,
          startedAt: null,
          endsAt: null,
          announcementId: null,
          createdAt: now,
        },
      ]),
    );
    await tx.insert(appSettings).values({
      key: SETTINGS_KEY,
      value: { rooms },
    });
    return rooms;
  });
}

async function reloadGameServers() {
  const urls = getGameServerAdminUrls();
  if (!urls.length || !hasGameServerAdminToken())
    return {
      configured: false,
      results: [] as Array<{ url: string; ok: boolean; error?: string }>,
    };
  const results = await Promise.all(
    urls.map(async (url) => {
      const result = await callGameServerAdmin<{ success?: boolean }>(
        url,
        "/admin/reload",
        { method: "POST", body: {} },
      );
      return {
        url,
        ok: result.ok,
        ...(result.error ? { error: result.error } : {}),
      };
    }),
  );
  return { configured: true, results };
}

async function liveRoomCountsForRooms(roomIds: string[]) {
  const urls = getGameServerAdminUrls();
  if (!urls.length || !hasGameServerAdminToken())
    return {
      known: false,
      byRoom: new Map<string, { players: number; observers: number }>(),
    };
  const states = await Promise.all(
    urls.map((url) =>
      callGameServerAdmin<{
        rooms?: Array<{
          roomId: string;
          players?: unknown[];
          observers?: number;
        }>;
      }>(url, "/admin/state"),
    ),
  );
  if (states.some((state) => !state.ok || !state.data))
    return {
      known: false,
      byRoom: new Map<string, { players: number; observers: number }>(),
    };
  const requested = new Set(roomIds);
  const byRoom = new Map<string, { players: number; observers: number }>();
  for (const state of states) {
    for (const item of state.data?.rooms ?? []) {
      if (!requested.has(item.roomId)) continue;
      const current = byRoom.get(item.roomId) ?? { players: 0, observers: 0 };
      current.players += Array.isArray(item.players) ? item.players.length : 0;
      current.observers +=
        typeof item.observers === "number" ? item.observers : 0;
      byRoom.set(item.roomId, current);
    }
  }
  return { known: true, byRoom };
}

async function liveRoomCounts(roomId: string) {
  const counts = await liveRoomCountsForRooms([roomId]);
  const room = counts.byRoom.get(roomId);
  return {
    known: counts.known,
    players: counts.known ? (room?.players ?? 0) : null,
    observers: counts.known ? (room?.observers ?? 0) : null,
  };
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  try {
    await completeExpiredTournamentRooms();
    const seeded = await ensureDefaults();
    const liveCounts = await liveRoomCountsForRooms(Object.keys(seeded));
    const countByRoom = liveCounts.byRoom;
    const now = Date.now();
    const rooms = Object.values(seeded)
      .map((room) => {
        const counts = countByRoom.get(room.id);
        const expired =
          room.status === "running" &&
          room.endsAt !== null &&
          Date.parse(room.endsAt) <= now;
        return {
          ...room,
          status: expired ? "completed" : room.status,
          remainingSeconds:
            room.status === "running" && room.endsAt
              ? Math.max(0, Math.ceil((Date.parse(room.endsAt) - now) / 1_000))
              : null,
          playerCount: liveCounts.known ? (counts?.players ?? 0) : null,
          observerCount: liveCounts.known ? (counts?.observers ?? 0) : null,
          liveCountsKnown: liveCounts.known,
        };
      })
      .sort((a, b) => a.id.localeCompare(b.id, undefined, { numeric: true }));
    return NextResponse.json(
      { rooms, serverAdminConfigured: hasGameServerAdminToken() },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Tournament room list failed", error);
    return NextResponse.json(
      { error: "Turnuva odaları alınamadı." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;
  const parsed = z
    .object({ name: z.string().trim().min(2).max(80).optional() })
    .strict()
    .safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Turnuva odası adı geçersiz." },
      { status: 400 },
    );

  try {
    await ensureDefaults();
    const result = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('agarz:tournament-rooms:v1'))`,
      );
      const [row] = await tx
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, SETTINGS_KEY))
        .for("update")
        .limit(1);
      const rooms = asRoomMap(row?.value?.rooms);
      const nextNumber =
        Object.keys(rooms).reduce((max, id) => {
          const value = Number(id.slice("tournament-".length));
          return Number.isSafeInteger(value) ? Math.max(max, value) : max;
        }, 0) + 1;
      if (!Number.isSafeInteger(nextNumber))
        throw new Error("Yeni turnuva odası numarası oluşturulamadı.");
      const id = "tournament-" + nextNumber;
      const room: TournamentRoom = {
        id,
        name: parsed.data.name || "Turnuva " + nextNumber,
        status: "inactive",
        durationMinutes: 30,
        entryLockSeconds: 90,
        maxPlayers: 100,
        startedAt: null,
        endsAt: null,
        announcementId: null,
        createdAt: new Date().toISOString(),
      };
      const next = { ...rooms, [id]: room };
      await tx
        .insert(appSettings)
        .values({
          key: SETTINGS_KEY,
          value: { rooms: next },
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: { rooms: next },
            updatedByUserId: access.user.id,
            updatedAt: new Date(),
          },
        });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "tournament_room.created",
        targetType: "tournament_room",
        targetId: id,
        reason: "Yeni turnuva odası oluşturuldu.",
        afterState: room,
      });
      return { room };
    });
    const reload = await reloadGameServers();
    return NextResponse.json(
      {
        success: true,
        room: result.room,
        message: reload.configured
          ? "Oda oluşturuldu; oyun sunucuları yenilendi."
          : "Oda kaydedildi; oyun sunucusu ayarları 10 saniye içinde okuyacak.",
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Tournament room creation failed", error);
    return NextResponse.json(
      { error: "Turnuva odası oluşturulamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;
  const schema = z
    .discriminatedUnion("action", [
      z
        .object({
          action: z.literal("update"),
          roomId: z.string().regex(/^tournament-[1-9]\d*$/),
          name: z.string().trim().min(2).max(80),
          durationMinutes: z.number().int().min(1).max(180),
          entryLockSeconds: z.number().int().min(0).max(3_600),
        })
        .strict(),
      z
        .object({
          action: z.literal("start"),
          roomId: z.string().regex(/^tournament-[1-9]\d*$/),
          publishAnnouncement: z.boolean(),
          announcementTitle: z.string().trim().max(120).optional(),
          announcementMessage: z.string().trim().max(2_000).optional(),
        })
        .strict(),
      z
        .object({
          action: z.literal("close"),
          roomId: z.string().regex(/^tournament-[1-9]\d*$/),
        })
        .strict(),
    ])
    .superRefine((value, context) => {
      if (
        value.action === "update" &&
        value.entryLockSeconds > value.durationMinutes * 60
      ) {
        context.addIssue({
          code: "custom",
          path: ["entryLockSeconds"],
          message: "Giriş kilidi turnuva süresinden uzun olamaz.",
        });
      }
    });
  const parsed = schema.safeParse(await readJsonBody(request, 8_192));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Turnuva odası işlemi geçersiz." },
      { status: 400 },
    );
  if (
    parsed.data.action === "start" &&
    parsed.data.publishAnnouncement &&
    ((parsed.data.announcementTitle?.length ?? 0) < 3 ||
      (parsed.data.announcementMessage?.length ?? 0) < 3)
  )
    return NextResponse.json(
      { error: "Duyuru başlığı ve metni en az 3 karakter olmalı." },
      { status: 400 },
    );

  try {
    const saved = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('agarz:tournament-rooms:v1'))`,
      );
      const [row] = await tx
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, SETTINGS_KEY))
        .for("update")
        .limit(1);
      if (!row) return { error: "not-found" as const };
      const rooms = asRoomMap(row.value?.rooms);
      const before = rooms[parsed.data.roomId];
      if (!before) return { error: "not-found" as const };
      const now = new Date();
      let nextRoom: TournamentRoom = { ...before };
      let announcementId = before.announcementId;

      if (parsed.data.action === "update") {
        nextRoom = {
          ...before,
          name: parsed.data.name,
          durationMinutes: parsed.data.durationMinutes,
          entryLockSeconds: parsed.data.entryLockSeconds,
        };
        if (
          before.status === "running" &&
          before.startedAt &&
          before.endsAt &&
          Date.parse(before.endsAt) > now.getTime()
        ) {
          nextRoom.endsAt = new Date(
            Date.parse(before.startedAt) + parsed.data.durationMinutes * 60_000,
          ).toISOString();
          if (announcementId) {
            await tx
              .update(gameAnnouncements)
              .set({ endsAt: new Date(nextRoom.endsAt), updatedAt: now })
              .where(eq(gameAnnouncements.id, announcementId));
          }
        } else if (before.status === "running") {
          nextRoom.status = "completed";
          if (announcementId) {
            await tx
              .update(gameAnnouncements)
              .set({ endsAt: now, isPublished: false, updatedAt: now })
              .where(eq(gameAnnouncements.id, announcementId));
            nextRoom.announcementId = null;
          }
        }
      } else if (parsed.data.action === "start") {
        if (
          before.status === "running" &&
          before.endsAt &&
          Date.parse(before.endsAt) > now.getTime()
        )
          return { error: "already-running" as const };
        if (announcementId) {
          await tx
            .update(gameAnnouncements)
            .set({ endsAt: now, isPublished: false, updatedAt: now })
            .where(eq(gameAnnouncements.id, announcementId));
          announcementId = null;
        }
        const endsAt = new Date(
          now.getTime() + before.durationMinutes * 60_000,
        );
        if (parsed.data.publishAnnouncement) {
          const [announcement] = await tx
            .insert(gameAnnouncements)
            .values({
              title: parsed.data.announcementTitle!.trim(),
              message: parsed.data.announcementMessage!.trim(),
              isPublished: true,
              startsAt: now,
              endsAt,
              createdByUserId: access.user.id,
            })
            .returning({ id: gameAnnouncements.id });
          if (!announcement)
            throw new Error("Tournament announcement was not created");
          announcementId = announcement.id;
        }
        nextRoom = {
          ...before,
          status: "running",
          startedAt: now.toISOString(),
          endsAt: endsAt.toISOString(),
          announcementId,
        };
      } else {
        if (announcementId) {
          await tx
            .update(gameAnnouncements)
            .set({ endsAt: now, isPublished: false, updatedAt: now })
            .where(eq(gameAnnouncements.id, announcementId));
        }
        nextRoom = {
          ...before,
          status: "closed",
          endsAt: now.toISOString(),
          announcementId: null,
        };
      }

      const next = { ...rooms, [before.id]: nextRoom };
      await tx
        .insert(appSettings)
        .values({
          key: SETTINGS_KEY,
          value: { rooms: next },
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: { rooms: next },
            updatedByUserId: access.user.id,
            updatedAt: now,
          },
        });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "tournament_room." + parsed.data.action,
        targetType: "tournament_room",
        targetId: before.id,
        reason: "Turnuva odası " + parsed.data.action + " işlemi.",
        beforeState: before,
        afterState: nextRoom,
      });
      return { error: null, room: nextRoom };
    });

    if (saved.error === "not-found")
      return NextResponse.json(
        { error: "Turnuva odası bulunamadı." },
        { status: 404 },
      );
    if (saved.error === "already-running")
      return NextResponse.json(
        { error: "Bu turnuva zaten çalışıyor." },
        { status: 409 },
      );

    const reload = await reloadGameServers();
    let serverAction: { ok: boolean; error?: string } | null = null;
    if (parsed.data.action === "start" && reload.configured) {
      const urls = getGameServerAdminUrls();
      const states = await Promise.all(
        urls.map((url) =>
          callGameServerAdmin<{ rooms?: Array<{ roomId: string }> }>(
            url,
            "/admin/state",
          ),
        ),
      );
      const ownerIndex = states.findIndex(
        (state) =>
          state.ok &&
          state.data?.rooms?.some((room) => room.roomId === parsed.data.roomId),
      );
      if (ownerIndex >= 0) {
        const started = await callGameServerAdmin(
          urls[ownerIndex]!,
          "/admin/room-action",
          {
            method: "POST",
            body: {
              roomId: parsed.data.roomId,
              action: "start",
              actorUserId: access.user.id,
              reason: "Turnuva odası admin panelinden başlatıldı.",
            },
          },
        );
        serverAction = {
          ok: started.ok,
          ...(started.error ? { error: started.error } : {}),
        };
      } else {
        serverAction = {
          ok: false,
          error: "Turnuva odasının oyun sunucusu henüz bulunamadı.",
        };
      }
    }
    return NextResponse.json({
      success: true,
      room: saved.room,
      serverReloaded:
        reload.configured && reload.results.every((result) => result.ok),
      serverAction,
      message:
        parsed.data.action === "start" && serverAction && !serverAction.ok
          ? "Turnuva ayarlandı ancak maç saati game-server'a iletilemedi. Sunucu bağlantısını kontrol et."
          : parsed.data.action === "start" && !reload.configured
            ? "Turnuva başlatıldı. Oyun sunucusu yapılandırmayı otomatik yenileyecek."
            : "Turnuva odası güncellendi.",
    });
  } catch (error) {
    console.error("Tournament room update failed", error);
    return NextResponse.json(
      { error: "Turnuva odası güncellenemedi." },
      { status: 503 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;
  const parsed = z
    .object({ roomId: z.string().regex(/^tournament-[1-9]\d*$/) })
    .strict()
    .safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Turnuva odası kimliği geçersiz." },
      { status: 400 },
    );

  try {
    const markedClosed = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('agarz:tournament-rooms:v1'))`,
      );
      const [row] = await tx
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, SETTINGS_KEY))
        .for("update")
        .limit(1);
      if (!row) return false;
      const rooms = asRoomMap(row.value?.rooms);
      const before = rooms[parsed.data.roomId];
      if (!before) return false;
      const now = new Date();
      if (before.announcementId) {
        await tx
          .update(gameAnnouncements)
          .set({ endsAt: now, isPublished: false, updatedAt: now })
          .where(eq(gameAnnouncements.id, before.announcementId));
      }
      const closed = {
        ...before,
        status: "closed" as const,
        endsAt: now.toISOString(),
        announcementId: null,
      };
      const next = { ...rooms, [before.id]: closed };
      await tx
        .insert(appSettings)
        .values({
          key: SETTINGS_KEY,
          value: { rooms: next },
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: { rooms: next },
            updatedByUserId: access.user.id,
            updatedAt: now,
          },
        });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "tournament_room.delete_requested",
        targetType: "tournament_room",
        targetId: before.id,
        reason: "Silme öncesinde oda yeni katılıma kapatıldı.",
        beforeState: before,
        afterState: closed,
      });
      return true;
    });
    if (!markedClosed)
      return NextResponse.json(
        { error: "Turnuva odası bulunamadı." },
        { status: 404 },
      );

    const closeReload = await reloadGameServers();
    if (
      !closeReload.configured ||
      closeReload.results.some((result) => !result.ok)
    )
      return NextResponse.json(
        {
          error:
            "Oda kapatıldı ancak oyun sunucularının tamamı yenilenemedi. Silme güvenlik için durduruldu.",
        },
        { status: 503 },
      );
    const counts = await liveRoomCounts(parsed.data.roomId);
    if (!counts.known)
      return NextResponse.json(
        {
          error:
            "Oda kapatıldı ancak silmeden önce tüm oyun sunucularının durumu doğrulanmalı.",
        },
        { status: 503 },
      );
    if ((counts.players ?? 0) > 0 || (counts.observers ?? 0) > 0)
      return NextResponse.json(
        {
          error:
            "Oda yeni katılıma kapatıldı. İçeride oyuncu veya izleyici olduğu için henüz silinemez.",
        },
        { status: 409 },
      );

    const result = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('agarz:tournament-rooms:v1'))`,
      );
      const [row] = await tx
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, SETTINGS_KEY))
        .for("update")
        .limit(1);
      if (!row) return false;
      const rooms = asRoomMap(row.value?.rooms);
      const before = rooms[parsed.data.roomId];
      if (!before) return false;
      if (before.announcementId) {
        await tx
          .update(gameAnnouncements)
          .set({
            endsAt: new Date(),
            isPublished: false,
            updatedAt: new Date(),
          })
          .where(eq(gameAnnouncements.id, before.announcementId));
      }
      const next = { ...rooms };
      delete next[parsed.data.roomId];
      await tx
        .insert(appSettings)
        .values({
          key: SETTINGS_KEY,
          value: { rooms: next },
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: { rooms: next },
            updatedByUserId: access.user.id,
            updatedAt: new Date(),
          },
        });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "tournament_room.deleted",
        targetType: "tournament_room",
        targetId: before.id,
        reason: "Boş turnuva odası silindi.",
        beforeState: before,
      });
      return true;
    });
    if (!result)
      return NextResponse.json(
        { error: "Turnuva odası bulunamadı." },
        { status: 404 },
      );
    await reloadGameServers();
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Tournament room deletion failed", error);
    return NextResponse.json(
      { error: "Turnuva odası silinemedi." },
      { status: 503 },
    );
  }
}
