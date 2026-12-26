import { NextRequest, NextResponse } from "next/server";
import { asc, desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { tournamentEntrants, tournaments } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: NextRequest) {
  try {
    const rows = await db
      .select()
      .from(tournaments)
      .orderBy(desc(tournaments.createdAt))
      .limit(50);
    const result = await Promise.all(
      rows.map(async (tournament) => {
        const entrants = await db
          .select({ userId: tournamentEntrants.userId })
          .from(tournamentEntrants)
          .where(eq(tournamentEntrants.tournamentId, tournament.id))
          .orderBy(asc(tournamentEntrants.joinedAt));
        return { ...tournament, entrantCount: entrants.length };
      }),
    );
    return NextResponse.json(
      { tournaments: result },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Tournament catalog lookup failed", error);
    return NextResponse.json(
      { error: "Turnuvalar alınamadı." },
      { status: 503 },
    );
  }
}
