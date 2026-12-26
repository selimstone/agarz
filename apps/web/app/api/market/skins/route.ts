import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, skins } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const listings = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        priceGold: skins.priceGold,
        ownerUserId: skins.ownerUserId,
        sellerName: playerProfiles.publicName,
        createdAt: skins.createdAt,
      })
      .from(skins)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, skins.ownerUserId))
      .where(
        and(
          eq(skins.visibility, "public"),
          eq(skins.moderationStatus, "approved"),
          gt(skins.priceGold, 0),
        ),
      )
      .orderBy(desc(skins.createdAt))
      .limit(80);

    return NextResponse.json(
      { listings },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Skin marketplace lookup failed", error);
    return NextResponse.json(
      { error: "Market şu anda kullanılamıyor." },
      { status: 503 },
    );
  }
}
