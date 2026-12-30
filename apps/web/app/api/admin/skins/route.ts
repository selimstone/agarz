import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, skins } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { signPrivateSkinUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
    "support",
  ]);
  if (!access.ok) return access.response;
  try {
    const rows = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        visibility: skins.visibility,
        moderationStatus: skins.moderationStatus,
        priceGold: skins.priceGold,
        ownerUserId: skins.ownerUserId,
        createdAt: skins.createdAt,
        ownerName: playerProfiles.publicName,
      })
      .from(skins)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, skins.ownerUserId))
      .where(
        and(
          eq(skins.source, "user_upload"),
          eq(skins.moderationStatus, "pending"),
        ),
      )
      .orderBy(asc(skins.createdAt))
      .limit(100);

    const skinsWithSignedImages = await Promise.all(
      rows.map(async (skin) => {
        const imageUrl = await signPrivateSkinUrl(skin.imageUrl);
        if (!imageUrl)
          throw new Error("Skin görseli için Storage URL imzalanamadı.");
        return { ...skin, imageUrl };
      }),
    );
    return NextResponse.json(
      {
        skins: skinsWithSignedImages,
        permissions: {
          canModerate: access.roles.some((role) =>
            ["owner", "administrator", "moderator", "support"].includes(role),
          ),
          canUploadCatalog: access.roles.some((role) =>
            ["owner", "administrator"].includes(role),
          ),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin skin queue failed", error);
    return NextResponse.json(
      { error: "Skin onay kuyruğu alınamadı." },
      { status: 503 },
    );
  }
}
