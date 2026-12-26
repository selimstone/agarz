import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, skins } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ membershipNumber: string }> },
) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const { membershipNumber: raw } = await context.params;
  const membershipNumber = Number(raw);
  if (
    !/^\d{1,18}$/.test(raw) ||
    !Number.isSafeInteger(membershipNumber) ||
    membershipNumber < 1
  ) {
    return NextResponse.json({ error: "Profil bulunamadı." }, { status: 404 });
  }
  try {
    const [profile] = await db
      .select({
        userId: playerProfiles.userId,
        equippedSkinId: playerProfiles.equippedSkinId,
      })
      .from(playerProfiles)
      .where(eq(playerProfiles.membershipNumber, membershipNumber))
      .limit(1);
    if (!profile)
      return NextResponse.json(
        { error: "Profil bulunamadı." },
        { status: 404 },
      );
    if (profile.userId !== user.id) {
      return NextResponse.json(
        {
          error:
            "Özel skinler yalnızca hesap sahibi tarafından görüntülenebilir.",
        },
        { status: 403 },
      );
    }
    const owned = await db
      .select({
        id: skins.id,
        name: skins.name,
        imageUrl: skins.imageUrl,
        visibility: skins.visibility,
        moderationStatus: skins.moderationStatus,
        priceGold: skins.priceGold,
        createdAt: skins.createdAt,
      })
      .from(skins)
      .where(eq(skins.ownerUserId, user.id))
      .orderBy(desc(skins.createdAt))
      .limit(100);
    return NextResponse.json(
      { skins: owned, equippedSkinId: profile.equippedSkinId },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Private skin page lookup failed", error);
    return NextResponse.json(
      { error: "Özel skinler alınamadı." },
      { status: 503 },
    );
  }
}
