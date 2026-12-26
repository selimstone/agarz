import { NextResponse } from "next/server";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET() {
  return NextResponse.json(
    {
      error:
        "Gold packages are disabled; administrators credit player balances.",
    },
    { status: 410 },
  );
}
