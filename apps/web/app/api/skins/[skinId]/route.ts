import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { playerProfiles, skins } from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";
import { deletePrivateSkinObject } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ skinId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  let user: Awaited<ReturnType<typeof getRequestUser>>;
  try {
    user = await getRequestUser(request);
  } catch {
    return NextResponse.json(
      { error: "Oturum doğrulanamadı." },
      { status: 503 },
    );
  }
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const { skinId } = await context.params;
  const payload = z
    .object({ name: z.string().trim().min(2).max(48) })
    .strict()
    .safeParse(await readJsonBody(request));
  if (!payload.success)
    return NextResponse.json(
      { error: "Geçerli bir skin adı gerekli." },
      { status: 400 },
    );
  try {
    const [updated] = await db
      .update(skins)
      .set({ name: payload.data.name })
      .where(
        and(
          eq(skins.id, skinId),
          eq(skins.ownerUserId, user.id),
          eq(skins.visibility, "private"),
        ),
      )
      .returning({ id: skins.id, name: skins.name });
    if (!updated)
      return NextResponse.json(
        { error: "Özel skin bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ success: true, skin: updated });
  } catch (error) {
    console.error("Private skin update failed", error);
    return NextResponse.json(
      { error: "Özel skin güncellenemedi." },
      { status: 503 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ skinId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  let user: Awaited<ReturnType<typeof getRequestUser>>;
  try {
    user = await getRequestUser(request);
  } catch {
    return NextResponse.json(
      { error: "Oturum doğrulanamadı." },
      { status: 503 },
    );
  }
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const { skinId } = await context.params;
  try {
    const result = await db.transaction(async (tx) => {
      const [skin] = await tx
        .select({ id: skins.id, imageUrl: skins.imageUrl })
        .from(skins)
        .where(
          and(
            eq(skins.id, skinId),
            eq(skins.ownerUserId, user.id),
            eq(skins.visibility, "private"),
          ),
        )
        .for("update")
        .limit(1);
      if (!skin) return null;
      await tx
        .update(playerProfiles)
        .set({ equippedSkinId: null, updatedAt: new Date() })
        .where(
          and(
            eq(playerProfiles.userId, user.id),
            eq(playerProfiles.equippedSkinId, skin.id),
          ),
        );
      await tx.delete(skins).where(eq(skins.id, skin.id));
      return skin;
    });
    if (!result)
      return NextResponse.json(
        { error: "Özel skin bulunamadı." },
        { status: 404 },
      );
    await deletePrivateSkinObject(result.imageUrl);
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Private skin deletion failed", error);
    return NextResponse.json(
      { error: "Özel skin silinemedi." },
      { status: 503 },
    );
  }
}
