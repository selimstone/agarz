import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { accountActivityLogs, teamMembers } from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  try {
    const [deleted] = await db
      .delete(teamMembers)
      .where(eq(teamMembers.userId, user.id))
      .returning({ teamId: teamMembers.teamId });
    if (deleted) {
      await db.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "team.leave",
        targetType: "team",
        targetId: deleted.teamId,
        source: "team_api",
      });
    }
    return NextResponse.json({ success: true, leftTeam: Boolean(deleted) });
  } catch (error) {
    console.error("Team leave failed", error);
    return NextResponse.json(
      { error: "Takımdan ayrılamadın." },
      { status: 503 },
    );
  }
}
