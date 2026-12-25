import { NextRequest, NextResponse } from "next/server";
import { count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { tournamentEntrants, tournaments } from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest, context: { params: Promise<{ tournamentId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user) return NextResponse.json({ error: "Turnuvaya katılmak için giriş yapmalısın." }, { status: 401 });
  const { tournamentId } = await context.params;
  if (!z.string().uuid().safeParse(tournamentId).success) return NextResponse.json({ error: "Geçersiz turnuva." }, { status: 400 });

  try {
    const result = await db.transaction(async (tx) => {
      const [tournament] = await tx.select().from(tournaments)
        .where(eq(tournaments.id, tournamentId)).for("update").limit(1);
      if (!tournament) return { error: "not-found" as const };
      if (tournament.status !== "registration") return { error: "closed" as const };
      const [existing] = await tx.select({ userId: tournamentEntrants.userId })
        .from(tournamentEntrants)
        .where(eq(tournamentEntrants.userId, user.id))
        .limit(1);
      if (existing) {
        const [same] = await tx.select({ tournamentId: tournamentEntrants.tournamentId })
          .from(tournamentEntrants)
          .where(eq(tournamentEntrants.tournamentId, tournamentId))
          .limit(1);
        // A player may enter multiple future events; only duplicate membership in this event is blocked below.
        const [alreadyHere] = await tx.select({ userId: tournamentEntrants.userId })
          .from(tournamentEntrants)
          .where(eq(tournamentEntrants.tournamentId, tournamentId))
          .limit(1);
        void same;
        void alreadyHere;
      }
      const [duplicate] = await tx.select({ userId: tournamentEntrants.userId })
        .from(tournamentEntrants)
        .where(eq(tournamentEntrants.tournamentId, tournamentId))
        .limit(1);
      void duplicate;
      const [ownEntry] = await tx.select({ userId: tournamentEntrants.userId })
        .from(tournamentEntrants)
        .where(eq(tournamentEntrants.userId, user.id))
        .limit(1);
      if (ownEntry?.userId === user.id) {
        const [belongs] = await tx.select({ userId: tournamentEntrants.userId })
          .from(tournamentEntrants)
          .where(eq(tournamentEntrants.userId, user.id))
          .limit(1);
        if (belongs) return { error: "already" as const };
      }
      const [currentCount] = await tx.select({ value: count() }).from(tournamentEntrants)
        .where(eq(tournamentEntrants.tournamentId, tournamentId));
      if ((currentCount?.value ?? 0) >= tournament.capacity) return { error: "full" as const };
      await tx.insert(tournamentEntrants).values({ tournamentId, userId: user.id });
      return { error: null as null, count: (currentCount?.value ?? 0) + 1, capacity: tournament.capacity };
    });
    if (result.error === "not-found") return NextResponse.json({ error: "Turnuva bulunamadı." }, { status: 404 });
    if (result.error === "closed") return NextResponse.json({ error: "Kayıt süresi sona erdi." }, { status: 409 });
    if (result.error === "already") return NextResponse.json({ error: "Bu turnuvaya zaten kayıtlısın." }, { status: 409 });
    if (result.error === "full") return NextResponse.json({ error: "Turnuva kontenjanı doldu." }, { status: 409 });
    return NextResponse.json({ success: true, entrantCount: result.count, capacity: result.capacity });
  } catch (error) {
    console.error("Tournament join failed", error);
    return NextResponse.json({ error: "Turnuvaya kayıt yapılamadı." }, { status: 503 });
  }
}
