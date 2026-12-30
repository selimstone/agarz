import { and, eq, isNull, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import { playerNotifications } from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ notificationId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const { notificationId } = await context.params;
  if (!z.string().uuid().safeParse(notificationId).success)
    return NextResponse.json({ error: "Geçersiz bildirim." }, { status: 400 });

  try {
    const [updated] = await db
      .update(playerNotifications)
      .set({
        shownAt: sql`coalesce(${playerNotifications.shownAt}, now())`,
        readAt: sql`coalesce(${playerNotifications.readAt}, now())`,
        closedAt: new Date(),
      })
      .where(
        and(
          eq(playerNotifications.id, notificationId),
          eq(playerNotifications.userId, user.id),
          isNull(playerNotifications.closedAt),
        ),
      )
      .returning({ id: playerNotifications.id });
    return NextResponse.json({ success: true, closed: Boolean(updated) });
  } catch (error) {
    console.error("Player notification close failed", error);
    return NextResponse.json(
      { error: "Bildirim kapatılamadı." },
      { status: 503 },
    );
  }
}
