import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { matches, playerRecords } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Maç geçmişini görmek için giriş yapmalısın." },
      { status: 401 },
    );

  try {
    const records = await db
      .select({
        recordId: playerRecords.id,
        matchId: matches.id,
        roomId: matches.roomId,
        score: playerRecords.score,
        rank: playerRecords.rank,
        playerName: playerRecords.playerName,
        matchStartedAt: matches.startedAt,
        matchEndedAt: matches.endedAt,
        result: matches.result,
        createdAt: playerRecords.createdAt,
      })
      .from(playerRecords)
      .innerJoin(matches, eq(matches.id, playerRecords.matchId))
      .where(eq(playerRecords.userId, user.id))
      .orderBy(desc(matches.startedAt))
      .limit(50);

    return NextResponse.json(
      { matches: records },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Player match history lookup failed", error);
    return NextResponse.json(
      { error: "Maç geçmişi alınamadı." },
      { status: 503 },
    );
  }
}
