import { NextRequest, NextResponse } from "next/server";
import { verifyEmailWithToken } from "@agarz/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const token = (request.nextUrl.searchParams.get("token") ?? "").slice(0, 256);
  let verified = false;
  if (token.length >= 32) {
    try {
      verified = await verifyEmailWithToken(token);
    } catch (error) {
      console.error("Email verification failed", error);
    }
  }
  const destination = new URL("/account", request.url);
  destination.searchParams.set("verified", verified ? "1" : "0");
  return NextResponse.redirect(destination, 303);
}
