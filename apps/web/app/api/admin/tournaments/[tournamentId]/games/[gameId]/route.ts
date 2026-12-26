import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  tournamentGames,
  tournaments,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    winnerUserId: z.string().uuid(),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ tournamentId: string; gameId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
  ]);
  if (!access.ok) return access.response;
  const { tournamentId, gameId } = await context.params;
  if (
    !z.string().uuid().safeParse(tournamentId).success ||
    !z.string().uuid().safeParse(gameId).success
  ) {
    return NextResponse.json(
      { error: "Geçersiz turnuva veya maç kimliği." },
      { status: 400 },
    );
  }
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli kazanan oyuncu kimliği gerekli." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [tournament] = await tx
        .select({ id: tournaments.id, status: tournaments.status })
        .from(tournaments)
        .where(eq(tournaments.id, tournamentId))
        .for("update")
        .limit(1);
      if (!tournament) return { error: "tournament" as const };
      if (tournament.status !== "running")
        return { error: "not-running" as const };

      const [game] = await tx
        .select()
        .from(tournamentGames)
        .where(
          and(
            eq(tournamentGames.id, gameId),
            eq(tournamentGames.tournamentId, tournamentId),
          ),
        )
        .for("update")
        .limit(1);
      if (!game) return { error: "game" as const };
      if (game.status !== "pending") return { error: "played" as const };
      if (
        ![game.playerOneUserId, game.playerTwoUserId].includes(
          parsed.data.winnerUserId,
        )
      ) {
        return { error: "winner" as const };
      }

      const playedAt = new Date();
      await tx
        .update(tournamentGames)
        .set({
          winnerUserId: parsed.data.winnerUserId,
          status: "completed",
          playedAt,
        })
        .where(eq(tournamentGames.id, gameId));

      const roundGames = await tx
        .select()
        .from(tournamentGames)
        .where(
          and(
            eq(tournamentGames.tournamentId, tournamentId),
            eq(tournamentGames.roundNumber, game.roundNumber),
          ),
        )
        .orderBy(asc(tournamentGames.matchNumber));
      const completeRound = roundGames.every(
        (item) => item.id === gameId || item.status === "completed",
      );
      let nextRoundMatchCount = 0;
      let championUserId: string | null = null;
      if (completeRound) {
        const winners = roundGames
          .map((item) =>
            item.id === gameId ? parsed.data.winnerUserId : item.winnerUserId,
          )
          .filter((value): value is string => Boolean(value));
        if (winners.length === 1) {
          championUserId = winners[0]!;
          await tx
            .update(tournaments)
            .set({
              status: "completed",
              endedAt: playedAt,
              updatedAt: playedAt,
            })
            .where(eq(tournaments.id, tournamentId));
        } else if (winners.length >= 2 && winners.length % 2 === 0) {
          const nextRound = game.roundNumber + 1;
          const nextGames = [];
          for (let index = 0; index < winners.length; index += 2) {
            const nextGameId = randomUUID();
            nextGames.push({
              id: nextGameId,
              tournamentId,
              roundNumber: nextRound,
              matchNumber: index / 2 + 1,
              playerOneUserId: winners[index]!,
              playerTwoUserId: winners[index + 1]!,
              roomId: `tournament-${nextGameId}`,
            });
          }
          await tx.insert(tournamentGames).values(nextGames);
          nextRoundMatchCount = nextGames.length;
        } else {
          // Throwing rolls back the winner update above; returning an error here
          // would commit a partially recorded tournament result.
          throw new Error("TOURNAMENT_BRACKET_INVALID");
        }
      }

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "tournament.game_result",
        targetType: "tournament_game",
        targetId: gameId,
        reason:
          parsed.data.reason?.trim() || "Turnuva maçının kazananı kaydedildi.",
        beforeState: { status: "pending", winnerUserId: null },
        afterState: {
          status: "completed",
          winnerUserId: parsed.data.winnerUserId,
          round: game.roundNumber,
        },
      });
      return {
        error: null as null,
        nextRoundMatchCount,
        championUserId,
        advanced: completeRound,
      };
    });

    if (result.error === "tournament")
      return NextResponse.json(
        { error: "Turnuva bulunamadı." },
        { status: 404 },
      );
    if (result.error === "not-running")
      return NextResponse.json(
        { error: "Turnuva aktif durumda değil." },
        { status: 409 },
      );
    if (result.error === "game")
      return NextResponse.json(
        { error: "Turnuva maçı bulunamadı." },
        { status: 404 },
      );
    if (result.error === "played")
      return NextResponse.json(
        { error: "Maç sonucu daha önce kaydedilmiş." },
        { status: 409 },
      );
    if (result.error === "winner")
      return NextResponse.json(
        { error: "Kazanan, maçtaki iki oyuncudan biri olmalı." },
        { status: 400 },
      );
    if (result.error === "bracket")
      return NextResponse.json(
        { error: "Turnuva bracket'ı tutarsız; işlem geri alındı." },
        { status: 409 },
      );
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    if (
      error instanceof Error &&
      error.message === "TOURNAMENT_BRACKET_INVALID"
    ) {
      return NextResponse.json(
        { error: "Turnuva bracket'ı tutarsız; işlem geri alındı." },
        { status: 409 },
      );
    }
    console.error("Tournament result failed", error);
    return NextResponse.json(
      { error: "Turnuva maç sonucu kaydedilemedi." },
      { status: 503 },
    );
  }
}
