import { NextRequest, NextResponse } from "next/server";
import { count, eq, max, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, playerRecords } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ code: string }> },
) {
  const { code } = await context.params;
  const membershipLookup =
    request.nextUrl.searchParams.get("by") === "membership";
  if (
    !/^[a-zA-Z0-9-]{1,32}$/.test(code) ||
    (membershipLookup &&
      (!/^\\d{1,15}$/.test(code) ||
        Number(code) < 1 ||
        !Number.isSafeInteger(Number(code))))
  )
    return NextResponse.json({ error: "Profil bulunamadı." }, { status: 404 });
  try {
    const [profile] = await db
      .select({
        userId: playerProfiles.userId,
        membershipNumber: playerProfiles.membershipNumber,
        profileCode: playerProfiles.profileCode,
        publicName: playerProfiles.publicName,
        bio: playerProfiles.bio,
        avatarUrl: playerProfiles.avatarUrl,
        isPublic: playerProfiles.isPublic,
        createdAt: playerProfiles.createdAt,
      })
      .from(playerProfiles)
      .where(
        membershipLookup
          ? eq(playerProfiles.membershipNumber, Number(code))
          : eq(playerProfiles.profileCode, code),
      )
      .limit(1);
    if (!profile)
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı." },
        { status: 404 },
      );
    const viewer = await getRequestUser(request);
    if (!profile.isPublic && viewer?.id !== profile.userId) {
      return NextResponse.json(
        { private: true, message: "Bu kullanıcı profilini gizlemiş." },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    const [stats] = await db
      .select({
        records: count(),
        wins: count(sql`CASE WHEN ${playerRecords.rank} = 1 THEN 1 END`),
        bestScore: max(playerRecords.score),
      })
      .from(playerRecords)
      .where(eq(playerRecords.userId, profile.userId));
    return NextResponse.json(
      {
        private: false,
        profile: {
          membershipNumber: profile.membershipNumber,
          profileCode: profile.profileCode,
          publicName: profile.publicName,
          bio: profile.bio,
          avatarUrl: profile.avatarUrl,
          isPublic: profile.isPublic,
          createdAt: profile.createdAt,
          stats: {
            records: stats?.records ?? 0,
            wins: stats?.wins ?? 0,
            bestScore: stats?.bestScore ?? 0,
          },
        },
        isOwner: viewer?.id === profile.userId,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Public profile lookup failed", error);
    return NextResponse.json(
      { error: "Profil şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
