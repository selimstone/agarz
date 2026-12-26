import { NextRequest, NextResponse } from "next/server";
import { and, count, desc, eq, isNotNull, max, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { matches, playerProfiles, playerRecords } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";
import { createAvatarSignedUrl } from "@/lib/supabase-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const membershipNumber = Number(code);
  if (
    !/^\d{1,18}$/.test(code) ||
    !Number.isSafeInteger(membershipNumber) ||
    membershipNumber < 1
  ) {
    return NextResponse.json({ error: "Profil bulunamadı." }, { status: 404 });
  }

  try {
    const [profile] = await db
      .select({
        userId: playerProfiles.userId,
        membershipNumber: playerProfiles.membershipNumber,
        publicName: playerProfiles.publicName,
        bio: playerProfiles.bio,
        avatarPath: playerProfiles.avatarUrl,
        isPublic: playerProfiles.isPublic,
        createdAt: playerProfiles.createdAt,
      })
      .from(playerProfiles)
      .where(eq(playerProfiles.membershipNumber, membershipNumber))
      .limit(1);
    if (!profile) {
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı." },
        { status: 404 },
      );
    }

    const viewer = await getRequestUser(request);
    const isOwner = viewer?.id === profile.userId;
    if (!profile.isPublic && !isOwner) {
      return NextResponse.json(
        { private: true, message: "Bu kullanıcı hesabını gizlemiş." },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const winFilter = and(
      eq(playerRecords.userId, profile.userId),
      eq(playerRecords.rank, 1),
      isNotNull(matches.endedAt),
      sql.raw("matches.result->>'status' = 'completed'"),
    );
    const [[stats], wins] = await Promise.all([
      db
        .select({
          wins: count(),
          bestScore: max(playerRecords.score),
        })
        .from(playerRecords)
        .innerJoin(matches, eq(matches.id, playerRecords.matchId))
        .where(winFilter),
      db
        .select({
          matchId: playerRecords.matchId,
          roomId: playerRecords.roomId,
          score: playerRecords.score,
          achievedAt: playerRecords.createdAt,
          matchStartedAt: matches.startedAt,
        })
        .from(playerRecords)
        .innerJoin(matches, eq(matches.id, playerRecords.matchId))
        .where(winFilter)
        .orderBy(desc(matches.startedAt), desc(playerRecords.score)),
    ]);

    return NextResponse.json(
      {
        private: false,
        isOwner,
        profile: {
          membershipNumber: profile.membershipNumber,
          publicName: profile.publicName,
          bio: profile.bio,
          avatarUrl: await createAvatarSignedUrl(profile.avatarPath),
          isPublic: profile.isPublic,
          createdAt: profile.createdAt,
          stats: {
            wins: stats?.wins ?? 0,
            bestScore: Number(stats?.bestScore ?? 0),
          },
          wins: wins.map((item) => ({
            matchId: item.matchId,
            roomId: item.roomId,
            score: item.score,
            achievedAt: item.achievedAt,
            matchStartedAt: item.matchStartedAt,
          })),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Membership profile lookup failed", error);
    return NextResponse.json(
      { error: "Profil şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
