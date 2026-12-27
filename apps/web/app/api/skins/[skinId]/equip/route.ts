import { NextRequest, NextResponse } from "next/server";
import { and, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  playerProfiles,
  skins,
} from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ skinId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const { skinId } = await context.params;
  if (!z.string().uuid().safeParse(skinId).success)
    return NextResponse.json({ error: "Geçersiz skin." }, { status: 400 });

  try {
    const [skin] = await db
      .select({ id: skins.id })
      .from(skins)
      .where(
        and(
          eq(skins.id, skinId),
          eq(skins.isActive, true),
          eq(skins.moderationStatus, "approved"),
          or(eq(skins.ownerUserId, user.id), eq(skins.visibility, "public")),
        ),
      )
      .limit(1);
    if (!skin)
      return NextResponse.json(
        {
          error:
            "Yalnızca sahip olduğun ve onaylanmış skinleri kuşanabilirsin.",
        },
        { status: 404 },
      );

    const [previous] = await db
      .select({ equippedSkinId: playerProfiles.equippedSkinId })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);
    await db
      .update(playerProfiles)
      .set({
        equippedSkinId: skin.id,
        updatedAt: new Date(),
      })
      .where(eq(playerProfiles.userId, user.id));
    await db.insert(accountActivityLogs).values({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "skin.equip",
      targetType: "skin",
      targetId: skin.id,
      source: "private_skins",
      beforeState: { equippedSkinId: previous?.equippedSkinId ?? null },
      afterState: { equippedSkinId: skin.id },
    });
    return NextResponse.json({ success: true, equippedSkinId: skin.id });
  } catch (error) {
    console.error("Skin equip failed", error);
    return NextResponse.json({ error: "Skin kuşanılamadı." }, { status: 503 });
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  try {
    const [previous] = await db
      .select({ equippedSkinId: playerProfiles.equippedSkinId })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);
    await db
      .update(playerProfiles)
      .set({
        equippedSkinId: null,
        updatedAt: new Date(),
      })
      .where(eq(playerProfiles.userId, user.id));
    await db.insert(accountActivityLogs).values({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "skin.unequip",
      targetType: "skin",
      targetId: previous?.equippedSkinId ?? "none",
      source: "private_skins",
      beforeState: { equippedSkinId: previous?.equippedSkinId ?? null },
      afterState: { equippedSkinId: null },
    });
    return NextResponse.json({ success: true, equippedSkinId: null });
  } catch (error) {
    console.error("Skin unequip failed", error);
    return NextResponse.json({ error: "Skin çıkarılamadı." }, { status: 503 });
  }
}
