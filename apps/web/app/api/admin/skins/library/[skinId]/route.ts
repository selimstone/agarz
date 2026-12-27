import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  playerProfiles,
  skinPurchases,
  skins,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { deletePrivateSkinObject } from "@/lib/avatar-storage";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z
  .object({
    name: z.string().trim().min(2).max(48).optional(),
    isActive: z.boolean().optional(),
    priceGold: z.number().int().min(0).max(100_000_000).optional(),
  })
  .strict()
  .refine(
    (value) =>
      value.name !== undefined ||
      value.isActive !== undefined ||
      value.priceGold !== undefined,
  );

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ skinId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const { skinId } = await context.params;
  if (!z.string().uuid().safeParse(skinId).success)
    return NextResponse.json(
      { error: "Geçersiz skin kimliği." },
      { status: 400 },
    );

  const parsed = updateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Skin güncelleme alanları geçersiz." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [before] = await tx
        .select({
          id: skins.id,
          name: skins.name,
          isActive: skins.isActive,
          priceGold: skins.priceGold,
          source: skins.source,
          imageUrl: skins.imageUrl,
        })
        .from(skins)
        .where(eq(skins.id, skinId))
        .for("update")
        .limit(1);
      if (!before) return null;
      if (
        parsed.data.priceGold !== undefined &&
        before.source !== "admin_catalog"
      ) {
        return "not-catalog" as const;
      }

      const [updated] = await tx
        .update(skins)
        .set({
          ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
          ...(parsed.data.isActive !== undefined
            ? { isActive: parsed.data.isActive }
            : {}),
          ...(parsed.data.priceGold !== undefined
            ? { priceGold: parsed.data.priceGold }
            : {}),
        })
        .where(eq(skins.id, skinId))
        .returning({
          id: skins.id,
          name: skins.name,
          isActive: skins.isActive,
          priceGold: skins.priceGold,
        });
      if (!updated) return null;

      if (parsed.data.isActive === false && before.isActive) {
        await tx
          .update(playerProfiles)
          .set({ equippedSkinId: null, updatedAt: new Date() })
          .where(eq(playerProfiles.equippedSkinId, skinId));
      }

      if (parsed.data.name !== undefined && parsed.data.name !== before.name) {
        await tx.insert(adminAuditLog).values({
          actorUserId: access.user.id,
          action: "skin.catalog.renamed",
          targetType: "skin",
          targetId: skinId,
          reason: "Skin adı yönetim panelinden değiştirildi.",
          beforeState: { name: before.name },
          afterState: { name: updated.name },
        });
      }
      if (
        parsed.data.priceGold !== undefined &&
        parsed.data.priceGold !== before.priceGold
      ) {
        await tx.insert(adminAuditLog).values({
          actorUserId: access.user.id,
          action: "skin.catalog.price_updated",
          targetType: "skin",
          targetId: skinId,
          reason: "Skin satış fiyatı yönetim panelinden değiştirildi.",
          beforeState: { priceGold: before.priceGold },
          afterState: { priceGold: updated.priceGold },
        });
      }
      if (
        parsed.data.isActive !== undefined &&
        parsed.data.isActive !== before.isActive
      ) {
        await tx.insert(adminAuditLog).values({
          actorUserId: access.user.id,
          action: updated.isActive
            ? "skin.catalog.activated"
            : "skin.catalog.deactivated",
          targetType: "skin",
          targetId: skinId,
          reason: updated.isActive
            ? "Skin yeniden etkinleştirildi."
            : "Skin geçici olarak devre dışı bırakıldı.",
          beforeState: { isActive: before.isActive },
          afterState: { isActive: updated.isActive },
        });
      }
      return updated;
    });

    if (result === "not-catalog")
      return NextResponse.json(
        {
          error:
            "Yalnızca genel katalog skinlerinin satış fiyatı değiştirilebilir.",
        },
        { status: 400 },
      );
    if (!result)
      return NextResponse.json({ error: "Skin bulunamadı." }, { status: 404 });
    return NextResponse.json(
      { success: true, skin: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin skin update failed", error);
    return NextResponse.json(
      { error: "Skin güncellenemedi." },
      { status: 503 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ skinId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const { skinId } = await context.params;
  if (!z.string().uuid().safeParse(skinId).success)
    return NextResponse.json(
      { error: "Geçersiz skin kimliği." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [skin] = await tx
        .select({ id: skins.id, name: skins.name, imageUrl: skins.imageUrl })
        .from(skins)
        .where(eq(skins.id, skinId))
        .for("update")
        .limit(1);
      if (!skin) return { error: "not-found" as const };

      const [purchase] = await tx
        .select({ id: skinPurchases.id })
        .from(skinPurchases)
        .where(eq(skinPurchases.skinId, skinId))
        .limit(1);
      if (purchase) return { error: "purchase-history" as const };

      await tx
        .update(playerProfiles)
        .set({ equippedSkinId: null, updatedAt: new Date() })
        .where(eq(playerProfiles.equippedSkinId, skinId));

      await tx.delete(skins).where(and(eq(skins.id, skinId)));
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "skin.catalog.deleted",
        targetType: "skin",
        targetId: skinId,
        reason: "Skin kalıcı olarak katalogdan silindi.",
        beforeState: { name: skin.name, imageUrl: skin.imageUrl },
        afterState: { deleted: true },
      });
      return { error: null as null, imageUrl: skin.imageUrl };
    });

    if (result.error === "not-found")
      return NextResponse.json({ error: "Skin bulunamadı." }, { status: 404 });
    if (result.error === "purchase-history")
      return NextResponse.json(
        {
          error:
            "Bu skin için satın alma geçmişi bulunduğundan fiziksel olarak silinemez. Satın alma kayıtlarını korumak için skinin geçici olarak kaldırılması önerilir.",
        },
        { status: 409 },
      );

    await deletePrivateSkinObject(result.imageUrl);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin skin deletion failed", error);
    return NextResponse.json(
      { error: "Skin kalıcı olarak silinemedi." },
      { status: 503 },
    );
  }
}
