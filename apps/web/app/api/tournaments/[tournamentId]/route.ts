import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  playerProfiles,
  tournamentEntrants,
  tournamentGames,
  tournaments,
} from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ tournamentId: string }> },
) {
  const { tournamentId } = await context.params;
  if (!z.string().uuid().safeParse(tournamentId).success)
    return NextResponse.json({ error: "Geçersiz turnuva." }, { status: 400 });
  try {
    const [tournament] = await db
      .select()
      .from(tournaments)
      .where(eq(tournaments.id, tournamentId))
      .limit(1);
    if (!tournament)
      return NextResponse.json(
        { error: "Turnuva bulunamadı." },
        { status: 404 },
      );
    const entrants = await db
      .select({
        userId: tournamentEntrants.userId,
        seed: tournamentEntrants.seed,
        joinedAt: tournamentEntrants.joinedAt,
        playerName: playerProfiles.publicName,
      })
      .from(tournamentEntrants)
      .innerJoin(
        playerProfiles,
        eq(playerProfiles.userId, tournamentEntrants.userId),
      )
      .where(eq(tournamentEntrants.tournamentId, tournamentId))
      .orderBy(asc(tournamentEntrants.seed), asc(tournamentEntrants.joinedAt));
    const games = await db
      .select({
        id: tournamentGames.id,
        roundNumber: tournamentGames.roundNumber,
        matchNumber: tournamentGames.matchNumber,
        playerOneUserId: tournamentGames.playerOneUserId,
        playerTwoUserId: tournamentGames.playerTwoUserId,
        winnerUserId: tournamentGames.winnerUserId,
        roomId: tournamentGames.roomId,
        matchId: tournamentGames.matchId,
        status: tournamentGames.status,
        playedAt: tournamentGames.playedAt,
        playerOneName: playerProfiles.publicName,
      })
      .from(tournamentGames)
      .leftJoin(
        playerProfiles,
        eq(playerProfiles.userId, tournamentGames.playerOneUserId),
      )
      .where(eq(tournamentGames.tournamentId, tournamentId))
      .orderBy(
        asc(tournamentGames.roundNumber),
        asc(tournamentGames.matchNumber),
      );

    const gameRows = await Promise.all(
      games.map(async (game) => {
        const [playerTwo] = game.playerTwoUserId
          ? await db
              .select({ publicName: playerProfiles.publicName })
              .from(playerProfiles)
              .where(eq(playerProfiles.userId, game.playerTwoUserId))
              .limit(1)
          : [];
        const [winner] = game.winnerUserId
          ? await db
              .select({ publicName: playerProfiles.publicName })
              .from(playerProfiles)
              .where(eq(playerProfiles.userId, game.winnerUserId))
              .limit(1)
          : [];
        return {
          ...game,
          playerTwoName: playerTwo?.publicName ?? null,
          winnerName: winner?.publicName ?? null,
        };
      }),
    );
    return NextResponse.json(
      {
        tournament: { ...tournament, entrantCount: entrants.length },
        entrants,
        games: gameRows,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Tournament detail lookup failed", error);
    return NextResponse.json(
      { error: "Turnuva ayrıntıları alınamadı." },
      { status: 503 },
    );
  }
}
