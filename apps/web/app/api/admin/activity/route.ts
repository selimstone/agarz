import { desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  playerProfiles,
  users,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "auditor",
  ]);
  if (!access.ok) return access.response;

  const limit = Math.min(
    200,
    Math.max(
      1,
      Number.parseInt(request.nextUrl.searchParams.get("limit") ?? "100", 10) ||
        100,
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
        actorUserId: accountActivityLogs.actorUserId,
        actorEmail: users.email,
        actorName: playerProfiles.publicName,
        subjectUserId: accountActivityLogs.subjectUserId,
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
      .leftJoin(users, eq(users.id, accountActivityLogs.actorUserId))
      .leftJoin(
        playerProfiles,
        eq(playerProfiles.userId, accountActivityLogs.actorUserId),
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
    console.error("Admin activity lookup failed", error);
    return NextResponse.json(
      { error: "İşlem geçmişi alınamadı." },
      { status: 503 },
    );
  }
}
