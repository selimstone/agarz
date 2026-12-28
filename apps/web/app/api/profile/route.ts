import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, max } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  nameOwnerships,
  playerProfiles,
  playerRecords,
  users,
} from "@agarz/database/schema";
import { signAvatarUrl } from "@/lib/avatar-storage";
import { recordAccountActivity } from "@/lib/activity-log";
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
    recordDisplayName: z
      .string()
      .trim()
      .min(3)
      .max(24)
      .regex(/^[\p{L}\p{N}_ .-]+$/u)
      .refine((value) => value.normalize("NFKC").toLowerCase() !== "guest")
      .optional(),
    bio: z.string().trim().max(500).optional(),
    isPublic: z.boolean().optional(),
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
        recordDisplayName: playerProfiles.recordDisplayName,
        recordDisplayNameCustomized: playerProfiles.recordDisplayNameCustomized,
        membershipNumber: playerProfiles.membershipNumber,
        profileCode: playerProfiles.profileCode,
        isPublic: playerProfiles.isPublic,
        bio: playerProfiles.bio,
        avatarPath: playerProfiles.avatarUrl,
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

    const [[stats], wins] = await Promise.all([
      db
        .select({
          wins: count(playerRecords.id),
          bestScore: max(playerRecords.score),
        })
        .from(playerRecords)
        .where(
          and(eq(playerRecords.userId, user.id), eq(playerRecords.rank, 1)),
        ),
      db
        .select({
          id: playerRecords.id,
          roomId: playerRecords.roomId,
          score: playerRecords.score,
          createdAt: playerRecords.createdAt,
        })
        .from(playerRecords)
        .where(
          and(eq(playerRecords.userId, user.id), eq(playerRecords.rank, 1)),
        )
        .orderBy(desc(playerRecords.createdAt)),
    ]);

    return NextResponse.json(
      {
        profile: {
          ...profile,
          avatarUrl: await signAvatarUrl(profile.avatarPath),
          email: user.email,
          stats: { wins: stats?.wins ?? 0, bestScore: stats?.bestScore ?? 0 },
          wins,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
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
    const [previous] = await db
      .select({
        publicName: playerProfiles.publicName,
        recordDisplayName: playerProfiles.recordDisplayName,
        recordDisplayNameCustomized: playerProfiles.recordDisplayNameCustomized,
        bio: playerProfiles.bio,
        isPublic: playerProfiles.isPublic,
      })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, user.id))
      .limit(1);

    if (parsed.data.publicName !== undefined) {
      const normalizedName = parsed.data.publicName.normalize("NFKC");
      const [ownedName] = await db
        .select({ id: nameOwnerships.id })
        .from(nameOwnerships)
        .where(
          and(
            eq(nameOwnerships.nameKey, normalizedName.toLowerCase()),
            eq(nameOwnerships.ownerUserId, user.id),
            eq(nameOwnerships.reserved, false),
          ),
        )
        .limit(1);
      if (!ownedName)
        return NextResponse.json(
          {
            error: "Bu oyuncu adını kullanmak için önce ismi satın almalısın.",
          },
          { status: 403 },
        );
    }

    const [updated] = await db
      .update(playerProfiles)
      .set({
        ...(parsed.data.publicName !== undefined
          ? { publicName: parsed.data.publicName }
          : {}),
        ...(parsed.data.recordDisplayName !== undefined
          ? {
              recordDisplayName: parsed.data.recordDisplayName,
              recordDisplayNameCustomized: true,
            }
          : {}),
        ...(parsed.data.bio !== undefined
          ? { bio: parsed.data.bio || null }
          : {}),
        ...(parsed.data.isPublic !== undefined
          ? { isPublic: parsed.data.isPublic }
          : {}),
        updatedAt: new Date(),
      })
      .where(eq(playerProfiles.userId, user.id))
      .returning({
        publicName: playerProfiles.publicName,
        recordDisplayName: playerProfiles.recordDisplayName,
        recordDisplayNameCustomized: playerProfiles.recordDisplayNameCustomized,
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
    await recordAccountActivity({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "profile.update",
      targetType: "player_profile",
      targetId: user.id,
      source: "home_profile",
      beforeState: previous ?? null,
      afterState: updated,
    });
    return NextResponse.json({ success: true, profile: updated });
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return NextResponse.json(
        { error: "Bu oyuncu adı zaten kullanılıyor." },
        { status: 409 },
      );
    console.error("Profile update failed", error);
    return NextResponse.json(
      { error: "Profil güncellenemedi." },
      { status: 503 },
    );
  }
}
