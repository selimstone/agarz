import { desc, eq, or } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import { accountActivityLogs } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "İşlem geçmişini görmek için giriş yapmalısın." },
      { status: 401 },
    );

  const limit = Math.min(
    100,
    Math.max(
      1,
      Number.parseInt(request.nextUrl.searchParams.get("limit") ?? "50", 10) ||
        50,
    ),
  );
  const offset = Math.min(
    1_000_000,
    Math.max(
      0,
      Number.parseInt(request.nextUrl.searchParams.get("offset") ?? "0", 10) ||
        0,
    ),
  );

  try {
    const entries = await db
      .select({
        id: accountActivityLogs.id,
        action: accountActivityLogs.action,
        targetType: accountActivityLogs.targetType,
        targetId: accountActivityLogs.targetId,
        outcome: accountActivityLogs.outcome,
        source: accountActivityLogs.source,
        beforeState: accountActivityLogs.beforeState,
        afterState: accountActivityLogs.afterState,
        metadata: accountActivityLogs.metadata,
        createdAt: accountActivityLogs.createdAt,
      })
      .from(accountActivityLogs)
      .where(
        or(
          eq(accountActivityLogs.subjectUserId, user.id),
          eq(accountActivityLogs.actorUserId, user.id),
        ),
      )
      .orderBy(
        desc(accountActivityLogs.createdAt),
        desc(accountActivityLogs.id),
      )
      .limit(limit + 1)
      .offset(offset);

    return NextResponse.json(
      {
        entries: entries.slice(0, limit),
        hasMore: entries.length > limit,
        offset,
        limit,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Account activity lookup failed", error);
    return NextResponse.json(
      { error: "İşlem geçmişi şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
