import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { walletBalances, walletLedger } from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Cüzdanını görmek için giriş yapmalısın." },
      { status: 401 },
    );

  try {
    await db
      .insert(walletBalances)
      .values({ userId: user.id })
      .onConflictDoNothing();
    const [balance] = await db
      .select({
        gold: walletBalances.gold,
        bonusGold: walletBalances.bonusGold,
        updatedAt: walletBalances.updatedAt,
      })
      .from(walletBalances)
      .where(eq(walletBalances.userId, user.id))
      .limit(1);
    const ledger = await db
      .select({
        id: walletLedger.id,
        currency: walletLedger.currency,
        entryType: walletLedger.entryType,
        amount: walletLedger.amount,
        balanceAfter: walletLedger.balanceAfter,
        reason: walletLedger.reason,
        createdAt: walletLedger.createdAt,
      })
      .from(walletLedger)
      .where(eq(walletLedger.userId, user.id))
      .orderBy(desc(walletLedger.createdAt))
      .limit(30);

    return NextResponse.json(
      { balance: balance ?? { gold: 0, bonusGold: 0 }, ledger },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Wallet lookup failed", error);
    return NextResponse.json(
      { error: "Cüzdan bilgisi alınamadı." },
      { status: 503 },
    );
  }
}


export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });

  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Bonus Gold toplamak için giriş yapmalısın." },
      { status: 401 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      await tx
        .insert(walletBalances)
        .values({ userId: user.id })
        .onConflictDoNothing();

      const [balance] = await tx
        .select({
          gold: walletBalances.gold,
          bonusGold: walletBalances.bonusGold,
        })
        .from(walletBalances)
        .where(eq(walletBalances.userId, user.id))
        .for("update");

      const amount = balance?.bonusGold ?? 0;
      if (amount <= 0) return { amount: 0, gold: balance?.gold ?? 0 };

      const gold = (balance?.gold ?? 0) + amount;
      await tx
        .update(walletBalances)
        .set({ gold, bonusGold: 0, updatedAt: new Date() })
        .where(eq(walletBalances.userId, user.id));

      await tx.insert(walletLedger).values([
        {
          userId: user.id,
          currency: "bonus_gold",
          entryType: "debit",
          amount,
          balanceAfter: 0,
          reason: "Bonus Gold normal Gold bakiyesine aktarıldı",
          metadata: { source: "bonus_gold_collect" },
        },
        {
          userId: user.id,
          currency: "gold",
          entryType: "credit",
          amount,
          balanceAfter: gold,
          reason: "Bonus Gold normal Gold bakiyesine aktarıldı",
          metadata: { source: "bonus_gold_collect" },
        },
      ]);

      return { amount, gold };
    });

    if (!result.amount)
      return NextResponse.json(
        { error: "Toplanabilecek Bonus Gold bulunmuyor." },
        { status: 409 },
      );

    return NextResponse.json(
      {
        success: true,
        collected: result.amount,
        balance: { gold: result.gold, bonusGold: 0 },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Bonus Gold collection failed", error);
    return NextResponse.json(
      { error: "Bonus Gold bakiyeye aktarılamadı." },
      { status: 503 },
    );
  }
}
