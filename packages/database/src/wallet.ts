import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "./connection.js";
import { walletBalances, walletLedger } from "./schema.js";

function assertPositiveAmount(amount: number): void {
  if (!Number.isSafeInteger(amount) || amount <= 0) {
    throw new Error("Gold amount must be a positive safe integer");
  }
}

export async function debitGold(
  userId: string,
  amount: number,
  reason: string,
  referenceId?: string,
) {
  assertPositiveAmount(amount);
  if (!reason.trim()) throw new Error("A reason is required for Gold debits");

  return db.transaction(async (tx) => {
    await tx.insert(walletBalances).values({ userId }).onConflictDoNothing();
    const [balance] = await tx
      .select()
      .from(walletBalances)
      .where(eq(walletBalances.userId, userId))
      .for("update");
    if (!balance || balance.gold < amount) throw new Error("Insufficient Gold");

    const [updated] = await tx
      .update(walletBalances)
      .set({
        gold: sql`${walletBalances.gold} - ${amount}`,
        updatedAt: new Date(),
      })
      .where(
        and(
          eq(walletBalances.userId, userId),
          gte(walletBalances.gold, amount),
        ),
      )
      .returning();

    if (!updated) throw new Error("Gold balance changed; retry the operation");

    const [entry] = await tx
      .insert(walletLedger)
      .values({
        userId,
        currency: "gold",
        entryType: "debit",
        amount,
        balanceAfter: updated.gold,
        reason: reason.trim().slice(0, 240),
        referenceId,
      })
      .returning();

    return { balance: updated.gold, entry };
  });
}

export async function creditGold(
  userId: string,
  amount: number,
  reason: string,
  actorUserId?: string,
  referenceId?: string,
) {
  assertPositiveAmount(amount);
  if (!reason.trim()) throw new Error("A reason is required for Gold credits");

  return db.transaction(async (tx) => {
    await tx.insert(walletBalances).values({ userId }).onConflictDoNothing();
    const [updated] = await tx
      .update(walletBalances)
      .set({
        gold: sql`${walletBalances.gold} + ${amount}`,
        updatedAt: new Date(),
      })
      .where(eq(walletBalances.userId, userId))
      .returning();

    if (!updated) throw new Error("Wallet could not be updated");

    const [entry] = await tx
      .insert(walletLedger)
      .values({
        userId,
        actorUserId,
        currency: "gold",
        entryType: "credit",
        amount,
        balanceAfter: updated.gold,
        reason: reason.trim().slice(0, 240),
        referenceId,
      })
      .returning();

    return { balance: updated.gold, entry };
  });
}
