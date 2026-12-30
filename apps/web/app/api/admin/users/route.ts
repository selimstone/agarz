import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, ilike, inArray, isNull, or, gt, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  adminRoles,
  bans,
  playerProfiles,
  users,
  walletBalances,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
  ]);
  if (!access.ok) return access.response;

  const term = (request.nextUrl.searchParams.get("q") ?? "")
    .trim()
    .slice(0, 80);
  try {
    const where = term
      ? or(
          ilike(users.email, `%${term}%`),
          ilike(playerProfiles.publicName, `%${term}%`),
          ilike(playerProfiles.profileCode, `%${term}%`),
          ilike(sql`${playerProfiles.membershipNumber}::text`, `%${term}%`),
        )
      : undefined;
    const rows = await db
      .select({
        id: users.id,
        email: users.email,
        status: users.status,
        isTemporary: users.isTemporary,
        temporaryExpiresAt: users.temporaryExpiresAt,
        publicName: playerProfiles.publicName,
        membershipNumber: playerProfiles.membershipNumber,
        profileCode: playerProfiles.profileCode,
        isPublic: playerProfiles.isPublic,
        goldBalance: walletBalances.gold,
        createdAt: users.createdAt,
      })
      .from(users)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, users.id))
      .leftJoin(walletBalances, eq(walletBalances.userId, users.id))
      .where(where)
      .orderBy(desc(users.createdAt))
      .limit(50);

    const ids = rows.map((row) => row.id);
    const [activeBans, adminAssignments] = ids.length
      ? await Promise.all([
          db
            .select({ userId: bans.userId })
            .from(bans)
            .where(
              and(
                inArray(bans.userId, ids),
                isNull(bans.revokedAt),
                or(isNull(bans.expiresAt), gt(bans.expiresAt, new Date())),
              ),
            ),
          db
            .select({ userId: adminRoles.userId, role: adminRoles.role })
            .from(adminRoles)
            .where(inArray(adminRoles.userId, ids)),
        ])
      : [[], []];
    const banned = new Set(activeBans.map((ban) => ban.userId));
    const admins = new Set(
      adminAssignments.map((assignment) => assignment.userId),
    );
    const canModerate = access.roles.some((role) =>
      ["owner", "administrator", "moderator"].includes(role),
    );

    return NextResponse.json(
      {
        permissions: {
          canModerate,
          canManageWallet: access.roles.some((role) =>
            ["owner", "administrator"].includes(role),
          ),
        },
        users: rows.map((row) => ({
          ...row,
          isBanned: banned.has(row.id),
          isAdmin: admins.has(row.id),
          roles: adminAssignments
            .filter((assignment) => assignment.userId === row.id)
            .map((assignment) => assignment.role),
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin user search failed", error);
    return NextResponse.json(
      { error: "Kullanıcılar alınamadı." },
      { status: 500 },
    );
  }
}
