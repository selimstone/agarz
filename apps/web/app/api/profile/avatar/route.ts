import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles } from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";
import {
  createAvatarSignedUrl,
  uploadAvatarObject,
} from "@/lib/supabase-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  }
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Fotoğraf yüklemek için giriş yapmalısın." },
      { status: 401 },
    );
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 5_500_000) {
    return NextResponse.json(
      { error: "Profil fotoğrafı isteği 5 MB sınırını aşıyor." },
      { status: 413 },
    );
  }
  try {
    const form = await request.formData();
    const file = form.get("avatar");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "Bir profil fotoğrafı seçmelisin." },
        { status: 400 },
      );
    }
    const path = await uploadAvatarObject(user.id, file);
    const [profile] = await db
      .update(playerProfiles)
      .set({ avatarUrl: path, updatedAt: new Date() })
      .where(eq(playerProfiles.userId, user.id))
      .returning({ avatarUrl: playerProfiles.avatarUrl });
    if (!profile) {
      return NextResponse.json(
        { error: "Profil bulunamadı." },
        { status: 404 },
      );
    }
    return NextResponse.json({
      success: true,
      avatarUrl: await createAvatarSignedUrl(profile.avatarUrl),
    });
  } catch (error) {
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
