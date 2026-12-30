import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  adminAuditLog,
  adminReportWorkflow,
  adminRoles,
  chatMutes,
  playerProfiles,
  reports,
  reportGoldPenalties,
  reportGoldPenaltyRefunds,
  walletBalances,
  users,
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
    const validStatus = ["active", "open", "reviewing", "resolved", "dismissed"].includes(
      status ?? "",
    )
      ? (status as "active" | "open" | "reviewing" | "resolved" | "dismissed")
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
        evidenceSnapshot: reports.evidenceSnapshot,
        evidenceCapturedAt: reports.evidenceCapturedAt,
        reviewedAt: reports.reviewedAt,
        reviewedByUserId: reports.reviewedByUserId,
        closedWithoutReview: reports.closedWithoutReview,
        closeReason: reports.closeReason,
        closeNote: reports.closeNote,
      })
      .from(reports)
      .where(
        and(
          sql`${reports.evidenceSnapshot}->>'availability' = 'captured'`,
          sql`COALESCE((${reports.evidenceSnapshot}->>'messageCount')::int, 0) > 0`,
          validStatus === "active"
            ? inArray(reports.status, ["open", "reviewing"])
            : validStatus
              ? eq(reports.status, validStatus)
              : undefined,
        ),
      )
      .orderBy(desc(reports.createdAt))
      .limit(100);

    const userIds = [
      ...new Set(
        rows.flatMap((row) =>
          [row.reporterUserId, row.targetUserId, row.resolvedByUserId, row.reviewedByUserId].filter((id): id is string =>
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
            membershipNumber: playerProfiles.membershipNumber,
          })
          .from(playerProfiles)
          .where(inArray(playerProfiles.userId, userIds))
      : [];
    const names = new Map(
      profiles.map((profile) => [profile.userId, profile.publicName]),
    );
    const membershipNumbers = new Map(
      profiles.map((profile) => [profile.userId, profile.membershipNumber]),
    );
    const [currentAdminProfile] = await db
      .select({
        publicName: playerProfiles.publicName,
        membershipNumber: playerProfiles.membershipNumber,
      })
      .from(playerProfiles)
      .where(eq(playerProfiles.userId, access.user.id))
      .limit(1);

    const targetIds = [
      ...new Set(
        rows
          .map((row) => row.targetUserId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const [muteRows, workflowRows, adminRows, historyRows, accountActivityEvents, adminAuditEvents, walletRows, penaltyRows, refundRows] = await Promise.all([
      targetIds.length
        ? db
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
        : Promise.resolve([]),
      rows.length
        ? db
            .select()
            .from(adminReportWorkflow)
            .where(
              inArray(
                adminReportWorkflow.reportId,
                rows.map((row) => row.id),
              ),
            )
        : Promise.resolve([]),
      db
        .select({
          userId: adminRoles.userId,
          role: adminRoles.role,
          email: users.email,
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
        })
        .from(adminRoles)
        .innerJoin(users, eq(users.id, adminRoles.userId))
        .leftJoin(playerProfiles, eq(playerProfiles.userId, adminRoles.userId))
        .orderBy(users.email),
      targetIds.length
        ? db
            .select({
              id: reports.id,
              targetUserId: reports.targetUserId,
              category: reports.category,
              status: reports.status,
              details: reports.details,
              createdAt: reports.createdAt,
            })
            .from(reports)
            .where(inArray(reports.targetUserId, targetIds))
            .orderBy(desc(reports.createdAt))
            .limit(500)
        : Promise.resolve([]),
      rows.length
        ? db
            .select({
              targetId: accountActivityLogs.targetId,
              actorUserId: accountActivityLogs.actorUserId,
              action: accountActivityLogs.action,
              afterState: accountActivityLogs.afterState,
              metadata: accountActivityLogs.metadata,
              reason: sql<string | null>`NULL`.as("reason"),
              createdAt: accountActivityLogs.createdAt,
            })
            .from(accountActivityLogs)
            .where(
              and(
                eq(accountActivityLogs.targetType, "report"),
                inArray(accountActivityLogs.targetId, rows.map((row) => row.id)),
              ),
            )
            .orderBy(desc(accountActivityLogs.createdAt))
        : Promise.resolve([]),
      rows.length
        ? db
            .select({
              targetId: adminAuditLog.targetId,
              actorUserId: adminAuditLog.actorUserId,
              action: adminAuditLog.action,
              afterState: adminAuditLog.afterState,
              metadata: adminAuditLog.afterState,
              reason: adminAuditLog.reason,
              createdAt: adminAuditLog.createdAt,
            })
            .from(adminAuditLog)
            .where(
              and(
                eq(adminAuditLog.targetType, "report"),
                inArray(adminAuditLog.targetId, rows.map((row) => row.id)),
              ),
            )
            .orderBy(desc(adminAuditLog.createdAt))
        : Promise.resolve([]),
      targetIds.length
        ? db
            .select({
              userId: walletBalances.userId,
              gold: walletBalances.gold,
            })
            .from(walletBalances)
            .where(inArray(walletBalances.userId, targetIds))
        : Promise.resolve([]),
      rows.length
        ? db
            .select()
            .from(reportGoldPenalties)
            .where(inArray(reportGoldPenalties.reportId, rows.map((row) => row.id)))
        : Promise.resolve([]),
      rows.length
        ? db
            .select()
            .from(reportGoldPenaltyRefunds)
            .where(inArray(reportGoldPenaltyRefunds.reportId, rows.map((row) => row.id)))
        : Promise.resolve([]),
    ]);

    const reportEvents = [...accountActivityEvents, ...adminAuditEvents];
    const eventActorIds = [
      ...new Set(
        reportEvents
          .map((event) => event.actorUserId)
          .filter((id): id is string => id !== null && !names.has(id)),
      ),
    ];
    if (eventActorIds.length) {
      const eventActorProfiles = await db
        .select({
          userId: playerProfiles.userId,
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
        })
        .from(playerProfiles)
        .where(inArray(playerProfiles.userId, eventActorIds));
      for (const profile of eventActorProfiles) {
        names.set(profile.userId, profile.publicName);
        membershipNumbers.set(profile.userId, profile.membershipNumber);
      }
    }

    const activeMutes = new Map<string, Date | null>();
    for (const mute of muteRows) {
      if (!activeMutes.has(mute.userId))
        activeMutes.set(mute.userId, mute.expiresAt);
    }

    const workflowByReport = new Map(
      workflowRows.map((row) => [row.reportId, row]),
    );
    const goldByUser = new Map(walletRows.map((row) => [row.userId, row.gold]));
    const penaltyByReport = new Map(penaltyRows.map((row) => [row.reportId, row]));
    const refundByReport = new Map(refundRows.map((row) => [row.reportId, row]));
    const assignees = new Map<
      string,
      { id: string; publicName: string | null; email: string; roles: string[] }
    >();
    for (const row of adminRows) {
      const current: {
        id: string;
        publicName: string | null;
        email: string;
        roles: string[];
      } = assignees.get(row.userId) ?? {
        id: row.userId,
        publicName: row.publicName,
        email: row.email ?? "",
        roles: [],
      };
      if (!current.roles.includes(row.role)) current.roles.push(row.role);
      assignees.set(row.userId, current);
    }
    const assigneeNames = new Map(
      [...assignees.values()].map((item) => [
        item.id,
        item.publicName ?? item.email,
      ]),
    );
    const adminMembershipNumbers = new Map(
      adminRows.map((item) => [item.userId, item.membershipNumber]),
    );
    const activityHistoryByReport = new Map<
      string,
      Array<{
        action: string;
        actorName: string;
        actorMembershipNumber: number | null;
        reason: string | null;
        createdAt: Date;
      }>
    >();
    for (const event of reportEvents) {
      if (!event.targetId) continue;
      const metadata = event.metadata ?? {};
      const afterState = event.afterState ?? {};
      const reason =
        typeof event.reason === "string"
          ? event.reason
          : typeof metadata.reason === "string"
          ? metadata.reason
          : typeof afterState.reason === "string"
            ? afterState.reason
            : event.action === "report.create"
              ? "Oyuncu şikâyet oluşturdu."
              : null;
      const current = activityHistoryByReport.get(event.targetId) ?? [];
      current.push({
        action: event.action,
        actorName: event.actorUserId
          ? (names.get(event.actorUserId) ??
            assigneeNames.get(event.actorUserId) ??
            "Silinmiş hesap")
          : "Sistem",
        actorMembershipNumber: event.actorUserId
          ? (membershipNumbers.get(event.actorUserId) ??
            adminMembershipNumbers.get(event.actorUserId) ??
            null)
          : null,
        reason,
        createdAt: event.createdAt,
      });
      activityHistoryByReport.set(event.targetId, current);
    }

    const historyByTarget = new Map<
      string,
      Array<{
        id: string;
        category: string;
        status: string;
        details: string;
        createdAt: Date;
      }>
    >();
    for (const row of historyRows) {
      if (!row.targetUserId) continue;
      const current = historyByTarget.get(row.targetUserId) ?? [];
      current.push(row);
      historyByTarget.set(row.targetUserId, current);
    }

    const duplicates = new Map<string, number>();
    for (const row of historyRows) {
      if (!row.targetUserId) continue;
      const key = row.targetUserId + ":" + row.category;
      duplicates.set(key, (duplicates.get(key) ?? 0) + 1);
    }

    const reportCreationById = new Map<string, (typeof reportEvents)[number]>();
    const reportAppealById = new Map<string, (typeof reportEvents)[number]>();
    for (const event of reportEvents) {
      if (!event.targetId) continue;
      if (
        event.action === "report.create" &&
        !reportCreationById.has(event.targetId)
      )
        reportCreationById.set(event.targetId, event);
      if (
        event.action === "report.appeal" &&
        !reportAppealById.has(event.targetId)
      )
        reportAppealById.set(event.targetId, event);
    }

    const now = Date.now();
    return NextResponse.json(
      {
        reports: rows.map((row) => {
          const workflow = workflowByReport.get(row.id) ?? {
            assignedToUserId: null,
            priority: "normal",
            internalNote: null,
            updatedAt: null,
          };
          const targetHistory = row.targetUserId
            ? (historyByTarget.get(row.targetUserId) ?? [])
                .filter((item) => item.id !== row.id)
                .slice(0, 5)
                .map((item) => ({
                  id: item.id,
                  category: item.category,
                  status: item.status,
                  details: item.details,
                  createdAt: item.createdAt,
                }))
            : [];
          const resolvedSeconds = row.resolvedAt
            ? Math.max(
                0,
                Math.floor(
                  (row.resolvedAt.getTime() - row.createdAt.getTime()) / 1000,
                ),
              )
            : null;
          const creation = reportCreationById.get(row.id)?.afterState ?? {};
          const appealEvent = reportAppealById.get(row.id);
          const appealState = appealEvent?.afterState ?? {};
          return {
            ...row,
            matchId:
              typeof creation.matchId === "string" ? creation.matchId : null,
            roomId:
              typeof creation.roomId === "string" ? creation.roomId : null,
            evidenceUrl:
              typeof creation.evidenceUrl === "string"
                ? creation.evidenceUrl
                : null,
            appeal: appealEvent
              ? {
                  message:
                    typeof appealState.message === "string"
                      ? appealState.message
                      : "",
                  createdAt: appealEvent.createdAt,
                }
              : null,
            workflow: {
              ...workflow,
              assignedToName: workflow.assignedToUserId
                ? (assigneeNames.get(workflow.assignedToUserId) ?? null)
                : null,
            },
            reporterName: names.get(row.reporterUserId) ?? "Silinmiş hesap",
            reporterMembershipNumber: membershipNumbers.get(row.reporterUserId) ?? null,
            reviewedByName: row.reviewedByUserId
              ? (names.get(row.reviewedByUserId) ?? "Silinmiş hesap")
              : null,
            reviewedByMembershipNumber: row.reviewedByUserId
              ? (membershipNumbers.get(row.reviewedByUserId) ?? null)
              : null,
            resolvedByName: row.resolvedByUserId
              ? (names.get(row.resolvedByUserId) ?? "Silinmiş hesap")
              : null,
            resolvedByMembershipNumber: row.resolvedByUserId
              ? (membershipNumbers.get(row.resolvedByUserId) ?? null)
              : null,
            targetName: row.targetUserId
              ? (names.get(row.targetUserId) ?? "Silinmiş hesap")
              : null,
            targetMembershipNumber: row.targetUserId
              ? (membershipNumbers.get(row.targetUserId) ?? null)
              : null,
            targetGoldBalance: row.targetUserId
              ? (goldByUser.get(row.targetUserId) ?? 0)
              : null,
            goldPenalty: penaltyByReport.get(row.id) ?? null,
            goldPenaltyRefund: refundByReport.get(row.id) ?? null,
            activityHistory: (activityHistoryByReport.get(row.id) ?? []).sort(
              (left, right) => right.createdAt.getTime() - left.createdAt.getTime(),
            ),
            chatMuted: row.targetUserId
              ? activeMutes.has(row.targetUserId)
              : false,
            chatMuteExpiresAt: row.targetUserId
              ? (activeMutes.get(row.targetUserId)?.toISOString() ?? null)
              : null,
            duplicateCount:
              row.targetUserId
                ? (duplicates.get(row.targetUserId + ":" + row.category) ?? 1)
                : 1,
            targetHistory,
            ageSeconds: Math.max(
              0,
              Math.floor((now - row.createdAt.getTime()) / 1000),
            ),
            resolutionSeconds: resolvedSeconds,
          };
        }),
        assignees: [...assignees.values()],
        permissions: {
          canModerate: access.roles.some((role) =>
            ["owner", "administrator", "moderator"].includes(role),
          ),
          canApplyGoldPenalty: access.roles.some((role) =>
            ["owner", "administrator"].includes(role),
          ),
        },
        currentAdmin: currentAdminProfile ?? {
          publicName: null,
          membershipNumber: null,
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
