import { NextRequest, NextResponse } from "next/server";
import { getRequestUser } from "@/lib/auth-session";
import { isIyzicoConfigured, readGoldBundles } from "@/lib/iyzico";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  const user = await getRequestUser(_request);
  if (!user)
    return NextResponse.json(
      { error: "Gold paketlerini görmek için giriş yapmalısın." },
      { status: 401 },
    );
  try {
    const bundles = readGoldBundles();
    return NextResponse.json(
      {
        packages: bundles.map((bundle) => ({
          id: bundle.id,
          name: bundle.name,
          gold: bundle.gold,
          price: (bundle.amountKurus / 100).toFixed(2),
          currency: "TRY",
        })),
        paymentConfigured: isIyzicoConfigured(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Gold package configuration invalid", error);
    return NextResponse.json(
      { error: "Gold paket yapılandırması geçersiz." },
      { status: 503 },
    );
  }
}
