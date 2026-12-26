import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { bans, playerProfiles, users } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
    "support",
    "auditor",
  ]);
  if (!access.ok) return access.response;

  const { userId } = await context.params;
  if (!z.string().uuid().safeParse(userId).success) {
    return NextResponse.json(
      { error: "Geçersiz kullanıcı kimliği." },
      { status: 400 },
    );
  }

  try {
    const rows = await db
      .select({
        id: bans.id,
        reason: bans.reason,
        expiresAt: bans.expiresAt,
        revokedAt: bans.revokedAt,
        createdAt: bans.createdAt,
        actorUserId: bans.actorUserId,
        actorName: playerProfiles.publicName,
        actorEmail: users.email,
      })
      .from(bans)
      .innerJoin(users, eq(users.id, bans.actorUserId))
      .leftJoin(playerProfiles, eq(playerProfiles.userId, bans.actorUserId))
      .where(eq(bans.userId, userId))
      .orderBy(desc(bans.createdAt))
      .limit(100);

    const now = new Date();
    return NextResponse.json(
      {
        bans: rows.map((row) => ({
          ...row,
          state: row.revokedAt
            ? "revoked"
            : row.expiresAt && row.expiresAt <= now
              ? "expired"
              : "active",
          actorName: row.actorName ?? row.actorEmail ?? "Unknown administrator",
        })),
        permissions: {
          canModerate: access.roles.some((role) =>
            ["owner", "administrator", "moderator"].includes(role),
          ),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Ban history lookup failed", error);
    return NextResponse.json(
      { error: "Ban geçmişi alınamadı." },
      { status: 503 },
    );
  }
}
