import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, skins } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
    "support",
    "auditor",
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
      .where(eq(skins.moderationStatus, "pending"))
      .orderBy(asc(skins.createdAt))
      .limit(100);

    return NextResponse.json(
      {
        skins: rows,
        permissions: {
          canModerate: access.roles.some((role) =>
            ["owner", "administrator", "moderator"].includes(role),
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
