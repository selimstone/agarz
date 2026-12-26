import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles } from "@agarz/database/schema";
import {
  deleteAvatarObject,
  signAvatarUrl,
  uploadAvatarObject,
} from "@/lib/avatar-storage";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";
import { recordAccountActivity } from "@/lib/activity-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_AVATAR_BYTES = 5 * 1024 * 1024;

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
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  let user: Awaited<ReturnType<typeof getRequestUser>>;
  try {
    user = await getRequestUser(request);
  } catch (error) {
    console.error(
      "Avatar session validation could not reach the database",
      error,
    );
    return NextResponse.json(
      {
        error:
          "Oturum doğrulaması için veritabanına ulaşılamıyor. Bağlantı yeniden kurulduğunda tekrar dene.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!user)
    return NextResponse.json(
      { error: "Profil fotoğrafı yüklemek için giriş yapmalısın." },
      { status: 401 },
    );

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_AVATAR_BYTES + 64 * 1024
  )
    return NextResponse.json(
      { error: "Görsel en fazla 5 MB olabilir." },
      { status: 413 },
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
  const file = form.get("avatar");
  if (!(file instanceof File))
    return NextResponse.json(
      { error: "Profil fotoğrafı dosyası bulunamadı." },
      { status: 400 },
    );
  if (file.size < 1 || file.size > MAX_AVATAR_BYTES)
    return NextResponse.json(
      { error: "Görsel en fazla 5 MB olabilir." },
      { status: 413 },
    );

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = imageType(bytes);
  if (!contentType || (file.type && file.type !== contentType))
    return NextResponse.json(
      {
        error:
          "Yalnızca doğrulanmış JPG, PNG veya WebP görselleri yüklenebilir.",
      },
      { status: 415 },
    );

  const extension =
    contentType === "image/jpeg"
      ? "jpg"
      : contentType === "image/png"
        ? "png"
        : "webp";
  const objectName = `${randomUUID()}.${extension}`;

  let objectPath: string | null = null;
  let profileUpdated = false;
  try {
    objectPath = await uploadAvatarObject(
      user.id,
      objectName,
      bytes,
      contentType,
    );
    const signedAvatarUrl = await signAvatarUrl(objectPath);
    if (!signedAvatarUrl)
      throw new Error(
        "Fotoğraf depolandı ancak güvenli görüntüleme bağlantısı oluşturulamadı. Storage anahtarlarını ve bucket ayarlarını kontrol et.",
      );
    const [previous] = await db
      .select({ avatarUrl: playerProfiles.avatarUrl })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);
    const [updated] = await db
      .update(playerProfiles)
      .set({ avatarUrl: objectPath, updatedAt: new Date() })
      .where(eq(playerProfiles.userId, user.id))
      .returning({ avatarUrl: playerProfiles.avatarUrl });
    if (!updated) {
      await deleteAvatarObject(objectPath);
      return NextResponse.json(
        { error: "Profil bulunamadı." },
        { status: 404 },
      );
    }
    profileUpdated = true;
    if (previous?.avatarUrl && previous.avatarUrl !== objectPath)
      await deleteAvatarObject(previous.avatarUrl);
    try {
      await recordAccountActivity({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "profile.avatar.update",
        targetType: "player_profile",
        targetId: user.id,
        source: "home_profile",
        beforeState: { avatarUrl: previous?.avatarUrl ?? null },
        afterState: { avatarUrl: objectPath },
      });
    } catch (activityError) {
      console.error(
        "Avatar activity logging failed after profile update",
        activityError,
      );
    }
    return NextResponse.json(
      { success: true, avatarUrl: signedAvatarUrl },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (objectPath && !profileUpdated) {
      try {
        await deleteAvatarObject(objectPath);
      } catch (cleanupError) {
        console.error("Orphan avatar cleanup failed", cleanupError);
      }
    }
    console.error("Profile avatar upload failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Profil fotoğrafı yüklenemedi.",
      },
      { status: 503 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  let user: Awaited<ReturnType<typeof getRequestUser>>;
  try {
    user = await getRequestUser(request);
  } catch (error) {
    console.error("Avatar removal session validation failed", error);
    return NextResponse.json(
      { error: "Oturum doğrulanamadı. Lütfen tekrar dene." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!user)
    return NextResponse.json(
      { error: "Profil fotoğrafını kaldırmak için giriş yapmalısın." },
      { status: 401 },
    );
  try {
    const [previous] = await db
      .select({ avatarUrl: playerProfiles.avatarUrl })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);
    await db
      .update(playerProfiles)
      .set({ avatarUrl: null, updatedAt: new Date() })
      .where(eq(playerProfiles.userId, user.id));
    await deleteAvatarObject(previous?.avatarUrl);
    if (previous?.avatarUrl) {
      try {
        await recordAccountActivity({
          actorUserId: user.id,
          subjectUserId: user.id,
          action: "profile.avatar.remove",
          targetType: "player_profile",
          targetId: user.id,
          source: "home_profile",
          beforeState: { avatarUrl: previous.avatarUrl },
          afterState: { avatarUrl: null },
        });
      } catch (activityError) {
        console.error("Avatar removal activity logging failed", activityError);
      }
    }
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Profile avatar removal failed", error);
    return NextResponse.json(
      { error: "Profil fotoğrafı kaldırılamadı." },
      { status: 503 },
    );
  }
}
