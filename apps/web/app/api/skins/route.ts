import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminRoles, playerProfiles, skins } from "@agarz/database/schema";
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
    priceGold: z.number().int().min(0).max(1_000_000),
  })
  .strict();

export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    const catalog = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        priceGold: skins.priceGold,
        createdAt: skins.createdAt,
      })
      .from(skins)
      .where(
        and(
          eq(skins.visibility, "public"),
          eq(skins.moderationStatus, "approved"),
        ),
      )
      .orderBy(desc(skins.createdAt))
      .limit(100);
    let equippedSkinId: string | null = null;
    if (user) {
      const [profile] = await db
        .select({ equippedSkinId: playerProfiles.equippedSkinId })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .limit(1);
      equippedSkinId = profile?.equippedSkinId ?? null;
    }
    const [role] = user
      ? await db
          .select({ role: adminRoles.role })
          .from(adminRoles)
          .where(eq(adminRoles.userId, user.id))
          .limit(1)
      : [null];
    const canManageCatalog =
      role?.role === "owner" || role?.role === "administrator";
    return NextResponse.json(
      { skins: catalog, equippedSkinId, canManageCatalog },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Public skin catalog lookup failed", error);
    return NextResponse.json(
      { error: "Genel skin galerisi alınamadı." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  const { requireAdmin } = await import("@/lib/admin-access");
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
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
        ownerUserId: access.user.id,
        name: parsed.data.name,
        imageUrl: parsed.data.imageUrl,
        priceGold: parsed.data.priceGold,
        visibility: "public",
        moderationStatus: "pending",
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
