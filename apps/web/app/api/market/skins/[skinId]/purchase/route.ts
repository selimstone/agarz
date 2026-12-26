import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, gte, inArray, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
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
      { error: "Market alışverişi için giriş yapmalısın." },
      { status: 401 },
    );

  const { skinId } = await context.params;
  if (!z.string().uuid().safeParse(skinId).success) {
    return NextResponse.json(
      { error: "Geçersiz skin kimliği." },
      { status: 400 },
    );
  }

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
            gte(skins.priceGold, 1),
          ),
        )
        .for("update")
        .limit(1);
      if (!skin) return { error: "unavailable" as const };
      if (skin.ownerUserId === user.id) return { error: "own" as const };

      const walletIds = [user.id, skin.ownerUserId].sort();
      await tx
        .insert(walletBalances)
        .values(walletIds.map((userId) => ({ userId })))
        .onConflictDoNothing();
      const wallets = await tx
        .select()
        .from(walletBalances)
        .where(inArray(walletBalances.userId, walletIds))
        .orderBy(asc(walletBalances.userId))
        .for("update");
      const buyer = wallets.find((wallet) => wallet.userId === user.id);
      const seller = wallets.find(
        (wallet) => wallet.userId === skin.ownerUserId,
      );
      if (!buyer || !seller) return { error: "wallet" as const };
      if (buyer.gold < skin.priceGold) return { error: "funds" as const };

      const now = new Date();
      const [buyerUpdated] = await tx
        .update(walletBalances)
        .set({
          gold: sql`${walletBalances.gold} - ${skin.priceGold}`,
          updatedAt: now,
        })
        .where(
          and(
            eq(walletBalances.userId, user.id),
            gte(walletBalances.gold, skin.priceGold),
          ),
        )
        .returning({ gold: walletBalances.gold });
      if (!buyerUpdated) return { error: "funds" as const };

      const [sellerUpdated] = await tx
        .update(walletBalances)
        .set({
          gold: sql`${walletBalances.gold} + ${skin.priceGold}`,
          updatedAt: now,
        })
        .where(eq(walletBalances.userId, skin.ownerUserId))
        .returning({ gold: walletBalances.gold });
      if (!sellerUpdated)
        throw new Error("Seller wallet could not be credited");

      await tx.insert(walletLedger).values([
        {
          userId: user.id,
          actorUserId: user.id,
          currency: "gold",
          entryType: "debit",
          amount: skin.priceGold,
          balanceAfter: buyerUpdated.gold,
          reason: "Market skin purchase",
          referenceId: skin.id,
        },
        {
          userId: skin.ownerUserId,
          actorUserId: user.id,
          currency: "gold",
          entryType: "credit",
          amount: skin.priceGold,
          balanceAfter: sellerUpdated.gold,
          reason: "Market skin sale",
          referenceId: skin.id,
        },
      ]);

      await tx.insert(skinPurchases).values({
        skinId: skin.id,
        buyerUserId: user.id,
        sellerUserId: skin.ownerUserId,
        priceGold: skin.priceGold,
      });
      await tx
        .update(playerProfiles)
        .set({ equippedSkinId: null, updatedAt: now })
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

      return {
        error: null as null,
        balance: buyerUpdated.gold,
        skinName: skin.name,
        priceGold: skin.priceGold,
      };
    });

    if (result.error === "unavailable")
      return NextResponse.json(
        { error: "Bu skin markette bulunmuyor veya onaylanmadı." },
        { status: 404 },
      );
    if (result.error === "own")
      return NextResponse.json(
        { error: "Kendi skinini satın alamazsın." },
        { status: 400 },
      );
    if (result.error === "wallet")
      return NextResponse.json(
        { error: "Cüzdan bulunamadı." },
        { status: 500 },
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
    console.error("Skin purchase failed", error);
    return NextResponse.json(
      { error: "Satın alma tamamlanamadı." },
      { status: 503 },
    );
  }
}
