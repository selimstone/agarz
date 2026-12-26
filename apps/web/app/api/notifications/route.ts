import { and, count, desc, eq, isNull } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { consumeApiRateLimit, db } from "@agarz/database";
import { userNotifications } from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const readSchema = z
  .object({
    id: z.string().uuid().optional(),
    markAll: z.boolean().optional(),
  })
  .strict()
  .refine((value) => value.markAll === true || Boolean(value.id), {
    message: "A notification ID or markAll=true is required.",
  });

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Bildirimleri görmek için giriş yapmalısın." },
      { status: 401 },
    );

  const parsedLimit = Number.parseInt(
    request.nextUrl.searchParams.get("limit") ?? "50",
    10,
  );
  const limit = Number.isFinite(parsedLimit)
    ? Math.min(100, Math.max(1, parsedLimit))
    : 50;

  try {
    const [notifications, unread] = await Promise.all([
      db
        .select({
          id: userNotifications.id,
          kind: userNotifications.kind,
          title: userNotifications.title,
          body: userNotifications.body,
          href: userNotifications.href,
          data: userNotifications.data,
          readAt: userNotifications.readAt,
          createdAt: userNotifications.createdAt,
        })
        .from(userNotifications)
        .where(eq(userNotifications.userId, user.id))
        .orderBy(desc(userNotifications.createdAt))
        .limit(limit),
      db
        .select({ value: count() })
        .from(userNotifications)
        .where(
          and(
            eq(userNotifications.userId, user.id),
            isNull(userNotifications.readAt),
          ),
        ),
    ]);

    return NextResponse.json(
      { notifications, unreadCount: unread[0]?.value ?? 0 },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Notifications lookup failed", error);
    return NextResponse.json(
      { error: "Bildirimler alınamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Bildirimleri güncellemek için giriş yapmalısın." },
      { status: 401 },
    );

  const parsed = readSchema.safeParse(await readJsonBody(request, 4_096));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli bildirim güncellemesi gerekli." },
      { status: 400 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "notifications-write:" + user.id,
      60,
      60_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Bildirimleri çok sık güncelliyorsun." },
        { status: 429 },
      );

    const updated = await db
      .update(userNotifications)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(userNotifications.userId, user.id),
          isNull(userNotifications.readAt),
          parsed.data.markAll === true
            ? undefined
            : eq(userNotifications.id, parsed.data.id!),
        ),
      )
      .returning({ id: userNotifications.id });

    return NextResponse.json(
      {
        success: true,
        updatedCount: updated.length,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Notification read update failed", error);
    return NextResponse.json(
      { error: "Bildirim okunmuş olarak işaretlenemedi." },
      { status: 503 },
    );
  }
}
