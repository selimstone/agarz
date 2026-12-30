import { and, eq } from "drizzle-orm";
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
    const now = new Date();
    const closed = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          id: playerNotifications.id,
          closedAt: playerNotifications.closedAt,
        })
        .from(playerNotifications)
        .where(
          and(
            eq(playerNotifications.id, notificationId),
            eq(playerNotifications.userId, user.id),
          ),
        )
        .limit(1)
        .for("update");
      if (!existing) return false;

      // Closing is intentionally idempotent: a repeated request for the
      // same account-owned notification is still a successful close.
      if (!existing.closedAt) {
        await tx
          .update(playerNotifications)
          .set({
            shownAt: sql`coalesce(${playerNotifications.shownAt}, now())`,
            readAt: sql`coalesce(${playerNotifications.readAt}, now())`,
            closedAt: sql`coalesce(${playerNotifications.closedAt}, now())`,
          })
          .where(
            and(
              eq(playerNotifications.id, notificationId),
              eq(playerNotifications.userId, user.id),
            ),
          );
      }
      return true;
    });
    if (!closed)
      return NextResponse.json(
        { error: "Bildirim bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json(
      { success: true, closed: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Player notification close failed", error);
    return NextResponse.json(
      { error: "Bildirim kapatılamadı." },
      { status: 503 },
    );
  }
}
