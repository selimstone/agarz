import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { eq, sql } from "drizzle-orm";
import { consumeApiRateLimit, db } from "@agarz/database";
import { userPreferences } from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const defaultPreferences = {
  theme: "light",
  showNames: true,
  showSkins: true,
  showLeaderboard: true,
  showChat: true,
  transparent: false,
  simple: false,
  green: false,
  macro: true,
  showAround: false,
  showInfo: true,
  showBorder: true,
  showClan: true,
  fastChat: true,
  showAccountNumber: false,
} as const;

const preferencePatchSchema = z
  .object({
    theme: z.enum(["light", "dark", "midnight", "forest"]).optional(),
    showNames: z.boolean().optional(),
    showSkins: z.boolean().optional(),
    showLeaderboard: z.boolean().optional(),
    showChat: z.boolean().optional(),
    transparent: z.boolean().optional(),
    simple: z.boolean().optional(),
    green: z.boolean().optional(),
    macro: z.boolean().optional(),
    showAround: z.boolean().optional(),
    showInfo: z.boolean().optional(),
    showBorder: z.boolean().optional(),
    showClan: z.boolean().optional(),
    fastChat: z.boolean().optional(),
    showAccountNumber: z.boolean().optional(),
  })
  .strict()
  .refine(
    (value) => Object.values(value).some((entry) => entry !== undefined),
    "En az bir tercih alanı gerekli.",
  );

const patchSchema = z
  .object({ preferences: preferencePatchSchema })
  .strict();

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Hesap tercihlerini görmek için giriş yapmalısın." },
      { status: 401 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "preferences-read:" + user.id,
      120,
      60_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Tercihleri çok sık yeniliyorsun. Biraz bekleyip tekrar dene." },
        { status: 429 },
      );

    const [stored] = await db
      .select({
        preferences: userPreferences.preferences,
        updatedAt: userPreferences.updatedAt,
      })
      .from(userPreferences)
      .where(eq(userPreferences.userId, user.id))
      .limit(1);

    return NextResponse.json(
      {
        preferences: { ...defaultPreferences, ...(stored?.preferences ?? {}) },
        updatedAt: stored?.updatedAt ?? null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("User preferences lookup failed", error);
    return NextResponse.json(
      { error: "Hesap tercihleri alınamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Hesap tercihlerini kaydetmek için giriş yapmalısın." },
      { status: 401 },
    );

  const parsed = patchSchema.safeParse(await readJsonBody(request, 8_192));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Tercih alanları geçersiz." },
      { status: 400 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "preferences-write:" + user.id,
      30,
      60_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Tercihlerini çok sık kaydediyorsun. Biraz bekleyip tekrar dene." },
        { status: 429 },
      );

    await db
      .insert(userPreferences)
      .values({
        userId: user.id,
        preferences: parsed.data.preferences,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: userPreferences.userId,
        set: {
          preferences: sql`${userPreferences.preferences} || ${JSON.stringify(parsed.data.preferences)}::jsonb`,
          updatedAt: new Date(),
        },
      });

    const [stored] = await db
      .select({ preferences: userPreferences.preferences })
      .from(userPreferences)
      .where(eq(userPreferences.userId, user.id))
      .limit(1);

    return NextResponse.json(
      {
        success: true,
        preferences: { ...defaultPreferences, ...(stored?.preferences ?? {}) },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("User preferences update failed", error);
    return NextResponse.json(
      { error: "Hesap tercihleri kaydedilemedi." },
      { status: 503 },
    );
  }
}
