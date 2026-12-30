import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt, inArray, isNull, or } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  adminReportWorkflow,
  chatMutes,
  playerProfiles,
  reports,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
    "support",
  ]);
  if (!access.ok) return access.response;

  try {
    const status = request.nextUrl.searchParams.get("status");
    const validStatus = ["open", "reviewing", "resolved", "dismissed"].includes(
      status ?? "",
    )
      ? (status as "open" | "reviewing" | "resolved" | "dismissed")
      : null;
    const rows = await db
      .select({
        id: reports.id,
        reporterUserId: reports.reporterUserId,
        targetUserId: reports.targetUserId,
        category: reports.category,
        details: reports.details,
        status: reports.status,
        resolvedByUserId: reports.resolvedByUserId,
        resolvedAt: reports.resolvedAt,
        createdAt: reports.createdAt,
      })
      .from(reports)
      .where(validStatus ? eq(reports.status, validStatus) : undefined)
      .orderBy(desc(reports.createdAt))
      .limit(100);

    const userIds = [
      ...new Set(
        rows.flatMap((row) =>
          [row.reporterUserId, row.targetUserId].filter((id): id is string =>
            Boolean(id),
          ),
        ),
      ),
    ];
    const profiles = userIds.length
      ? await db
          .select({
            userId: playerProfiles.userId,
            publicName: playerProfiles.publicName,
          })
          .from(playerProfiles)
          .where(inArray(playerProfiles.userId, userIds))
      : [];
    const names = new Map(
      profiles.map((profile) => [profile.userId, profile.publicName]),
    );
    const targetIds = [
      ...new Set(
        rows
          .map((row) => row.targetUserId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const muteRows = targetIds.length
      ? await db
          .select({
            userId: chatMutes.userId,
            expiresAt: chatMutes.expiresAt,
          })
          .from(chatMutes)
          .where(
            and(
              inArray(chatMutes.userId, targetIds),
              isNull(chatMutes.revokedAt),
              or(
                isNull(chatMutes.expiresAt),
                gt(chatMutes.expiresAt, new Date()),
              ),
            ),
          )
          .orderBy(desc(chatMutes.createdAt))
      : [];
    const activeMutes = new Map<string, Date | null>();
    for (const mute of muteRows) {
      if (!activeMutes.has(mute.userId))
        activeMutes.set(mute.userId, mute.expiresAt);
    }

    const workflowRows = rows.length
      ? await db
          .select()
          .from(adminReportWorkflow)
          .where(
            inArray(
              adminReportWorkflow.reportId,
              rows.map((row) => row.id),
            ),
          )
      : [];
    const workflowByReport = new Map(
      workflowRows.map((row) => [row.reportId, row]),
    );

    return NextResponse.json(
      {
        reports: rows.map((row) => ({
          ...row,
          workflow: workflowByReport.get(row.id) ?? {
            assignedToUserId: null,
            priority: "normal",
            internalNote: null,
            updatedAt: null,
          },
          reporterName: names.get(row.reporterUserId) ?? "Silinmiş hesap",
          targetName: row.targetUserId
            ? (names.get(row.targetUserId) ?? "Silinmiş hesap")
            : null,
          chatMuted: row.targetUserId
            ? activeMutes.has(row.targetUserId)
            : false,
          chatMuteExpiresAt: row.targetUserId
            ? (activeMutes.get(row.targetUserId)?.toISOString() ?? null)
            : null,
        })),
        permissions: {
          canModerate: access.roles.some((role) =>
            ["owner", "administrator", "moderator"].includes(role),
          ),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin reports lookup failed", error);
    return NextResponse.json(
      { error: "Rapor kuyruğu alınamadı." },
      { status: 500 },
    );
  }
}
