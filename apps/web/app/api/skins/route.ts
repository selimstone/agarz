import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminRoles, playerProfiles, skins } from "@agarz/database/schema";
import { signPrivateSkinUrl } from "@/lib/avatar-storage";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createSkinSchema = z
  .object({
    name: z.string().trim().min(2).max(48),
    imageUrl: z
      .string()
      .url()
      .max(2_048)
      .refine(
        (value) => value.startsWith("https://"),
        "Yalnızca HTTPS görsel adresleri kabul edilir.",
      ),
    priceGold: z.number().int().min(1).max(1_000_000),
  })
  .strict();

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  try {
    const [profile] = await db
      .select({ equippedSkinId: playerProfiles.equippedSkinId })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);
    const owned = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        visibility: skins.visibility,
        moderationStatus: skins.moderationStatus,
        isActive: skins.isActive,
        priceGold: skins.priceGold,
        createdAt: skins.createdAt,
      })
      .from(skins)
      .where(
        and(eq(skins.ownerUserId, user.id), eq(skins.source, "user_upload")),
      )
      .orderBy(desc(skins.createdAt))
      .limit(50);
    const skinsWithSignedImages = await Promise.all(
      owned.map(async (skin) => {
        const imageUrl = await signPrivateSkinUrl(skin.imageUrl);
        if (!imageUrl)
          throw new Error("Skin görseli için Storage URL imzalanamadı.");
        return { ...skin, imageUrl };
      }),
    );
    const [catalogRole] = await db
      .select({ role: adminRoles.role })
      .from(adminRoles)
      .where(eq(adminRoles.userId, user.id))
      .limit(1);
    const canManageCatalog =
      catalogRole?.role === "owner" || catalogRole?.role === "administrator";
    return NextResponse.json(
      {
        skins: skinsWithSignedImages,
        equippedSkinId: profile?.equippedSkinId ?? null,
        canManageCatalog,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Owned skins lookup failed", error);
    return NextResponse.json(
      { error: "Skin listen alınamadı." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const { requireAdmin } = await import("@/lib/admin-access");
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const user = access.user;

  const parsed = createSkinSchema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      {
        error: "Skin adı, HTTPS görsel adresi ve geçerli Gold fiyatı gerekli.",
      },
      { status: 400 },
    );

  try {
    const [created] = await db
      .insert(skins)
      .values({
        ownerUserId: user.id,
        name: parsed.data.name,
        imageUrl: parsed.data.imageUrl,
        source: "admin_catalog",
        priceGold: parsed.data.priceGold,
        visibility: "public",
        moderationStatus: "approved",
      })
      .returning({
        id: skins.id,
        name: skins.name,
        priceGold: skins.priceGold,
        moderationStatus: skins.moderationStatus,
      });
    return NextResponse.json({ skin: created }, { status: 201 });
  } catch (error) {
    console.error("Skin listing failed", error);
    return NextResponse.json({ error: "Skin listelenemedi." }, { status: 503 });
  }
}
