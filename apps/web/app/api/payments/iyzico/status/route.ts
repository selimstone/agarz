import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(
    { error: "Ödeme sistemi devre dışıdır." },
    { status: 410 },
  );
}
