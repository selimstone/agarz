import { NextResponse } from "next/server";
import { and, desc, eq, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, skins } from "@agarz/database/schema";
import { signPrivateSkinUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        ownerName: sql<string>`case when ${skins.source} = 'admin_catalog' then 'AGARZ' else coalesce(${playerProfiles.publicName}, 'Oyuncu') end`,
        createdAt: skins.createdAt,
      })
      .from(skins)
      .leftJoin(playerProfiles, eq(playerProfiles.userId, skins.ownerUserId))
      .where(
        and(
          eq(skins.visibility, "public"),
          eq(skins.moderationStatus, "approved"),
          eq(skins.isActive, true),
        ),
      )
      .orderBy(desc(skins.createdAt))
      .limit(200);
    const publicSkins = await Promise.all(
      items.map(async (skin) => {
        let imageUrl: string | null = null;
        try {
          imageUrl = await signPrivateSkinUrl(skin.imageUrl);
        } catch (error) {
          // One broken/missing Storage object must not hide every published skin.
          console.error("Skin image signing failed", skin.id, error);
        }
        return { ...skin, imageUrl };
      }),
    );
    return NextResponse.json(
      {
        skins: publicSkins,
        unavailableImages: publicSkins.filter((skin) => !skin.imageUrl).length,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Public skin gallery lookup failed", error);
    return NextResponse.json(
      { error: "Genel skin galerisi alınamadı." },
      { status: 503 },
    );
  }
}
