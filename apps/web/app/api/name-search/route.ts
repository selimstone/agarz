import { NextRequest, NextResponse } from "next/server";
import { ilike } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { playerProfiles } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const querySchema = z
  .string()
  .trim()
  .min(3)
  .max(24)
  .regex(/^[\p{L}\p{N}_-]+$/u);

export async function GET(request: NextRequest) {
  const parsed = querySchema.safeParse(
    request.nextUrl.searchParams.get("name") ?? "",
  );
  if (!parsed.success) {
    return NextResponse.json(
      { error: "3–24 karakterlik geçerli bir oyuncu adı gir." },
      { status: 400 },
    );
  }
  try {
    const exactProfiles = await db
      .select({ publicName: playerProfiles.publicName })
      .from(playerProfiles)
      .where(ilike(playerProfiles.publicName, parsed.data))
      .limit(1);
    const profiles = await db
      .select({
        publicName: playerProfiles.publicName,
        membershipNumber: playerProfiles.membershipNumber,
        profileCode: playerProfiles.profileCode,
        isPublic: playerProfiles.isPublic,
      })
      .from(playerProfiles)
      .where(ilike(playerProfiles.publicName, "%" + parsed.data + "%"))
      .limit(12);
    return NextResponse.json(
      {
        query: parsed.data,
        matches: profiles.map((profile) => ({
          ...profile,
          profileUrl: "/profile/" + profile.membershipNumber,
          status: "registered" as const,
        })),
        exactMatch: profiles.some(
          (profile) =>
            profile.publicName.toLocaleLowerCase("tr-TR") ===
            parsed.data.toLocaleLowerCase("tr-TR"),
        ),
        salesEnabled: false,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Player name search failed", error);
    return NextResponse.json(
      { error: "İsim araması şu anda kullanılamıyor." },
      { status: 503 },
    );
  }
}
