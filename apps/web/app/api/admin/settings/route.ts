import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, appSettings } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const defaults = {
  maintenanceMode: false,
  chatEnabled: true,
  ffaEnabled: true,
  maxPlayersPerRoom: 100,
  matchDurationMinutes: 10,
};

const settingsSchema = z
  .object({
    maintenanceMode: z.boolean(),
    chatEnabled: z.boolean(),
    ffaEnabled: z.boolean(),
    maxPlayersPerRoom: z.number().int().min(2).max(100),
    matchDurationMinutes: z.number().int().min(5).max(120),
  })
  .strict();

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
    "support",
    "auditor",
  ]);
  if (!access.ok) return access.response;

  try {
    const [row] = await db
      .select({ value: appSettings.value, updatedAt: appSettings.updatedAt })
      .from(appSettings)
      .where(eq(appSettings.key, "game"))
      .limit(1);
    const raw = row?.value ?? {};
    const settings = {
      maintenanceMode:
        typeof raw.maintenanceMode === "boolean"
          ? raw.maintenanceMode
          : defaults.maintenanceMode,
      chatEnabled:
        typeof raw.chatEnabled === "boolean"
          ? raw.chatEnabled
          : defaults.chatEnabled,
      ffaEnabled:
        typeof raw.ffaEnabled === "boolean"
          ? raw.ffaEnabled
          : defaults.ffaEnabled,
      maxPlayersPerRoom:
        typeof raw.maxPlayersPerRoom === "number"
          ? raw.maxPlayersPerRoom
          : defaults.maxPlayersPerRoom,
      matchDurationMinutes:
        typeof raw.matchDurationMinutes === "number"
          ? raw.matchDurationMinutes
          : defaults.matchDurationMinutes,
    };
    return NextResponse.json(
      {
        settings,
        updatedAt: row?.updatedAt ?? null,
        permissions: {
          canEdit: access.roles.some(
            (role) => role === "owner" || role === "administrator",
          ),
        },
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Admin settings lookup failed", error);
    return NextResponse.json(
      { error: "Yönetim ayarları alınamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const parsed = settingsSchema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçersiz oyun ayarı." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [before] = await tx
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, "game"))
        .limit(1);
      const [updated] = await tx
        .insert(appSettings)
        .values({
          key: "game",
          value: parsed.data,
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: parsed.data,
            updatedByUserId: access.user.id,
            updatedAt: new Date(),
          },
        })
        .returning({
          value: appSettings.value,
          updatedAt: appSettings.updatedAt,
        });

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "settings.game_updated",
        targetType: "settings",
        targetId: "game",
        reason: "Oyun çalışma ayarları güncellendi.",
        beforeState: before?.value ?? defaults,
        afterState: parsed.data,
      });
      return updated;
    });
    return NextResponse.json({
      success: true,
      settings: result?.value ?? parsed.data,
      updatedAt: result?.updatedAt ?? new Date(),
    });
  } catch (error) {
    console.error("Admin settings update failed", error);
    return NextResponse.json(
      { error: "Oyun ayarları kaydedilemedi." },
      { status: 503 },
    );
  }
}
