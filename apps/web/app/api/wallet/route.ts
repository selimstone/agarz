import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { walletBalances, walletLedger } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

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
