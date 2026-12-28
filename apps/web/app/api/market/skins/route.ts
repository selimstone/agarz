import { NextResponse } from "next/server";
import { and, desc, eq, gt, inArray, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { adminRoles, skins } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const catalogOwners = await db
      .select({ userId: adminRoles.userId })
      .from(adminRoles)
      .where(inArray(adminRoles.role, ["owner", "administrator"]));
    const ownerIds = [...new Set(catalogOwners.map((row) => row.userId))];
    if (!ownerIds.length)
      return NextResponse.json(
        { listings: [] },
        { headers: { "Cache-Control": "no-store" } },
      );
    const listings = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        priceGold: skins.priceGold,
        ownerUserId: skins.ownerUserId,
        sellerName: sql<string>`'AGARZ'`.as("sellerName"),
        createdAt: skins.createdAt,
      })
      .from(skins)
      .where(
        and(
          inArray(skins.ownerUserId, ownerIds),
          eq(skins.visibility, "public"),
          eq(skins.moderationStatus, "approved"),
          eq(skins.isActive, true),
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
    console.error("Official skin catalog lookup failed", error);
    return NextResponse.json(
      { error: "Skin galerisi şu anda kullanılamıyor." },
      { status: 503 },
    );
  }
}
