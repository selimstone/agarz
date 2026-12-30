import { and, eq, isNotNull, lte, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { appSettings, gameAnnouncements } from "@agarz/database/schema";

export async function completeExpiredTournamentRooms(now = new Date()) {
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext('agarz:tournament-rooms:v1'))`,
    );

    await tx
      .update(gameAnnouncements)
      .set({ isPublished: false, updatedAt: now })
      .where(
        and(
          eq(gameAnnouncements.isPublished, true),
          isNotNull(gameAnnouncements.endsAt),
          lte(gameAnnouncements.endsAt, now),
        ),
      );

    const [settings] = await tx
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "tournament_rooms"))
      .for("update")
      .limit(1);
    if (!settings?.value || typeof settings.value !== "object") return;

    const storedRooms = (settings.value as { rooms?: unknown }).rooms;
    if (
      !storedRooms ||
      typeof storedRooms !== "object" ||
      Array.isArray(storedRooms)
    )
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
