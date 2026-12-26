import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { matchFrames, matches } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ matchId: string }> },
) {
  const { matchId } = await context.params;
  if (!z.string().uuid().safeParse(matchId).success) {
    return NextResponse.json(
      { error: "Geçersiz replay kimliği." },
      { status: 400 },
    );
  }

  try {
    const [match] = await db
      .select({
        id: matches.id,
        roomId: matches.roomId,
        startedAt: matches.startedAt,
        endedAt: matches.endedAt,
        result: matches.result,
      })
      .from(matches)
      .where(
        and(
          eq(matches.id, matchId),
          sql`${matches.result}->>'status' = 'completed'`,
        ),
      )
      .limit(1);
    if (!match || !match.endedAt)
      return NextResponse.json(
        { error: "Tamamlanmış maç bulunamadı." },
        { status: 404 },
      );

    const frames = await db
      .select({
        frameNumber: matchFrames.frameNumber,
        capturedAt: matchFrames.capturedAt,
        state: matchFrames.state,
      })
      .from(matchFrames)
      .where(eq(matchFrames.matchId, matchId))
      .orderBy(asc(matchFrames.frameNumber))
      .limit(180);
    return NextResponse.json(
      { match, frames },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Replay frame lookup failed", error);
    return NextResponse.json(
      { error: "Replay verileri alınamadı." },
      { status: 503 },
    );
  }
}
