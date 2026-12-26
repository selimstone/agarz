import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { clanMembers, clans } from "@agarz/database/schema";
import {
  deleteClanImageObject,
  signClanImageUrl,
  uploadClanImageObject,
} from "@/lib/avatar-storage";
import {
  getRequestUser,
  isSameOriginRequest,
} from "@/lib/auth-session";
import { recordAccountActivity } from "@/lib/activity-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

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
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klan görseli yüklemek için giriş yapmalısın." },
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
  const file = form.get("image");
  if (!(file instanceof File))
    return NextResponse.json(
      { error: "Klan görseli dosyası bulunamadı." },
      { status: 400 },
    );
  if (file.size < 1 || file.size > MAX_IMAGE_BYTES)
    return NextResponse.json(
      { error: "Klan görseli en fazla 5 MB olabilir." },
      { status: 413 },
    );

  const [membership] = await db
    .select({ clanId: clanMembers.clanId, role: clanMembers.role })
    .from(clanMembers)
    .where(eq(clanMembers.userId, user.id))
    .limit(1);
  if (!membership || membership.role !== "leader")
    return NextResponse.json(
      { error: "Klan görselini yalnızca klan lideri değiştirebilir." },
      { status: 403 },
    );

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType || file.type !== contentType)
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
    const [clan] = await db
      .select({ imageUrl: clans.imageUrl, clanNumber: clans.clanNumber })
      .from(clans)
      .where(eq(clans.id, membership.clanId))
      .limit(1);
    if (!clan)
      return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });

    objectPath = await uploadClanImageObject(
      membership.clanId,
      randomUUID() + "." + extension,
      bytes,
      contentType,
    );
    const [updated] = await db
      .update(clans)
      .set({ imageUrl: objectPath })
      .where(eq(clans.id, membership.clanId))
      .returning({ imageUrl: clans.imageUrl });
    if (!updated) {
      await deleteClanImageObject(objectPath);
      return NextResponse.json(
        { error: "Klan görseli kaydedilemedi." },
        { status: 503 },
      );
    }

    if (clan.imageUrl && clan.imageUrl !== objectPath)
      await deleteClanImageObject(clan.imageUrl);

    await recordAccountActivity({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "clan.image.update",
      targetType: "clan",
      targetId: String(clan.clanNumber),
      source: "clan_management",
      beforeState: { imageUrl: clan.imageUrl },
      afterState: { imageUrl: objectPath },
    });

    return NextResponse.json({
      success: true,
      clanNumber: String(clan.clanNumber),
      imageUrl: await signClanImageUrl(updated.imageUrl),
    });
  } catch (error) {
    if (objectPath) await deleteClanImageObject(objectPath);
    console.error("Clan image upload failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Klan görseli yüklenemedi.",
      },
      { status: 503 },
    );
  }
}
