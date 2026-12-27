import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { skins, walletBalances, walletLedger } from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";
import {
  deletePrivateSkinObject,
  uploadPrivateSkinObject,
} from "@/lib/avatar-storage";
import { recordAccountActivity } from "@/lib/activity-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_SKIN_BYTES = 5 * 1024 * 1024;

function imageType(
  bytes: Uint8Array,
): "image/jpeg" | "image/png" | "image/webp" | null {
  if (
    bytes.length >= 3 &&
    bytes[0] === 0xff &&
    bytes[1] === 0xd8 &&
    bytes[2] === 0xff
  )
    return "image/jpeg";
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  )
    return "image/png";
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  let user: Awaited<ReturnType<typeof getRequestUser>>;
  try {
    user = await getRequestUser(request);
  } catch (error) {
    console.error("Private skin session lookup failed", error);
    return NextResponse.json(
      { error: "Oturum doğrulanamadı." },
      { status: 503 },
    );
  }
  if (!user)
    return NextResponse.json(
      { error: "Özel skin yüklemek için giriş yapmalısın." },
      { status: 401 },
    );

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Geçerli bir görsel dosyası seç." },
      { status: 400 },
    );
  }
  const name = String(form.get("name") ?? "").trim();
  const file = form.get("skin");
  if (name.length < 2 || name.length > 48)
    return NextResponse.json(
      { error: "Skin adı 2–48 karakter olmalı." },
      { status: 400 },
    );
  if (!(file instanceof File))
    return NextResponse.json(
      { error: "Skin dosyası bulunamadı." },
      { status: 400 },
    );
  if (file.size < 1 || file.size > MAX_SKIN_BYTES)
    return NextResponse.json(
      { error: "Skin görseli en fazla 5 MB olabilir." },
      { status: 413 },
    );

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType)
    return NextResponse.json(
      {
        error:
          "Yalnızca doğrulanmış JPG, PNG veya WebP görselleri kabul edilir.",
      },
      { status: 415 },
    );
  const extension =
    contentType === "image/jpeg"
      ? "jpg"
      : contentType === "image/png"
        ? "png"
        : "webp";
  let objectPath: string | null = null;
  try {
    objectPath = await uploadPrivateSkinObject(
      user.id,
      randomUUID() + "." + extension,
      bytes,
      contentType,
    );
    const result = await db.transaction(async (tx) => {
      await tx
        .insert(walletBalances)
        .values({ userId: user.id })
        .onConflictDoNothing();
      const [balance] = await tx
        .select({ gold: walletBalances.gold })
        .from(walletBalances)
        .where(eq(walletBalances.userId, user.id))
        .for("update")
        .limit(1);
      if (!balance || balance.gold < 1_000)
        throw new Error("INSUFFICIENT_GOLD");
      const [updatedBalance] = await tx
        .update(walletBalances)
        .set({
          gold: sql`${walletBalances.gold} - 1000`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(walletBalances.userId, user.id),
            gte(walletBalances.gold, 1_000),
          ),
        )
        .returning({ gold: walletBalances.gold });
      if (!updatedBalance) throw new Error("INSUFFICIENT_GOLD");
      const [created] = await tx
        .insert(skins)
        .values({
          ownerUserId: user.id,
          name,
          imageUrl: objectPath!,
          source: "user_upload",
          visibility: "private",
          moderationStatus: "pending",
          priceGold: 0,
        })
        .returning({ id: skins.id, name: skins.name });
      if (!created) throw new Error("SKIN_CREATE_FAILED");
      await tx.insert(walletLedger).values({
        userId: user.id,
        actorUserId: user.id,
        currency: "gold",
        entryType: "debit",
        amount: 1_000,
        balanceAfter: updatedBalance.gold,
        reason: "Özel skin yükleme ücreti",
        referenceId: created.id,
      });
      return { skin: created, goldBalance: updatedBalance.gold };
    });
    const created = result.skin;
    await recordAccountActivity({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "skin.upload",
      targetType: "skin",
      targetId: created.id,
      source: "private_skins",
      afterState: {
        name,
        imageUrl: objectPath,
        moderationStatus: "pending",
        chargedGold: 1_000,
        balanceAfter: result.goldBalance,
      },
    }).catch((activityError) => {
      console.error("Private skin activity log failed", activityError);
    });
    return NextResponse.json(
      {
        success: true,
        skin: created,
        goldBalance: result.goldBalance,
        message:
          "Skin yöneticinin onayına gönderildi. 1.000 Gold tahsil edildi; onaylanana kadar genel galeride görünmez.",
      },
      { status: 201 },
    );
  } catch (error) {
    if (objectPath) await deletePrivateSkinObject(objectPath);
    if (error instanceof Error && error.message === "INSUFFICIENT_GOLD")
      return NextResponse.json(
        { error: "Özel skin yüklemek için en az 1.000 Gold bakiyen olmalı." },
        { status: 400 },
      );
    console.error("Private skin upload failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Özel skin yüklenemedi.",
      },
      { status: 503 },
    );
  }
}
