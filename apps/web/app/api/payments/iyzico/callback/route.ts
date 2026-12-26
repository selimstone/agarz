import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const disabled = () =>
  NextResponse.json({ error: "Ödeme sistemi devre dışıdır." }, { status: 410 });
export async function GET() {
  return disabled();
}
export async function POST() {
  return disabled();
}
