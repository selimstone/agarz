import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  adminAuditLog,
  skins,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import {
  deletePrivateSkinObject,
  uploadPrivateSkinObject,
} from "@/lib/avatar-storage";
import { isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_IMAGE_BYTES = 5 * 1024 * 1024;

function detectImageType(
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
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return NextResponse.json(
      { error: "Geçerli bir dosya formu gönder." },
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
      { error: "Genel kataloğa eklenecek skin dosyası seçilmedi." },
      { status: 400 },
    );
  if (file.size < 1 || file.size > MAX_IMAGE_BYTES)
    return NextResponse.json(
      { error: "Skin dosyası en fazla 5 MB olabilir." },
      { status: 413 },
    );

  const bytes = new Uint8Array(await file.arrayBuffer());
  const contentType = detectImageType(bytes);
  if (!contentType || file.type !== contentType)
    return NextResponse.json(
      {
        error:
          "Yalnızca doğrulanmış JPG, PNG veya WebP dosyaları kabul edilir.",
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
      access.user.id,
      randomUUID() + "." + extension,
      bytes,
      contentType,
    );

    const created = await db.transaction(async (tx) => {
      const [skin] = await tx
        .insert(skins)
        .values({
          ownerUserId: access.user.id,
          name,
          imageUrl: objectPath!,
          source: "admin_catalog",
          visibility: "public",
          moderationStatus: "approved",
          priceGold: 0,
        })
        .returning({
          id: skins.id,
          name: skins.name,
          imageUrl: skins.imageUrl,
          source: skins.source,
        });
      if (!skin) throw new Error("Skin database row was not created");

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "skin.catalog.upload",
        targetType: "skin",
        targetId: skin.id,
        reason: "Admin tarafından genel skin kataloğuna dosya yüklendi.",
        afterState: {
          name: skin.name,
          imageUrl: skin.imageUrl,
          source: skin.source,
          visibility: "public",
          moderationStatus: "approved",
        },
      });
      await tx.insert(accountActivityLogs).values({
        actorUserId: access.user.id,
        subjectUserId: access.user.id,
        action: "skin.catalog.upload",
        targetType: "skin",
        targetId: skin.id,
        source: "admin_skin_catalog",
        afterState: {
          name: skin.name,
          imageUrl: skin.imageUrl,
          visibility: "public",
          moderationStatus: "approved",
        },
      });
      return skin;
    });

    return NextResponse.json(
      {
        success: true,
        skin: {
          ...created,
          message:
            "Skin genel kataloğa eklendi ve /skins sayfasında yayınlandı.",
        },
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if (objectPath) await deletePrivateSkinObject(objectPath);
    console.error("Admin catalog skin upload failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error
            ? error.message
            : "Genel skin kataloğuna yükleme başarısız.",
      },
      { status: 503 },
    );
  }
}
