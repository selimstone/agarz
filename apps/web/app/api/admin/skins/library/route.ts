import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, skins } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { signPrivateSkinUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  try {
    const rows = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        source: skins.source,
        visibility: skins.visibility,
        moderationStatus: skins.moderationStatus,
        isActive: skins.isActive,
        priceGold: skins.priceGold,
        ownerUserId: skins.ownerUserId,
        createdAt: skins.createdAt,
        ownerName: playerProfiles.publicName,
      })
      .from(skins)
      .leftJoin(playerProfiles, eq(playerProfiles.userId, skins.ownerUserId))
      .orderBy(desc(skins.createdAt));

    const items = await Promise.all(
      rows.map(async (skin) => ({
        ...skin,
        imageUrl: await signPrivateSkinUrl(skin.imageUrl),
      })),
    );

    return NextResponse.json(
      { skins: items },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin skin library lookup failed", error);
    return NextResponse.json(
      { error: "Yüklenmiş skinler alınamadı." },
      { status: 503 },
    );
  }
}
