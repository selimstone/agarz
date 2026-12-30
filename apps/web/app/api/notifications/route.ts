import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import { playerNotifications } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });

  try {
    const notifications = await db.transaction(async (tx) => {
      const pending = await tx
        .select()
        .from(playerNotifications)
        .where(
          and(
            eq(playerNotifications.userId, user.id),
            isNull(playerNotifications.closedAt),
            isNull(playerNotifications.readAt),
          ),
        )
        .orderBy(desc(playerNotifications.createdAt))
        .limit(10)
        .for("update");
      if (!pending.length) return [];
      const ids = pending.map((item) => item.id);
      return tx
        .update(playerNotifications)
        .set({ shownAt: sql`coalesce(${playerNotifications.shownAt}, now())` })
        .where(
          and(
            eq(playerNotifications.userId, user.id),
            inArray(playerNotifications.id, ids),
            isNull(playerNotifications.closedAt),
            isNull(playerNotifications.readAt),
          ),
        )
        .returning({
          id: playerNotifications.id,
          type: playerNotifications.type,
          title: playerNotifications.title,
          message: playerNotifications.message,
          createdAt: playerNotifications.createdAt,
        });
    });
    return NextResponse.json(
      { notifications },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Player notification lookup failed", error);
    return NextResponse.json(
      { error: "Bildirimler şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
