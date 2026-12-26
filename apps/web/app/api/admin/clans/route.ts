import { NextRequest, NextResponse } from "next/server";
import { count, desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  clanMembers,
  clans,
  playerProfiles,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  try {
    const rows = await db
      .select({
        id: clans.id,
        name: clans.name,
        tag: clans.tag,
        ownerUserId: clans.ownerUserId,
        ownerName: playerProfiles.publicName,
        createdAt: clans.createdAt,
        memberCount: count(clanMembers.userId),
      })
      .from(clans)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clans.ownerUserId))
      .leftJoin(clanMembers, eq(clanMembers.clanId, clans.id))
      .groupBy(clans.id, playerProfiles.publicName)
      .orderBy(desc(clans.createdAt))
      .limit(200);
    return NextResponse.json(
      { clans: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin clan list failed", error);
    return NextResponse.json({ error: "Klanlar alınamadı." }, { status: 503 });
  }
}
