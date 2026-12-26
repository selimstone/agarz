import { NextRequest, NextResponse } from "next/server";
import { and, count, eq, gt } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  teamMembers,
  teams,
  users,
} from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    code: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-HJ-NP-Z2-9]{6}$/),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Takıma katılmak için giriş yapmalısın." },
      { status: 401 },
    );
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "6 karakterli geçerli takım kodu gir." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");
      const [team] = await tx
        .select({
          id: teams.id,
          code: teams.code,
          expiresAt: teams.expiresAt,
          createdByUserId: teams.createdByUserId,
        })
        .from(teams)
        .where(eq(teams.code, parsed.data.code))
        .for("update")
        .limit(1);
      if (!team || team.expiresAt.getTime() <= Date.now())
        return { error: "not-found" as const };

      const [current] = await tx
        .select({
          teamId: teamMembers.teamId,
          code: teams.code,
          expiresAt: teams.expiresAt,
        })
        .from(teamMembers)
        .innerJoin(teams, eq(teams.id, teamMembers.teamId))
        .where(
          and(eq(teamMembers.userId, user.id), gt(teams.expiresAt, new Date())),
        )
        .limit(1);
      if (current?.teamId === team.id)
        return { error: "already-here" as const, team };
      if (current) return { error: "other-team" as const };

      const [memberCount] = await tx
        .select({ value: count() })
        .from(teamMembers)
        .where(eq(teamMembers.teamId, team.id));
      if ((memberCount?.value ?? 0) >= 8) return { error: "full" as const };

      await tx.delete(teamMembers).where(eq(teamMembers.userId, user.id));
      await tx.insert(teamMembers).values({ teamId: team.id, userId: user.id });
      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "team.join",
        targetType: "team",
        targetId: team.id,
        source: "team_api",
        afterState: { code: team.code, createdByUserId: team.createdByUserId },
      });
      return {
        error: null as null,
        team,
        memberCount: (memberCount?.value ?? 0) + 1,
      };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Takım kodu bulunamadı veya süresi doldu." },
        { status: 404 },
      );
    if (result.error === "already-here")
      return NextResponse.json({
        success: true,
        team: result.team,
        alreadyMember: true,
      });
    if (result.error === "other-team")
      return NextResponse.json(
        { error: "Önce mevcut takımından ayrılmalısın." },
        { status: 409 },
      );
    if (result.error === "full")
      return NextResponse.json(
        { error: "Takım 8 oyuncu sınırına ulaştı." },
        { status: 409 },
      );
    return NextResponse.json({
      success: true,
      team: result.team,
      memberCount: result.memberCount,
    });
  } catch (error) {
    console.error("Team join failed", error);
    return NextResponse.json(
      { error: "Takıma katılınamadı." },
      { status: 503 },
    );
  }
}
