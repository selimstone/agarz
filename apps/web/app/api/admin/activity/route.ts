import { desc, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  playerProfiles,
  reports,
  users,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function collectUserReferences(
  value: unknown,
  fieldName = "",
  references = new Set<string>(),
): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectUserReferences(item, fieldName, references);
    return references;
  }
  if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      collectUserReferences(item, key, references);
    }
    return references;
  }
  if (
    typeof value === "string" &&
    fieldName.toLowerCase().endsWith("userid") &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)
  ) {
    references.add(value);
  }
  return references;
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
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
        actorMembershipNumber: playerProfiles.membershipNumber,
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

    const pageEntries = entries.slice(0, limit);
    const userReferenceIds = new Set<string>();
    for (const entry of pageEntries) {
      if (entry.actorUserId) userReferenceIds.add(entry.actorUserId);
      if (entry.subjectUserId) userReferenceIds.add(entry.subjectUserId);
      collectUserReferences(entry.beforeState, "", userReferenceIds);
      collectUserReferences(entry.afterState, "", userReferenceIds);
      collectUserReferences(entry.metadata, "", userReferenceIds);
    }
    const referencedUsers = userReferenceIds.size
      ? await db
          .select({
            userId: playerProfiles.userId,
            publicName: playerProfiles.publicName,
            membershipNumber: playerProfiles.membershipNumber,
            email: users.email,
          })
          .from(playerProfiles)
          .leftJoin(users, eq(users.id, playerProfiles.userId))
          .where(inArray(playerProfiles.userId, [...userReferenceIds]))
      : [];
    const referenceLabels = new Map<string, string>(
      referencedUsers.map((profile) => [
        profile.userId,
        profile.publicName
          ? profile.publicName +
            (profile.membershipNumber
              ? " · #" + profile.membershipNumber.toLocaleString("tr-TR")
              : "")
          : profile.membershipNumber
            ? "Oyuncu #" + profile.membershipNumber.toLocaleString("tr-TR")
            : profile.email
              ? "Hesap (" + profile.email + ")"
              : "Oyuncu hesabı",
      ] as const),
    );

    const reportTargetIds = [
      ...new Set(
        pageEntries
          .filter(
            (entry) => entry.targetType === "report" && Boolean(entry.targetId),
          )
          .map((entry) => entry.targetId as string),
      ),
    ];
    const relatedReports = reportTargetIds.length
      ? await db
          .select({
            id: reports.id,
            targetUserId: reports.targetUserId,
            category: reports.category,
            status: reports.status,
          })
          .from(reports)
          .where(inArray(reports.id, reportTargetIds))
      : [];
    const reportTargetUserIds = [
      ...new Set(
        relatedReports
          .map((report) => report.targetUserId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const reportTargetProfiles = reportTargetUserIds.length
      ? await db
          .select({
            userId: playerProfiles.userId,
            publicName: playerProfiles.publicName,
            membershipNumber: playerProfiles.membershipNumber,
          })
          .from(playerProfiles)
          .where(inArray(playerProfiles.userId, reportTargetUserIds))
      : [];
    const reportTargetProfileById = new Map(
      reportTargetProfiles.map((profile) => [profile.userId, profile]),
    );
    const reportCategoryLabels: Record<string, string> = {
      cheating: "Hile",
      harassment: "Oyuncuyu rahatsız etme",
      "inappropriate-name": "Uygunsuz oyuncu adı",
      bug: "Oyun hatası",
      other: "Diğer",
    };
    const reportStatusLabels: Record<string, string> = {
      open: "Açık",
      reviewing: "İnceleniyor",
      resolved: "Çözüldü",
      dismissed: "Kapatıldı",
    };
    const reportTargetLabels = new Map(
      relatedReports.map((report) => {
        const profile = report.targetUserId
          ? reportTargetProfileById.get(report.targetUserId)
          : undefined;
        const targetLabel = profile?.publicName
          ? profile.publicName +
            (profile.membershipNumber
              ? " (#" + profile.membershipNumber.toLocaleString("tr-TR") + ")"
              : "")
          : profile?.membershipNumber
            ? "Oyuncu #" + profile.membershipNumber.toLocaleString("tr-TR")
            : "Hedef oyuncu belirtilmedi";
        return [
          report.id,
          [
            "Şikâyet",
            targetLabel,
            reportCategoryLabels[report.category] ?? "Diğer kategori",
            reportStatusLabels[report.status] ?? "Durum belirtilmedi",
          ].join(" · "),
        ] as const;
      }),
    );

    return NextResponse.json(
      {
        entries: pageEntries.map((entry) => {
          const fallbackSubjectId =
            typeof entry.afterState?.targetUserId === "string"
              ? entry.afterState.targetUserId
              : null;
          const subjectId = entry.subjectUserId ?? fallbackSubjectId;
          const subject = subjectId
            ? referencedUsers.find((profile) => profile.userId === subjectId)
            : undefined;
          const entryReferenceIds = new Set<string>();
          if (entry.actorUserId) entryReferenceIds.add(entry.actorUserId);
          if (subjectId) entryReferenceIds.add(subjectId);
          collectUserReferences(entry.beforeState, "", entryReferenceIds);
          collectUserReferences(entry.afterState, "", entryReferenceIds);
          collectUserReferences(entry.metadata, "", entryReferenceIds);
          const entryReferenceLabels: Record<string, string> = {};
          for (const userId of entryReferenceIds) {
            const label = referenceLabels.get(userId);
            if (label) entryReferenceLabels[userId] = label;
          }
          return {
            ...entry,
            targetLabel:
              entry.targetType === "report" && entry.targetId
                ? (reportTargetLabels.get(entry.targetId) ?? "Şikâyet kaydı")
                : null,
            subjectUserId: subjectId,
            subjectName: subject?.publicName ?? null,
            subjectEmail: subject?.email ?? null,
            subjectMembershipNumber: subject?.membershipNumber ?? null,
            referenceLabels: entryReferenceLabels,
          };
        }),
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
