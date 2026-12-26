import { NextRequest, NextResponse } from "next/server";
import { and, eq, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  goldPayments,
  walletBalances,
  walletLedger,
} from "@agarz/database/schema";
import { iyzicoRequest } from "@/lib/iyzico";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function handleCallback(token: string) {
  if (!token || token.length > 128) return "failed" as const;
  const [order] = await db
    .select({
      id: goldPayments.id,
      userId: goldPayments.userId,
      amountKurus: goldPayments.amountKurus,
      currency: goldPayments.currency,
      status: goldPayments.status,
      conversationId: goldPayments.conversationId,
    })
    .from(goldPayments)
    .where(eq(goldPayments.providerToken, token))
    .limit(1);
  if (!order) return "failed" as const;
  if (order.status === "paid") return "paid" as const;

  const provider = await iyzicoRequest(
    "/payment/iyzipos/checkoutform/auth/ecom/detail",
    {
      locale: "tr",
      conversationId: order.conversationId,
      token,
    },
  );
  const paidKurus = Math.round(Number(provider.paidPrice) * 100);
  const validConversation = provider.conversationId === order.conversationId;
  const validAmount =
    Number.isFinite(paidKurus) && paidKurus === order.amountKurus;
  const validCurrency = provider.currency === "TRY" && order.currency === "TRY";
  const paymentSucceeded =
    provider.status === "success" && provider.paymentStatus === "SUCCESS";
  const fraudStatus = Number(provider.fraudStatus);

  if (
    !paymentSucceeded ||
    !validConversation ||
    !validAmount ||
    !validCurrency ||
    !provider.paymentId
  ) {
    await db
      .update(goldPayments)
      .set({
        status: "failed",
        failureReason: "Payment verification did not match the stored order.",
      })
      .where(
        and(eq(goldPayments.id, order.id), eq(goldPayments.status, "pending")),
      );
    return "failed" as const;
  }
  if (fraudStatus === 0) {
    await db
      .update(goldPayments)
      .set({
        status: "reviewing",
        providerPaymentId: provider.paymentId,
        failureReason: "iyzico fraud review is pending.",
      })
      .where(
        and(eq(goldPayments.id, order.id), eq(goldPayments.status, "pending")),
      );
    return "reviewing" as const;
  }
  if (fraudStatus !== 1) {
    await db
      .update(goldPayments)
      .set({
        status: "failed",
        providerPaymentId: provider.paymentId,
        failureReason: "iyzico fraud review rejected the payment.",
      })
      .where(
        and(eq(goldPayments.id, order.id), eq(goldPayments.status, "pending")),
      );
    return "failed" as const;
  }

  return db.transaction(async (tx) => {
    const [locked] = await tx
      .select()
      .from(goldPayments)
      .where(eq(goldPayments.id, order.id))
      .for("update")
      .limit(1);
    if (!locked) return "failed" as const;
    if (locked.status === "paid") return "paid" as const;
    if (locked.status !== "pending" && locked.status !== "reviewing")
      return "failed" as const;

    await tx
      .insert(walletBalances)
      .values({ userId: locked.userId })
      .onConflictDoNothing();
    const [wallet] = await tx
      .select()
      .from(walletBalances)
      .where(eq(walletBalances.userId, locked.userId))
      .for("update")
      .limit(1);
    if (!wallet) throw new Error("Gold wallet could not be locked");

    const [updated] = await tx
      .update(walletBalances)
      .set({
        gold: sql`${walletBalances.gold} + ${locked.goldAmount}`,
        updatedAt: new Date(),
      })
      .where(eq(walletBalances.userId, locked.userId))
      .returning({ gold: walletBalances.gold });
    if (!updated) throw new Error("Gold wallet could not be credited");

    await tx.insert(walletLedger).values({
      userId: locked.userId,
      actorUserId: null,
      currency: "gold",
      entryType: "credit",
      amount: locked.goldAmount,
      balanceAfter: updated.gold,
      reason: "iyzico Gold top-up",
      referenceId: locked.id,
      metadata: {
        provider: "iyzico",
        providerPaymentId: provider.paymentId,
        conversationId: locked.conversationId,
        amountKurus: locked.amountKurus,
        currency: locked.currency,
      },
    });
    await tx
      .update(goldPayments)
      .set({
        status: "paid",
        providerPaymentId: provider.paymentId,
        failureReason: null,
        paidAt: new Date(),
      })
      .where(eq(goldPayments.id, locked.id));
    return "paid" as const;
  });
}

function resultPage(state: "paid" | "reviewing" | "failed") {
  const messages = {
    paid: [
      "Ödeme doğrulandı",
      "Gold bakiyen güncellendi. Cüzdanına dönebilirsin.",
    ],
    reviewing: [
      "Ödeme incelemede",
      "iyzico fraud kontrolü henüz tamamlanmadı. Gold bakiyene eklenmedi.",
    ],
    failed: [
      "Ödeme tamamlanamadı",
      "Ödeme doğrulanamadı. Gold bakiyene eklenmedi.",
    ],
  } as const;
  const [title, description] = messages[state];
  const appUrl = process.env.NEXT_PUBLIC_APP_URL ?? "/";
  return new NextResponse(
    `<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${title} · AGARZ</title><body style="margin:0;background:#eef1f5;color:#263449;font:16px Arial,sans-serif;display:grid;min-height:100vh;place-items:center"><main style="max-width:460px;margin:24px;padding:32px;background:#fff;border:1px solid #d8dee7;border-radius:12px;text-align:center"><h1>${title}</h1><p>${description}</p><a href="${appUrl}/wallet/topup" style="display:inline-block;margin-top:14px;padding:11px 16px;border-radius:6px;background:#263b5b;color:#fff;text-decoration:none">Cüzdana dön</a></main></body></html>`,
    {
      status: 200,
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Cache-Control": "no-store",
      },
    },
  );
}

async function respond(token: string) {
  try {
    const result = await handleCallback(token);
    return resultPage(result);
  } catch (error) {
    console.error("iyzico payment callback failed", error);
    return resultPage("failed");
  }
}

export async function POST(request: NextRequest) {
  const contentType = request.headers.get("content-type") ?? "";
  let token = "";
  try {
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = await request.formData();
      token = String(form.get("token") ?? "");
    } else if (contentType.includes("application/json")) {
      const body = (await request.json().catch(() => null)) as {
        token?: unknown;
      } | null;
      token = typeof body?.token === "string" ? body.token : "";
    }
  } catch {
    token = "";
  }
  return respond(token);
}

export async function GET(request: NextRequest) {
  return respond(request.nextUrl.searchParams.get("token") ?? "");
}
