import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { goldPayments } from "@agarz/database/schema";
import { z } from "zod";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";
import {
  isIyzicoConfigured,
  iyzicoRequest,
  readGoldBundles,
} from "@/lib/iyzico";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    bundleId: z.string().min(2).max(64),
    firstName: z.string().trim().min(2).max(80),
    lastName: z.string().trim().min(2).max(80),
    identityNumber: z.string().regex(/^\d{11}$/),
    gsmNumber: z.string().regex(/^\+90\d{10}$/),
    address: z.string().trim().min(10).max(500),
    city: z.string().trim().min(2).max(80),
    zipCode: z.string().trim().max(16).optional(),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Gold satın almak için giriş yapmalısın." },
      { status: 401 },
    );
  if (!isIyzicoConfigured() || !process.env.IYZICO_CALLBACK_URL) {
    return NextResponse.json(
      {
        error:
          "iyzico API anahtarı, gizli anahtarı ve HTTPS callback adresi yapılandırılmalı.",
      },
      { status: 503 },
    );
  }

  const parsed = schema.safeParse(await readJsonBody(request, 16_384));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Alıcı ve fatura bilgilerini eksiksiz gir." },
      { status: 400 },
    );

  try {
    const bundle = readGoldBundles().find(
      (item) => item.id === parsed.data.bundleId,
    );
    if (!bundle)
      return NextResponse.json(
        { error: "Gold paketi bulunamadı." },
        { status: 404 },
      );
    const callbackUrl = process.env.IYZICO_CALLBACK_URL;
    if (!callbackUrl || !callbackUrl.startsWith("https://")) {
      return NextResponse.json(
        { error: "iyzico callback adresi geçerli HTTPS URL olmalı." },
        { status: 503 },
      );
    }

    const conversationId = randomUUID();
    const payment = await db
      .insert(goldPayments)
      .values({
        userId: user.id,
        bundleId: bundle.id,
        goldAmount: bundle.gold,
        amountKurus: bundle.amountKurus,
        currency: "TRY",
        conversationId,
        status: "pending",
      })
      .returning({ id: goldPayments.id });
    const paymentOrder = payment[0];
    if (!paymentOrder)
      throw new Error("Gold payment order could not be created");

    const price = (bundle.amountKurus / 100).toFixed(2);
    const contactName = parsed.data.firstName + " " + parsed.data.lastName;
    const clientIp = (
      request.headers.get("x-forwarded-for") ??
      request.headers.get("x-real-ip") ??
      "127.0.0.1"
    )
      .split(",")[0]!
      .trim()
      .slice(0, 64);
    const payload = {
      locale: "tr",
      conversationId,
      price: Number(price),
      paidPrice: Number(price),
      currency: "TRY",
      basketId: paymentOrder.id,
      paymentGroup: "PRODUCT",
      callbackUrl,
      enabledInstallments: [1],
      buyer: {
        id: user.id,
        name: parsed.data.firstName,
        surname: parsed.data.lastName,
        identityNumber: parsed.data.identityNumber,
        email: user.email,
        gsmNumber: parsed.data.gsmNumber,
        registrationAddress: parsed.data.address,
        city: parsed.data.city,
        country: "Turkey",
        zipCode: parsed.data.zipCode ?? "",
        ip: clientIp,
      },
      billingAddress: {
        address: parsed.data.address,
        zipCode: parsed.data.zipCode ?? "",
        contactName,
        city: parsed.data.city,
        country: "Turkey",
      },
      basketItems: [
        {
          id: bundle.id,
          price: Number(price),
          name: bundle.name,
          category1: "Game",
          category2: "Virtual Currency",
          itemType: "VIRTUAL",
        },
      ],
    };

    let provider;
    try {
      provider = await iyzicoRequest(
        "/payment/iyzipos/checkoutform/initialize/auth/ecom",
        payload,
      );
    } catch (error) {
      await db
        .update(goldPayments)
        .set({
          status: "failed",
          failureReason: "Provider initialization failed",
        })
        .where(eq(goldPayments.id, paymentOrder.id));
      throw error;
    }

    if (
      provider.status !== "success" ||
      !provider.token ||
      !provider.paymentPageUrl?.startsWith("https://")
    ) {
      await db
        .update(goldPayments)
        .set({
          status: "failed",
          failureReason: (
            provider.errorMessage ?? "iyzico initialization rejected"
          ).slice(0, 500),
        })
        .where(eq(goldPayments.id, paymentOrder.id));
      return NextResponse.json(
        { error: provider.errorMessage ?? "Ödeme oturumu başlatılamadı." },
        { status: 502 },
      );
    }

    await db
      .update(goldPayments)
      .set({ providerToken: provider.token })
      .where(eq(goldPayments.id, paymentOrder.id));

    return NextResponse.json(
      {
        success: true,
        conversationId,
        paymentPageUrl: provider.paymentPageUrl,
        checkoutFormContent: provider.checkoutFormContent ?? null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("iyzico checkout initialization failed", error);
    return NextResponse.json(
      { error: "Ödeme oturumu başlatılamadı. Daha sonra tekrar dene." },
      { status: 503 },
    );
  }
}
