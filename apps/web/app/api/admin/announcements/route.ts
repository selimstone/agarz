import { NextRequest, NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, appSettings, gameAnnouncements } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fields = {
  title: z.string().trim().min(3).max(120),
  message: z.string().trim().min(3).max(2_000),
  subText: z.string().trim().max(1_000).nullable().optional(),
  isPublished: z.boolean(),
  startsAt: z.string().datetime().nullable().optional(),
  endsAt: z.string().datetime().nullable().optional(),
};

const createSchema = z.object(fields).strict();
const updateSchema = z.object({ id: z.string().uuid(), ...fields }).strict();

function validWindow(startsAt?: string | null, endsAt?: string | null) {
  return !startsAt || !endsAt || new Date(endsAt) > new Date(startsAt);
}

function announcementErrorResponse(error: unknown, fallback: string) {
  const value = error as { code?: string; message?: string };
  const missingTable =
    value?.code === "42P01" || value?.message?.includes("game_announcements");
  return NextResponse.json(
    {
      error: missingTable
        ? "Duyuru veritabanı tablosu eksik. Geliştirme veritabanında pnpm db:repair:admin-ffa komutunu çalıştır."
        : fallback,
    },
    { status: 503, headers: { "Cache-Control": "no-store" } },
  );
}

async function completeExpiredTournamentRooms(now = new Date()) {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('agarz:tournament-rooms:v1'))`,
    );
    const [settings] = await tx
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "tournament_rooms"))
      .for("update")
      .limit(1);
    if (!settings?.value || typeof settings.value !== "object") return;

    const storedRooms = (settings.value as { rooms?: unknown }).rooms;
    if (!storedRooms || typeof storedRooms !== "object" || Array.isArray(storedRooms))
      return;

    const rooms = storedRooms as Record<string, unknown>;
    const nextRooms: Record<string, unknown> = { ...rooms };
    let changed = false;

    for (const [roomId, value] of Object.entries(rooms)) {
      if (!value || typeof value !== "object" || Array.isArray(value)) continue;
      const room = value as Record<string, unknown>;
      if (room.status !== "running" || typeof room.endsAt !== "string") continue;

      const endTime = Date.parse(room.endsAt);
      if (!Number.isFinite(endTime) || endTime > now.getTime()) continue;

      if (typeof room.announcementId === "string") {
        await tx
          .update(gameAnnouncements)
          .set({
            endsAt: new Date(endTime),
            isPublished: false,
            updatedAt: now,
          })
          .where(eq(gameAnnouncements.id, room.announcementId));
      }

      nextRooms[roomId] = {
        ...room,
        status: "completed",
        announcementId: null,
      };
      changed = true;
    }

    if (!changed) return;
    await tx
      .update(appSettings)
      .set({ value: { rooms: nextRooms }, updatedAt: now })
      .where(eq(appSettings.key, "tournament_rooms"));
  });
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  try {
    await completeExpiredTournamentRooms();
    const announcements = await db
      .select()
      .from(gameAnnouncements)
      .orderBy(desc(gameAnnouncements.updatedAt))
      .limit(100);
    return NextResponse.json(
      { announcements },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin announcement lookup failed", error);
    return announcementErrorResponse(error, "Duyurular alınamadı.");
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = createSchema.safeParse(await readJsonBody(request, 8_192));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Duyuru alanları geçersiz." },
      { status: 400 },
    );
  if (!validWindow(parsed.data.startsAt, parsed.data.endsAt))
    return NextResponse.json(
      { error: "Duyuru yayın tarihleri geçersiz." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [created] = await tx
        .insert(gameAnnouncements)
        .values({
          title: parsed.data.title,
          message: parsed.data.message,
          subText: parsed.data.subText?.trim() || null,
          isPublished: parsed.data.isPublished,
          startsAt: parsed.data.startsAt
            ? new Date(parsed.data.startsAt)
            : null,
          endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
          createdByUserId: access.user.id,
        })
        .returning();
      if (!created) throw new Error("ANNOUNCEMENT_INSERT_FAILED");
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "game.announcement.created",
        targetType: "game_announcement",
        targetId: created.id,
        reason: "Oyun duyurusu oluşturuldu.",
        afterState: {
          title: created.title,
          isPublished: created.isPublished,
          startsAt: created.startsAt?.toISOString() ?? null,
          endsAt: created.endsAt?.toISOString() ?? null,
        },
      });
      return created;
    });
    return NextResponse.json(
      { success: true, announcement: result },
      { status: 201 },
    );
  } catch (error) {
    console.error("Admin announcement create failed", error);
    return announcementErrorResponse(error, "Duyuru oluşturulamadı.");
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = updateSchema.safeParse(await readJsonBody(request, 8_192));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Duyuru alanları geçersiz." },
      { status: 400 },
    );
  if (!validWindow(parsed.data.startsAt, parsed.data.endsAt))
    return NextResponse.json(
      { error: "Duyuru yayın tarihleri geçersiz." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(gameAnnouncements)
        .where(eq(gameAnnouncements.id, parsed.data.id))
        .for("update")
        .limit(1);
      if (!before) return null;
      const [updated] = await tx
        .update(gameAnnouncements)
        .set({
          title: parsed.data.title,
          message: parsed.data.message,
          subText: parsed.data.subText?.trim() || null,
          isPublished: parsed.data.isPublished,
          startsAt: parsed.data.startsAt
            ? new Date(parsed.data.startsAt)
            : null,
          endsAt: parsed.data.endsAt ? new Date(parsed.data.endsAt) : null,
          updatedAt: new Date(),
        })
        .where(eq(gameAnnouncements.id, parsed.data.id))
        .returning();
      if (!updated) return null;
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "game.announcement.updated",
        targetType: "game_announcement",
        targetId: updated.id,
        reason: "Oyun duyurusu güncellendi.",
        beforeState: {
          title: before.title,
          isPublished: before.isPublished,
          startsAt: before.startsAt?.toISOString() ?? null,
          endsAt: before.endsAt?.toISOString() ?? null,
        },
        afterState: {
          title: updated.title,
          isPublished: updated.isPublished,
          startsAt: updated.startsAt?.toISOString() ?? null,
          endsAt: updated.endsAt?.toISOString() ?? null,
        },
      });
      return updated;
    });
    if (!result)
      return NextResponse.json(
        { error: "Duyuru bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ success: true, announcement: result });
  } catch (error) {
    console.error("Admin announcement update failed", error);
    return announcementErrorResponse(error, "Duyuru kaydedilemedi.");
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = z
    .object({ id: z.string().uuid() })
    .strict()
    .safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Duyuru kimliği geçersiz." },
      { status: 400 },
    );
  try {
    const [deleted] = await db
      .delete(gameAnnouncements)
      .where(eq(gameAnnouncements.id, parsed.data.id))
      .returning({ id: gameAnnouncements.id });
    if (!deleted)
      return NextResponse.json(
        { error: "Duyuru bulunamadı." },
        { status: 404 },
      );
    await db.insert(adminAuditLog).values({
      actorUserId: access.user.id,
      action: "game.announcement.deleted",
      targetType: "game_announcement",
      targetId: deleted.id,
      reason: "Oyun duyurusu silindi.",
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin announcement delete failed", error);
    return announcementErrorResponse(error, "Duyuru silinemedi.");
  }
}
