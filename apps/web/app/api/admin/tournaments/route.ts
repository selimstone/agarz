import { NextRequest, NextResponse } from "next/server";
import { desc, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  tournamentEntrants,
  tournamentGames,
  tournaments,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    name: z.string().trim().min(3).max(80),
    description: z.string().trim().max(1_000).default(""),
    capacity: z
      .number()
      .int()
      .min(4)
      .max(64)
      .refine(
        (value) => (value & (value - 1)) === 0,
        "Kapasite 4, 8, 16, 32 veya 64 olmalı.",
      ),
  })
  .strict();

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  try {
    const rows = await db
      .select()
      .from(tournaments)
      .orderBy(desc(tournaments.createdAt))
      .limit(100);
    const ids = rows.map((row) => row.id);
    const [entrants, games] = ids.length
      ? await Promise.all([
          db
            .select({
              tournamentId: tournamentEntrants.tournamentId,
              userId: tournamentEntrants.userId,
            })
            .from(tournamentEntrants)
            .where(inArray(tournamentEntrants.tournamentId, ids)),
          db
            .select({
              tournamentId: tournamentGames.tournamentId,
              status: tournamentGames.status,
            })
            .from(tournamentGames)
            .where(inArray(tournamentGames.tournamentId, ids)),
        ])
      : [[], []];
    const entrantCounts = new Map<string, number>();
    const gameCounts = new Map<string, { total: number; completed: number }>();
    for (const entrant of entrants)
      entrantCounts.set(
        entrant.tournamentId,
        (entrantCounts.get(entrant.tournamentId) ?? 0) + 1,
      );
    for (const game of games) {
      const current = gameCounts.get(game.tournamentId) ?? {
        total: 0,
        completed: 0,
      };
      current.total += 1;
      if (game.status === "completed") current.completed += 1;
      gameCounts.set(game.tournamentId, current);
    }
    return NextResponse.json(
      {
        tournaments: rows.map((row) => ({
          ...row,
          entrantCount: entrantCounts.get(row.id) ?? 0,
          gameCount: gameCounts.get(row.id)?.total ?? 0,
          completedGameCount: gameCounts.get(row.id)?.completed ?? 0,
          isDefaultTournament:
            row.name === "Turnuva 1" || row.name === "Turnuva 2",
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin tournament list failed", error);
    return NextResponse.json(
      { error: "Turnuva listesi alınamadı." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Turnuva adı, açıklama ve 4/8/16/32/64 kontenjan gerekli." },
      { status: 400 },
    );

  try {
    const created = await db.transaction(async (tx) => {
      const [tournament] = await tx
        .insert(tournaments)
        .values({
          name: parsed.data.name,
          description: parsed.data.description,
          capacity: parsed.data.capacity,
          createdByUserId: access.user.id,
        })
        .returning();
      if (!tournament) throw new Error("Tournament creation returned no row");
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "tournament.created",
        targetType: "tournament",
        targetId: tournament.id,
        reason: "Turnuva kayıtları açıldı.",
        afterState: { name: tournament.name, capacity: tournament.capacity },
      });
      return tournament;
    });
    return NextResponse.json(
      { success: true, tournament: created },
      { status: 201 },
    );
  } catch (error) {
    console.error("Tournament creation failed", error);
    return NextResponse.json(
      { error: "Turnuva oluşturulamadı." },
      { status: 503 },
    );
  }
}
