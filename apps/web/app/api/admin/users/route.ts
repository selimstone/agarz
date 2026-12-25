import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, inArray, isNull, or, gt } from "drizzle-orm";
import { db, bans, playerProfiles, users } from "@agarz/database";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator", "moderator", "support", "auditor"]);
  if (!access.ok) return access.response;

  const term = (request.nextUrl.searchParams.get("q") ?? "").trim().slice(0, 80);
  try {
    const where = term
      ? or(ilike(users.email, `%${term}%`), ilike(playerProfiles.publicName, `%${term}%`))
      : undefined;
    const rows = await db.select({
      id: users.id,
      email: users.email,
      status: users.status,
      publicName: playerProfiles.publicName,
      createdAt: users.createdAt,
    })
      .from(users)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, users.id))
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(50);

    const ids = rows.map((row) => row.id);
    const activeBans = ids.length
      ? await db.select({ userId: bans.userId }).from(bans).where(and(
          inArray(bans.userId, ids),
          isNull(bans.revokedAt),
          or(isNull(bans.expiresAt), gt(bans.expiresAt, new Date())),
        ))
      : [];
    const banned = new Set(activeBans.map((ban) => ban.userId));

    return NextResponse.json({
      users: rows.map((row) => ({ ...row, isBanned: banned.has(row.id) })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("Admin user search failed", error);
    return NextResponse.json({ error: "Kullanıcılar alınamadı." }, { status: 500 });
  }
}
