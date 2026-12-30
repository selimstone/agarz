import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, appSettings, matches, playerRecords } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roomPattern = /^(?:ffa|safe-zone)-[1-9]\d{0,2}$/;
const schema = z.object({
  roomId: z.string().regex(roomPattern),
  playerName: z.string().trim().min(1).max(24),
}).strict();

async function configuredRooms() {
  const [row] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, "game_system")).limit(1);
  const raw = row?.value?.rooms;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  return Object.keys(raw).filter((id) => roomPattern.test(id)).sort((a,b) => a.localeCompare(b, undefined, { numeric: true }));
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "moderator", "support"]);
  if (!access.ok) return access.response;
  try {
    const rooms = await configuredRooms();
    const [overrideRow] = await db.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, "last_winner_overrides")).limit(1);
    const overrides = overrideRow?.value && typeof overrideRow.value === "object" ? overrideRow.value : {};
    const winners = await Promise.all(rooms.map(async (roomId) => {
      const [row] = await db.select({ playerName: playerRecords.playerName, score: playerRecords.score, endedAt: matches.endedAt })
        .from(playerRecords).innerJoin(matches, eq(matches.id, playerRecords.matchId))
        .where(and(eq(playerRecords.roomId, roomId), eq(playerRecords.rank, 1), gt(matches.endedAt, new Date(0))))
        .orderBy(desc(matches.endedAt)).limit(1);
      const override = (overrides as Record<string, { playerName?: unknown; updatedAt?: unknown }>)[roomId];
      const overrideTime = typeof override?.updatedAt === "string" ? Date.parse(override.updatedAt) : Number.NaN;
      const overrideIsCurrent = typeof override?.playerName === "string" &&
        (!row?.endedAt || !Number.isFinite(overrideTime) || overrideTime >= row.endedAt.getTime());
      return {
        roomId,
        playerName: overrideIsCurrent ? override.playerName as string : row?.playerName ?? "",
        source: overrideIsCurrent ? "manual" : row ? "match" : "empty",
        score: row?.score ?? null,
        endedAt: row?.endedAt?.toISOString() ?? null,
        updatedAt: typeof override?.updatedAt === "string" ? override.updatedAt : null,
      };
    }));
    return NextResponse.json({ rooms: winners }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin last-winner lookup failed", error);
    return NextResponse.json({ error: "Son kazananlar alınamadı." }, { status: 503 });
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = schema.safeParse(await readJsonBody(request, 4096));
  if (!parsed.success) return NextResponse.json({ error: "Oda veya oyuncu adı geçersiz." }, { status: 400 });
  try {
    const rooms = await configuredRooms();
    if (!rooms.includes(parsed.data.roomId)) return NextResponse.json({ error: "Bu oda artık yapılandırılmış değil." }, { status: 404 });
    await db.transaction(async (tx) => {
      const [beforeRow] = await tx.select({ value: appSettings.value }).from(appSettings).where(eq(appSettings.key, "last_winner_overrides")).limit(1).for("update");
      const before = beforeRow?.value && typeof beforeRow.value === "object" ? beforeRow.value as Record<string, unknown> : {};
      const next = { ...before, [parsed.data.roomId]: { playerName: parsed.data.playerName, updatedAt: new Date().toISOString() } };
      await tx.insert(appSettings).values({ key: "last_winner_overrides", value: next, updatedByUserId: access.user.id }).onConflictDoUpdate({
        target: appSettings.key,
        set: { value: next, updatedByUserId: access.user.id, updatedAt: new Date() },
      });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "game.last_winner_name.updated",
        targetType: "game_system",
        targetId: parsed.data.roomId,
        reason: "Oda son kazanan görünen adı yönetici tarafından düzeltildi.",
        beforeState: { roomId: parsed.data.roomId, override: before[parsed.data.roomId] ?? null },
        afterState: { roomId: parsed.data.roomId, playerName: parsed.data.playerName },
      });
    });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin last-winner update failed", error);
    return NextResponse.json({ error: "Son kazanan adı kaydedilemedi." }, { status: 503 });
  }
}
