import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import { skins } from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";
import {
  deletePrivateSkinObject,
  uploadPrivateSkinObject,
} from "@/lib/avatar-storage";
import { recordAccountActivity } from "@/lib/activity-log";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const MAX_SKIN_BYTES = 5 * 1024 * 1024;
const MAX_SKIN_REQUEST_BYTES = MAX_SKIN_BYTES + 64 * 1024;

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
      { error: "Oturum doğrulanamadı. Lütfen tekrar giriş yap." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
  if (!user)
    return NextResponse.json(
      { error: "Özel skin yüklemek için giriş yapmalısın." },
      { status: 401 },
    );

  const contentLength = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(contentLength) && contentLength > MAX_SKIN_REQUEST_BYTES)
    return NextResponse.json(
      { error: "Skin görseli en fazla 5 MB olabilir." },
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
  if (!contentType || (file.type && file.type !== contentType))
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
  let skinRecordCreated = false;
  try {
    objectPath = await uploadPrivateSkinObject(
      user.id,
      randomUUID() + "." + extension,
      bytes,
      contentType,
    );

    const [created] = await db
      .insert(skins)
      .values({
        ownerUserId: user.id,
        name,
        imageUrl: objectPath,
        source: "user_upload",
        visibility: "private",
        moderationStatus: "pending",
        priceGold: 0,
      })
      .returning({ id: skins.id, name: skins.name });

    skinRecordCreated = true;
    if (!created) throw new Error("Skin kaydı veritabanına yazılamadı.");

    // Audit logging is best-effort after the durable skin record is created.
    // A logging outage must not delete the uploaded image or report a false failure.
    try {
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
        },
      });
    } catch (activityError) {
      console.error("Skin upload activity logging failed", activityError);
    }

    return NextResponse.json(
      {
        success: true,
        skin: created,
        message:
          "Skin yöneticinin onayına gönderildi. Onaylanana kadar genel galeride görünmez.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (objectPath && !skinRecordCreated) {
      try {
        await deletePrivateSkinObject(objectPath);
      } catch (cleanupError) {
        console.error(
          "Failed to clean up an orphan private skin",
          cleanupError,
        );
      }
    }
    console.error("Private skin upload failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Özel skin yüklenemedi.",
      },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
