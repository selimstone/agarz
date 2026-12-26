import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  tournamentEntrants,
  tournamentGames,
  tournaments,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ tournamentId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const { tournamentId } = await context.params;
  if (!z.string().uuid().safeParse(tournamentId).success)
    return NextResponse.json({ error: "Geçersiz turnuva." }, { status: 400 });

  try {
    const result = await db.transaction(async (tx) => {
      const [tournament] = await tx
        .select()
        .from(tournaments)
        .where(eq(tournaments.id, tournamentId))
        .for("update")
        .limit(1);
      if (!tournament) return { error: "not-found" as const };
      if (tournament.status !== "registration")
        return { error: "closed" as const };
      const entrants = await tx
        .select({ userId: tournamentEntrants.userId })
        .from(tournamentEntrants)
        .where(eq(tournamentEntrants.tournamentId, tournamentId))
        .orderBy(asc(tournamentEntrants.joinedAt));
      const count = entrants.length;
      if (
        count < 4 ||
        count > tournament.capacity ||
        (count & (count - 1)) !== 0
      ) {
        return {
          error: "count" as const,
          count,
          capacity: tournament.capacity,
        };
      }

      const startedAt = new Date();
      for (let index = 0; index < entrants.length; index += 1) {
        await tx
          .update(tournamentEntrants)
          .set({ seed: index + 1 })
          .where(
            and(
              eq(tournamentEntrants.tournamentId, tournamentId),
              eq(tournamentEntrants.userId, entrants[index]!.userId),
            ),
          );
      }
      const firstRound = [];
      for (let index = 0; index < entrants.length; index += 2) {
        const gameId = randomUUID();
        firstRound.push({
          id: gameId,
          tournamentId,
          roundNumber: 1,
          matchNumber: index / 2 + 1,
          playerOneUserId: entrants[index]!.userId,
          playerTwoUserId: entrants[index + 1]!.userId,
          roomId: `tournament-${gameId}`,
        });
      }
      await tx.insert(tournamentGames).values(firstRound);
      await tx
        .update(tournaments)
        .set({ status: "running", startsAt: startedAt, updatedAt: startedAt })
        .where(eq(tournaments.id, tournamentId));
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "tournament.started",
        targetType: "tournament",
        targetId: tournamentId,
        reason: "Turnuva tek eleme bracket formatında başlatıldı.",
        beforeState: { status: "registration" },
        afterState: {
          status: "running",
          entrantCount: count,
          firstRoundMatches: firstRound.length,
        },
      });
      return {
        error: null as null,
        entrantCount: count,
        matchCount: firstRound.length,
      };
    });
    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Turnuva bulunamadı." },
        { status: 404 },
      );
    if (result.error === "closed")
      return NextResponse.json(
        { error: "Turnuva kayıt aşamasında değil." },
        { status: 409 },
      );
    if (result.error === "count")
      return NextResponse.json(
        {
          error:
            "Başlatmak için en az 4 katılımcı ve 2'nin kuvveti kadar kayıt gerekir.",
          count: result.count,
          capacity: result.capacity,
        },
        { status: 409 },
      );
    return NextResponse.json({
      success: true,
      entrantCount: result.entrantCount,
      firstRoundMatches: result.matchCount,
    });
  } catch (error) {
    console.error("Tournament start failed", error);
    return NextResponse.json(
      { error: "Turnuva başlatılamadı." },
      { status: 503 },
    );
  }
}
