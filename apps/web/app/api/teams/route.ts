import { NextRequest, NextResponse } from "next/server";
import { and, count, eq, gt } from "drizzle-orm";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  playerProfiles,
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

const codeAlphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function createTeamCode() {
  return Array.from(
    randomBytes(6),
    (value) => codeAlphabet[value % codeAlphabet.length],
  ).join("");
}

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { team: null },
      { headers: { "Cache-Control": "no-store" } },
    );

  try {
    const now = new Date();
    const [membership] = await db
      .select({
        teamId: teamMembers.teamId,
        joinedAt: teamMembers.joinedAt,
        code: teams.code,
        expiresAt: teams.expiresAt,
        createdByUserId: teams.createdByUserId,
      })
      .from(teamMembers)
      .innerJoin(teams, eq(teams.id, teamMembers.teamId))
      .where(and(eq(teamMembers.userId, user.id), gt(teams.expiresAt, now)))
      .limit(1);
    if (!membership) {
      await db.delete(teamMembers).where(eq(teamMembers.userId, user.id));
      return NextResponse.json(
        { team: null },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const members = await db
      .select({
        userId: teamMembers.userId,
        publicName: playerProfiles.publicName,
        joinedAt: teamMembers.joinedAt,
      })
      .from(teamMembers)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, teamMembers.userId))
      .where(eq(teamMembers.teamId, membership.teamId))
      .orderBy(teamMembers.joinedAt);

    return NextResponse.json(
      {
        team: {
          ...membership,
          members,
          memberCount: members.length,
          isLeader: membership.createdByUserId === user.id,
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Team lookup failed", error);
    return NextResponse.json(
      { error: "Takım bilgisi alınamadı." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Takım oluşturmak için giriş yapmalısın." },
      { status: 401 },
    );
  const parsed = z
    .object({})
    .strict()
    .safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json({ error: "Geçersiz istek." }, { status: 400 });

  try {
    const result = await db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");
      const [active] = await tx
        .select({
          teamId: teamMembers.teamId,
          code: teams.code,
          expiresAt: teams.expiresAt,
          createdByUserId: teams.createdByUserId,
        })
        .from(teamMembers)
        .innerJoin(teams, eq(teams.id, teamMembers.teamId))
        .where(
          and(eq(teamMembers.userId, user.id), gt(teams.expiresAt, new Date())),
        )
        .limit(1);
      if (active) return { error: "already" as const, team: active };

      await tx.delete(teamMembers).where(eq(teamMembers.userId, user.id));
      const now = new Date();
      let created: { id: string; code: string; expiresAt: Date } | null = null;
      for (let attempt = 0; attempt < 5 && !created; attempt += 1) {
        const [team] = await tx
          .insert(teams)
          .values({
            code: createTeamCode(),
            createdByUserId: user.id,
            expiresAt: new Date(now.getTime() + 12 * 60 * 60 * 1_000),
          })
          .onConflictDoNothing()
          .returning({
            id: teams.id,
            code: teams.code,
            expiresAt: teams.expiresAt,
          });
        created = team ?? null;
      }
      if (!created) throw new Error("Could not allocate a unique team code");
      await tx
        .insert(teamMembers)
        .values({ teamId: created.id, userId: user.id });
      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "team.create",
        targetType: "team",
        targetId: created.id,
        source: "team_api",
        afterState: {
          code: created.code,
          expiresAt: created.expiresAt.toISOString(),
        },
      });
      return { error: null as null, team: created };
    });
    return NextResponse.json(
      {
        success: true,
        team: { ...result.team, isLeader: true, memberCount: 1 },
        alreadyInTeam: result.error === "already",
      },
      { status: result.error ? 200 : 201 },
    );
  } catch (error) {
    console.error("Team creation failed", error);
    return NextResponse.json(
      { error: "Takım oluşturulamadı." },
      { status: 503 },
    );
  }
}
