import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  adminRoles,
  playerProfiles,
  skinPurchases,
  skins,
  walletBalances,
  walletLedger,
} from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ skinId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Skin almak için giriş yapmalısın." },
      { status: 401 },
    );
  const { skinId } = await context.params;
  if (!z.string().uuid().safeParse(skinId).success)
    return NextResponse.json(
      { error: "Geçersiz skin kimliği." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [skin] = await tx
        .select()
        .from(skins)
        .where(
          and(
            eq(skins.id, skinId),
            eq(skins.visibility, "public"),
            eq(skins.moderationStatus, "approved"),
            eq(skins.isActive, true),
            gte(skins.priceGold, 1),
          ),
        )
        .for("update")
        .limit(1);
      if (!skin) return { error: "unavailable" as const };
      if (skin.ownerUserId === user.id) return { error: "own" as const };
      const [catalogOwner] = await tx
        .select({ userId: adminRoles.userId })
        .from(adminRoles)
        .where(
          and(
            eq(adminRoles.userId, skin.ownerUserId),
            sql`${adminRoles.role} IN ('owner', 'administrator')`,
          ),
        )
        .limit(1);
      if (!catalogOwner) return { error: "unavailable" as const };

      await tx
        .insert(walletBalances)
        .values({ userId: user.id })
        .onConflictDoNothing();
      const [wallet] = await tx
        .select()
        .from(walletBalances)
        .where(eq(walletBalances.userId, user.id))
        .for("update")
        .limit(1);
      if (!wallet) throw new Error("Buyer wallet could not be locked");
      if (wallet.gold < skin.priceGold) return { error: "funds" as const };

      const [updated] = await tx
        .update(walletBalances)
        .set({
          gold: sql`${walletBalances.gold} - ${skin.priceGold}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(walletBalances.userId, user.id),
            gte(walletBalances.gold, skin.priceGold),
          ),
        )
        .returning({ gold: walletBalances.gold });
      if (!updated) return { error: "funds" as const };

      await tx.insert(walletLedger).values({
        userId: user.id,
        actorUserId: user.id,
        currency: "gold",
        entryType: "debit",
        amount: skin.priceGold,
        balanceAfter: updated.gold,
        reason: "Official skin catalog redemption",
        referenceId: skin.id,
        metadata: { source: "official_catalog" },
      });
      await tx.insert(skinPurchases).values({
        skinId: skin.id,
        skinNameSnapshot: skin.name,
        imageUrlSnapshot: skin.imageUrl,
        buyerUserId: user.id,
        sellerUserId: null,
        priceGold: skin.priceGold,
      });
      await tx
        .update(playerProfiles)
        .set({ equippedSkinId: null, updatedAt: new Date() })
        .where(
          and(
            eq(playerProfiles.userId, skin.ownerUserId),
            eq(playerProfiles.equippedSkinId, skin.id),
          ),
        );
      await tx
        .update(skins)
        .set({ ownerUserId: user.id })
        .where(eq(skins.id, skin.id));
      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "skin.purchase",
        targetType: "skin",
        targetId: skin.id,
        source: "official_skin_catalog",
        beforeState: { ownerUserId: skin.ownerUserId },
        afterState: { ownerUserId: user.id, name: skin.name },
        metadata: { priceGold: skin.priceGold, currency: "gold" },
      });
      return {
        error: null as null,
        balance: updated.gold,
        skinName: skin.name,
        priceGold: skin.priceGold,
      };
    });

    if (result.error === "unavailable")
      return NextResponse.json(
        { error: "Bu içerik resmi skin galerisinde bulunmuyor." },
        { status: 404 },
      );
    if (result.error === "own")
      return NextResponse.json(
        { error: "Bu skin zaten hesabında." },
        { status: 400 },
      );
    if (result.error === "funds")
      return NextResponse.json(
        { error: "Yetersiz Gold bakiyesi." },
        { status: 409 },
      );
    return NextResponse.json({
      success: true,
      balance: result.balance,
      skinName: result.skinName,
      priceGold: result.priceGold,
    });
  } catch (error) {
    console.error("Official skin redemption failed", error);
    return NextResponse.json(
      { error: "Skin Gold ile alınamadı." },
      { status: 503 },
    );
  }
}
