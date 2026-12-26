import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { playerProfiles, users } from "@agarz/database/schema";
import { createAvatarSignedUrl } from "@/lib/supabase-storage";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z
  .object({
    publicName: z
      .string()
      .trim()
      .min(3)
      .max(24)
      .regex(/^[\p{L}\p{N}_-]+$/u)
      .optional(),
    bio: z.string().trim().max(500).optional(),
    isPublic: z.boolean().optional(),
    avatarUrl: z
      .union([
        z.literal(""),
        z
          .string()
          .max(160)
          .refine(
            (value) => /^[-0-9a-f]{36}\/avatar\.(jpg|png|webp)$/.test(value),
            "Profil fotoğrafı kendi Storage dosyan olmalı.",
          ),
      ])
      .optional(),
  })
  .strict()
  .refine(
    (value) => Object.values(value).some((entry) => entry !== undefined),
    "En az bir profil alanı gerekli.",
  );

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Profilini görmek için giriş yapmalısın." },
      { status: 401 },
    );
  try {
    const [profile] = await db
      .select({
        userId: playerProfiles.userId,
        publicName: playerProfiles.publicName,
        membershipNumber: playerProfiles.membershipNumber,
        profileCode: playerProfiles.profileCode,
        isPublic: playerProfiles.isPublic,
        bio: playerProfiles.bio,
        avatarUrl: playerProfiles.avatarUrl,
        equippedSkinId: playerProfiles.equippedSkinId,
        createdAt: playerProfiles.createdAt,
        updatedAt: playerProfiles.updatedAt,
        emailVerifiedAt: users.emailVerifiedAt,
      })
      .from(playerProfiles)
      .innerJoin(users, eq(users.id, playerProfiles.userId))
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);
    if (!profile)
      return NextResponse.json(
        { error: "Profil bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json(
      {
        profile: {
          ...profile,
          avatarUrl: await createAvatarSignedUrl(profile.avatarUrl),
          email: user.email,
        },
      },
      {
        headers: { "Cache-Control": "no-store" },
      },
    );
  } catch (error) {
    console.error("Profile lookup failed", error);
    return NextResponse.json(
      { error: "Profil bilgisi alınamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Profil düzenlemek için giriş yapmalısın." },
      { status: 401 },
    );
  const parsed = updateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli profil bilgileri gerekli." },
      { status: 400 },
    );

  try {
    const [updated] = await db
      .update(playerProfiles)
      .set({
        ...(parsed.data.publicName !== undefined
          ? { publicName: parsed.data.publicName }
          : {}),
        ...(parsed.data.bio !== undefined
          ? { bio: parsed.data.bio || null }
          : {}),
        ...(parsed.data.isPublic !== undefined
          ? { isPublic: parsed.data.isPublic }
          : {}),
        ...(parsed.data.avatarUrl !== undefined
          ? { avatarUrl: parsed.data.avatarUrl || null }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(playerProfiles.userId, user.id))
      .returning({
        publicName: playerProfiles.publicName,
        bio: playerProfiles.bio,
        avatarUrl: playerProfiles.avatarUrl,
        isPublic: playerProfiles.isPublic,
        updatedAt: playerProfiles.updatedAt,
      });
    if (!updated)
      return NextResponse.json(
        { error: "Profil bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ success: true, profile: updated });
  } catch (error) {
    if ((error as { code?: string }).code === "23505") {
      return NextResponse.json(
        { error: "Bu oyuncu adı zaten kullanılıyor." },
        { status: 409 },
      );
    }
    console.error("Profile update failed", error);
    return NextResponse.json(
      { error: "Profil güncellenemedi." },
      { status: 503 },
    );
  }
}
