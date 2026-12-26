import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { clans, clanMembers, users } from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });

  const result = await db.transaction(async (tx) => {
    await tx
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, user.id))
      .for("update");
    const [membership] = await tx
      .select({
        clanId: clanMembers.clanId,
        role: clanMembers.role,
      })
      .from(clanMembers)
      .where(eq(clanMembers.userId, user.id))
      .limit(1);
    if (!membership || membership.role !== "leader")
      return { error: "forbidden" as const };
    await tx.delete(clans).where(eq(clans.id, membership.clanId));
    return { error: null as null };
  });

  if (result.error === "forbidden")
    return NextResponse.json(
      { error: "Yalnızca klan lideri klanı dağıtabilir." },
      { status: 403 },
    );
  return NextResponse.json({ success: true });
}
