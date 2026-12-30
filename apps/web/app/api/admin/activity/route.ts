import { desc, eq, inArray } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  adminAlerts,
  gameAnnouncements,
  matches,
  playerProfiles,
  playerRecords,
  reports,
  skins,
  tournaments,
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
      if (entry.targetType === "user" && entry.targetId)
        userReferenceIds.add(entry.targetId);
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

    const idsForTarget = (targetType: string) => [
      ...new Set(
        pageEntries
          .filter(
            (entry) => entry.targetType === targetType && Boolean(entry.targetId),
          )
          .map((entry) => entry.targetId as string),
      ),
    ];
    const matchIds = idsForTarget("match");
    const recordIds = idsForTarget("player_record");
    const skinIds = idsForTarget("skin");
    const tournamentIds = idsForTarget("tournament");
    const alertIds = idsForTarget("admin_alert");
    const announcementIds = idsForTarget("game_announcement");

    const [
      relatedMatches,
      relatedRecords,
      relatedSkins,
      relatedTournaments,
      relatedAlerts,
      relatedAnnouncements,
    ] = await Promise.all([
      matchIds.length
        ? db
            .select({
              id: matches.id,
              roomId: matches.roomId,
              startedAt: matches.startedAt,
            })
            .from(matches)
            .where(inArray(matches.id, matchIds))
        : Promise.resolve([]),
      recordIds.length
        ? db
            .select({
              id: playerRecords.id,
              playerName: playerRecords.playerName,
              recordTitle: playerRecords.recordTitle,
              roomId: playerRecords.roomId,
              score: playerRecords.score,
            })
            .from(playerRecords)
            .where(inArray(playerRecords.id, recordIds))
        : Promise.resolve([]),
      skinIds.length
        ? db
            .select({ id: skins.id, name: skins.name })
            .from(skins)
            .where(inArray(skins.id, skinIds))
        : Promise.resolve([]),
      tournamentIds.length
        ? db
            .select({ id: tournaments.id, name: tournaments.name })
            .from(tournaments)
            .where(inArray(tournaments.id, tournamentIds))
        : Promise.resolve([]),
      alertIds.length
        ? db
            .select({ id: adminAlerts.id, title: adminAlerts.title })
            .from(adminAlerts)
            .where(inArray(adminAlerts.id, alertIds))
        : Promise.resolve([]),
      announcementIds.length
        ? db
            .select({
              id: gameAnnouncements.id,
              title: gameAnnouncements.title,
            })
            .from(gameAnnouncements)
            .where(inArray(gameAnnouncements.id, announcementIds))
        : Promise.resolve([]),
    ]);

    const roomName = (roomId: string) => {
      const ffa = roomId.match(/^ffa-(\\d+)$/i);
      if (ffa) return "FFA " + ffa[1];
      const safeZone = roomId.match(/^safe-zone-(\\d+)$/i);
      if (safeZone) return "Güvenli Alan " + safeZone[1];
      return "Oyun odası";
    };
    const matchTargetLabels = new Map(
      relatedMatches.map((match) => [
        match.id,
        "Maç · " +
          roomName(match.roomId) +
          (match.startedAt
            ? " · " +
              new Date(match.startedAt).toLocaleDateString("tr-TR", {
                timeZone: "Europe/Istanbul",
              })
            : ""),
      ] as const),
    );
    const recordTargetLabels = new Map(
      relatedRecords.map((record) => [
        record.id,
        "Rekor · " +
          (record.recordTitle || record.playerName || "Oyuncu") +
          " · " +
          roomName(record.roomId) +
          " · " +
          record.score.toLocaleString("tr-TR") +
          " puan",
      ] as const),
    );
    const skinTargetLabels = new Map(
      relatedSkins.map((skin) => [skin.id, "Skin · " + skin.name] as const),
    );
    const tournamentTargetLabels = new Map(
      relatedTournaments.map((tournament) => [
        tournament.id,
        "Turnuva · " + tournament.name,
      ] as const),
    );
    const alertTargetLabels = new Map(
      relatedAlerts.map((alert) => [
        alert.id,
        "Yönetim uyarısı · " + alert.title,
      ] as const),
    );
    const announcementTargetLabels = new Map(
      relatedAnnouncements.map((announcement) => [
        announcement.id,
        "Oyun duyurusu · " + announcement.title,
      ] as const),
    );
    const targetLabels = new Map<string, string>([
      ...reportTargetLabels,
      ...matchTargetLabels,
      ...recordTargetLabels,
      ...skinTargetLabels,
      ...tournamentTargetLabels,
      ...alertTargetLabels,
      ...announcementTargetLabels,
    ]);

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
          const fallbackTargetLabels: Record<string, string> = {
            user: "Oyuncu hesabı",
            report: "Şikâyet kaydı",
            match: "Maç kaydı",
            player_record: "Oyuncu rekoru",
            skin: "Skin kaydı",
            tournament: "Turnuva kaydı",
            admin_alert: "Yönetim uyarısı",
            game_announcement: "Oyun duyurusu",
            admin_alerts: "Yönetim uyarıları",
            game_system: "Oyun sistemi",
            settings: "Oyun ayarları",
            tournament_room: "Turnuva odası",
          };
          const targetLabel = entry.targetId
            ? referenceLabels.get(entry.targetId) ??
              targetLabels.get(entry.targetId) ??
              fallbackTargetLabels[entry.targetType ?? ""] ??
              "İlgili kayıt"
            : null;
          if (entry.targetId && targetLabel)
            entryReferenceLabels[entry.targetId] = targetLabel;
          return {
            ...entry,
            targetLabel,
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
