import { NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, skins } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const items = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        ownerName: playerProfiles.publicName,
        createdAt: skins.createdAt,
      })
      .from(skins)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, skins.ownerUserId))
      .where(
        and(
          eq(skins.visibility, "public"),
          eq(skins.moderationStatus, "approved"),
          eq(playerProfiles.isPublic, true),
        ),
      )
      .orderBy(desc(skins.createdAt))
      .limit(200);
    return NextResponse.json(
      { skins: items },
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
