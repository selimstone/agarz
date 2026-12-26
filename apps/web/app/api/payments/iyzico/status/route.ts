import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { goldPayments } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const conversationId = (
    request.nextUrl.searchParams.get("conversationId") ?? ""
  ).slice(0, 80);
  if (!conversationId)
    return NextResponse.json(
      { error: "Ödeme kimliği gerekli." },
      { status: 400 },
    );
  try {
    const [payment] = await db
      .select({
        status: goldPayments.status,
        goldAmount: goldPayments.goldAmount,
        amountKurus: goldPayments.amountKurus,
        createdAt: goldPayments.createdAt,
        paidAt: goldPayments.paidAt,
      })
      .from(goldPayments)
      .where(
        and(
          eq(goldPayments.conversationId, conversationId),
          eq(goldPayments.userId, user.id),
        ),
      )
      .limit(1);
    if (!payment)
      return NextResponse.json({ error: "Ödeme bulunamadı." }, { status: 404 });
    return NextResponse.json(
      {
        payment: {
          ...payment,
          amount: (payment.amountKurus / 100).toFixed(2),
          currency: "TRY",
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Gold payment status lookup failed", error);
    return NextResponse.json(
      { error: "Ödeme durumu alınamadı." },
      { status: 503 },
    );
  }
}
