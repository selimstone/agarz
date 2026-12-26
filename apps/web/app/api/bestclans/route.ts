import { NextResponse } from "next/server";
import { count, desc, eq, and, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { clanMembers, clans, playerRecords } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const rows = await db
      .select({
        id: clans.id,
        name: clans.name,
        tag: clans.tag,
        members: count(sql`DISTINCT ${clanMembers.userId}`),
        wins: count(playerRecords.id),
      })
      .from(clans)
      .innerJoin(clanMembers, eq(clanMembers.clanId, clans.id))
      .leftJoin(
        playerRecords,
        and(
          eq(playerRecords.userId, clanMembers.userId),
          eq(playerRecords.rank, 1),
        ),
      )
      .groupBy(clans.id, clans.name, clans.tag)
      .orderBy(
        desc(count(playerRecords.id)),
        desc(count(sql`DISTINCT ${clanMembers.userId}`)),
        desc(clans.createdAt),
      )
      .limit(100);

    return NextResponse.json(
      { clans: rows.map((row, index) => ({ ...row, rank: index + 1 })) },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Best clans lookup failed", error);
    return NextResponse.json(
      { error: "En iyi klanlar şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
