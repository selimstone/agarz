import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  nameOwnerships,
  playerProfiles,
} from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const baseNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(24)
  .regex(/^[\p{L}\p{N}_-]+$/u);
export async function GET(request: NextRequest) {
  const parsed = baseNameSchema.safeParse(
    request.nextUrl.searchParams.get("q") ?? "",
  );
  if (!parsed.success)
    return NextResponse.json(
      {
        error:
          "İsim 3–24 karakter olmalı; harf, sayı, alt çizgi ve tire kullanılabilir.",
      },
      { status: 400 },
    );
  const name = parsed.data.normalize("NFKC");
  const nameKey = name.toLowerCase();
  try {
    let viewerId: string | null = null;
    try {
      viewerId = (await getRequestUser(request))?.id ?? null;
    } catch {
      /* optional viewer session */
    }
    const [ownership] = await db
      .select({
        ownerUserId: nameOwnerships.ownerUserId,
        reserved: nameOwnerships.reserved,
        ownerMembershipNumber: playerProfiles.membershipNumber,
      })
      .from(nameOwnerships)
      .leftJoin(
        playerProfiles,
        eq(playerProfiles.userId, nameOwnerships.ownerUserId),
      )
      .where(eq(nameOwnerships.nameKey, nameKey))
      .limit(1);
    return NextResponse.json(
      {
        name,
        available: !ownership,
        reserved: ownership?.reserved ?? false,
        ownedByMe: Boolean(viewerId && ownership?.ownerUserId === viewerId),
        ownerMembershipNumber: ownership?.ownerMembershipNumber ?? null,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Name ownership lookup failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error && error.message.includes("DATABASE_URL")
            ? error.message
            : "İsim sahipliği şu anda sorgulanamıyor.",
      },
      { status: 503 },
    );
  }
}

export async function POST() {
  return NextResponse.json(
    {
      error:
        "İsim satın alma işlemi yalnızca kullanıcının kendi profil sayfasından yapılabilir.",
    },
    { status: 405, headers: { Allow: "GET" } },
  );
}
