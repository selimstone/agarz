import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt, gte, inArray, isNotNull, lt, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  consumeApiRateLimit,
  db,
  getIstanbulDayWindow,
  groupChatEvidence,
} from "@agarz/database";
import {
  accountActivityLogs,
  adminReportWorkflow,
  adminRoles,
  chatMessages,
  matches,
  reports,
  playerProfiles,
  users,
  teamMembers,
  teams,
  clanMembers,
  clans,
} from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const createReportSchema = z
  .object({
    category: z.enum([
      "cheating",
      "harassment",
      "inappropriate-name",
      "bug",
      "other",
    ]),
    details: z.string().trim().min(10).max(2_000),
    targetUserId: z.string().uuid().optional(),
    targetMembershipNumber: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
    idempotencyKey: z.string().uuid().optional(),
    matchId: z.string().uuid().optional(),
    roomId: z.string().trim().min(1).max(80).optional(),
    evidenceUrl: z
      .string()
      .trim()
      .url()
      .max(2_048)
      .refine((value) => {
        try {
          return new URL(value).protocol === "https:";
        } catch {
          return false;
        }
      })
      .optional(),
  })
  .strict()
  .refine(
    (data) =>
      Boolean(data.targetUserId) ||
      data.targetMembershipNumber !== undefined,
    { message: "Şikâyet edilen oyuncu gerekli." },
  );

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  }

  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Rapor göndermek için giriş yapmalısın." },
      { status: 401 },
    );
  }

  const parsed = createReportSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      {
        error:
          "Kategori, en az 10 karakterlik açıklama ve geçerli hedef bilgisi gerekli. Kanıt bağlantısı HTTPS olmalıdır.",
      },
      { status: 400 },
    );
  }

  try {
    const allowed = await consumeApiRateLimit(
      "report:" + user.id,
      5,
      10 * 60_000,
    );
    if (!allowed) {
      return NextResponse.json(
        { error: "10 dakika içinde en fazla 5 rapor gönderebilirsin." },
        { status: 429 },
      );
    }

    if (parsed.data.targetUserId && parsed.data.targetMembershipNumber !== undefined) {
      return NextResponse.json(
        { error: "Hedef oyuncu tek bir doğrulanmış kimlikle belirtilmelidir." },
        { status: 400 },
      );
    }

    let targetUserId = parsed.data.targetUserId ?? null;
    if (parsed.data.targetMembershipNumber !== undefined) {
      const [target] = await db
        .select({ userId: playerProfiles.userId })
        .from(playerProfiles)
        .where(eq(playerProfiles.membershipNumber, parsed.data.targetMembershipNumber))
        .limit(1);
      targetUserId = target?.userId ?? null;
    } else if (targetUserId) {
      const [target] = await db
        .select({ userId: playerProfiles.userId })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, targetUserId))
        .limit(1);
      targetUserId = target?.userId ?? null;
      if (!targetUserId) {
        return NextResponse.json(
          { error: "Raporlanan oyuncu bulunamadı." },
          { status: 404 },
        );
      }
    }

    if (parsed.data.targetMembershipNumber !== undefined && !targetUserId)
      return NextResponse.json(
        { error: "Raporlanan oyuncu bulunamadı." },
        { status: 404 },
      );
    if (targetUserId === user.id)
      return NextResponse.json(
        { error: "Kendi hesabını raporlayamazsın." },
        { status: 400 },
      );

    if (parsed.data.matchId) {
      const [match] = await db
        .select({ id: matches.id, roomId: matches.roomId })
        .from(matches)
        .where(eq(matches.id, parsed.data.matchId))
        .limit(1);
      if (!match)
        return NextResponse.json(
          { error: "Bağlı maç kaydı bulunamadı." },
          { status: 404 },
        );
      if (parsed.data.roomId && parsed.data.roomId !== match.roomId)
        return NextResponse.json(
          { error: "Maç ve oda bilgisi eşleşmiyor." },
          { status: 400 },
        );
    }

    const capturedAt = new Date();
    const { localDate, start: dayStart, end: dayEnd } =
      getIstanbulDayWindow(capturedAt);
    const [reporterTeamRows, targetTeamRows, reporterClanRows, targetClanRows] =
      targetUserId
        ? await Promise.all([
            db
              .select({ teamId: teamMembers.teamId })
              .from(teamMembers)
              .innerJoin(teams, eq(teams.id, teamMembers.teamId))
              .where(
                and(
                  eq(teamMembers.userId, user.id),
                  gt(teams.expiresAt, capturedAt),
                ),
              ),
            db
              .select({ teamId: teamMembers.teamId })
              .from(teamMembers)
              .innerJoin(teams, eq(teams.id, teamMembers.teamId))
              .where(
                and(
                  eq(teamMembers.userId, targetUserId),
                  gt(teams.expiresAt, capturedAt),
                ),
              ),
            db
              .select({ clanTag: clans.tag })
              .from(clanMembers)
              .innerJoin(clans, eq(clans.id, clanMembers.clanId))
              .where(eq(clanMembers.userId, user.id)),
            db
              .select({ clanTag: clans.tag })
              .from(clanMembers)
              .innerJoin(clans, eq(clans.id, clanMembers.clanId))
              .where(eq(clanMembers.userId, targetUserId)),
          ])
        : [[], [], [], []];
    const reporterTeamIds = new Set(reporterTeamRows.map((row) => row.teamId));
    const targetTeamIds = new Set(targetTeamRows.map((row) => row.teamId));
    const sharedTeamIds = [...reporterTeamIds].filter((id) => targetTeamIds.has(id));
    const reporterClanTags = new Set(reporterClanRows.map((row) => row.clanTag));
    const targetClanTags = new Set(targetClanRows.map((row) => row.clanTag));
    const sharedClanTags = [...reporterClanTags].filter((tag) => targetClanTags.has(tag));

    const participantRows = targetUserId
      ? await db
          .select({
            senderUserId: chatMessages.senderUserId,
            senderMembershipNumber: chatMessages.senderMembershipNumber,
            senderName: chatMessages.senderName,
            channel: chatMessages.channel,
            roomId: chatMessages.roomId,
            teamId: chatMessages.teamId,
            clanTag: chatMessages.clanTag,
            message: chatMessages.message,
            sentAt: chatMessages.sentAt,
          })
          .from(chatMessages)
          .where(
            and(
              inArray(chatMessages.senderUserId, [user.id, targetUserId]),
              gte(chatMessages.sentAt, dayStart),
              lt(chatMessages.sentAt, dayEnd),
              lt(chatMessages.sentAt, capturedAt),
            ),
          )
          .orderBy(desc(chatMessages.sentAt))
          .limit(3_001)
      : [];

    // Chat is delivered per room. Capture every participant message in a
    // room/channel where either side spoke, but only for a Team/Clan group
    // that both accounts belonged to when the report was submitted.
    const generalRoomIds = [
      ...new Set(
        participantRows
          .filter((row) => row.channel === "general")
          .map((row) => row.roomId),
      ),
    ];
    const sharedTeamRoomIds = [
      ...new Set(
        participantRows
          .filter(
            (row) =>
              row.channel === "team" &&
              row.teamId !== null &&
              sharedTeamIds.includes(row.teamId),
          )
          .map((row) => row.roomId),
      ),
    ];
    const sharedClanRoomIds = [
      ...new Set(
        participantRows
          .filter(
            (row) =>
              row.channel === "clan" &&
              row.clanTag !== null &&
              sharedClanTags.includes(row.clanTag),
          )
          .map((row) => row.roomId),
      ),
    ];

    const evidenceScopes: NonNullable<ReturnType<typeof and>>[] = [];
    if (generalRoomIds.length) {
      evidenceScopes.push(
        and(
          eq(chatMessages.channel, "general"),
          inArray(chatMessages.roomId, generalRoomIds),
        )!,
      );
    }
    if (sharedTeamIds.length && sharedTeamRoomIds.length) {
      evidenceScopes.push(
        and(
          eq(chatMessages.channel, "team"),
          inArray(chatMessages.teamId, sharedTeamIds),
          inArray(chatMessages.roomId, sharedTeamRoomIds),
        )!,
      );
    }
    if (sharedClanTags.length && sharedClanRoomIds.length) {
      evidenceScopes.push(
        and(
          eq(chatMessages.channel, "clan"),
          inArray(chatMessages.clanTag, sharedClanTags),
          inArray(chatMessages.roomId, sharedClanRoomIds),
        )!,
      );
    }

    const evidenceRowsNewestFirst = targetUserId && evidenceScopes.length
      ? await db
          .select({
            senderUserId: chatMessages.senderUserId,
            senderMembershipNumber: chatMessages.senderMembershipNumber,
            senderName: chatMessages.senderName,
            channel: chatMessages.channel,
            roomId: chatMessages.roomId,
            teamId: chatMessages.teamId,
            clanTag: chatMessages.clanTag,
            message: chatMessages.message,
            sentAt: chatMessages.sentAt,
          })
          .from(chatMessages)
          .where(
            and(
              gte(chatMessages.sentAt, dayStart),
              lt(chatMessages.sentAt, dayEnd),
              lt(chatMessages.sentAt, capturedAt),
              or(...evidenceScopes),
            ),
          )
          .orderBy(desc(chatMessages.sentAt))
          .limit(3_001)
      : [];
    const evidenceTruncated = evidenceRowsNewestFirst.length > 3_000;
    const evidenceRows = evidenceRowsNewestFirst.slice(0, 3_000).reverse();

    // A report is only actionable when the reported account actually spoke
    // in one of the eligible conversations on the selected local day.
    // No empty report row or admin queue item is created for inactive players.
    if (
      targetUserId &&
      !evidenceRows.some((row) => row.senderUserId === targetUserId)
    ) {
      return NextResponse.json(
        {
          error:
            "Bu oyuncunun bugün ortak sohbetlerde kayıtlı bir mesajı bulunamadı. Kanıt olmadan şikâyet oluşturulmadı.",
          code: "no_target_chat_evidence",
        },
        { status: 422, headers: { "Cache-Control": "no-store" } },
      );
    }

    const channels = targetUserId
      ? groupChatEvidence(evidenceRows, sharedTeamIds, sharedClanTags)
      : { general: [], team: [], clan: [] };
    const messageCount =
      channels.general.length + channels.team.length + channels.clan.length;
    const evidenceSnapshot = {
      timezone: "Europe/Istanbul",
      localDate,
      capturedAt: capturedAt.toISOString(),
      availability: messageCount ? "captured" : "no_messages",
      messageCount,
      truncated: evidenceTruncated,
      note: messageCount
        ? null
        : "Şikâyet gününde ortak sohbetlerde kayıtlı mesaj bulunamadı. Geçmiş mesajlar geriye dönük oluşturulmaz.",
      privacyScope:
        "Genel sohbet: aynı oyun odasında ilgili oyunculardan en az birinin konuştuğu gün içi sohbet. Team/Clan: yalnızca iki oyuncunun ortak üyesi olduğu grup ve aynı oyun odasındaki gün içi sohbet. Araya katılan herkes adı ve oyuncu numarasıyla delile eklenir.",
      channels,
    };

    const result = await db.transaction(async (tx) => {
      // Serialize report submissions from the same reporter so concurrent
      // requests cannot create two active reports for the same target.
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");

      if (parsed.data.idempotencyKey) {
        const [sameRequest] = await tx
          .select({
            id: reports.id,
            status: reports.status,
            createdAt: reports.createdAt,
          })
          .from(reports)
          .where(
            and(
              eq(reports.reporterUserId, user.id),
              eq(reports.idempotencyKey, parsed.data.idempotencyKey),
            ),
          )
          .limit(1);

        if (sameRequest) {
          return {
            report: sameRequest,
            duplicate: true,
            activeDuplicate: false,
          };
        }
      }

      if (targetUserId) {
        const [activeReport] = await tx
          .select({
            id: reports.id,
            status: reports.status,
            createdAt: reports.createdAt,
          })
          .from(reports)
          .where(
            and(
              eq(reports.reporterUserId, user.id),
              eq(reports.targetUserId, targetUserId),
              inArray(reports.status, ["open", "reviewing"]),
            ),
          )
          .limit(1);

        if (activeReport) {
          return {
            report: activeReport,
            duplicate: true,
            activeDuplicate: true,
          };
        }
      }

      const [created] = await tx
        .insert(reports)
        .values({
          reporterUserId: user.id,
          targetUserId,
          category: parsed.data.category,
          details: parsed.data.details,
          evidenceSnapshot,
          evidenceCapturedAt: capturedAt,
          idempotencyKey: parsed.data.idempotencyKey ?? null,
        })
        .onConflictDoNothing()
        .returning({
          id: reports.id,
          status: reports.status,
          createdAt: reports.createdAt,
        });

      const existing = !created && parsed.data.idempotencyKey
        ? (await tx
            .select({
              id: reports.id,
              status: reports.status,
              createdAt: reports.createdAt,
            })
            .from(reports)
            .where(
              and(
                eq(reports.reporterUserId, user.id),
                eq(reports.idempotencyKey, parsed.data.idempotencyKey),
              ),
            )
            .limit(1))[0]
        : null;
      const report = created ?? existing;
      if (!report) return null;

      if (created) {
        await tx.insert(accountActivityLogs).values({
          actorUserId: user.id,
          subjectUserId: targetUserId,
          action: "report.create",
          targetType: "report",
          targetId: created.id,
          source: "report_api",
          afterState: {
            category: parsed.data.category,
            targetUserId,
            targetMembershipNumber: parsed.data.targetMembershipNumber ?? null,
            status: created.status,
            evidenceMessageCount: evidenceRows.length,
            evidenceLocalDate: localDate,
            matchId: parsed.data.matchId ?? null,
            roomId: parsed.data.roomId ?? null,
            evidenceUrl: parsed.data.evidenceUrl ?? null,
          },
        });
      }
      return { report, duplicate: !created, activeDuplicate: false };
    });
    if (!result)
      return NextResponse.json(
        { error: "Rapor kaydedilemedi." },
        { status: 500 },
      );
    if (result.activeDuplicate) {
      return NextResponse.json(
        {
          error:
            "Bu oyuncu için zaten açık bir şikâyetin var. Şikâyet kapandıktan sonra yeniden şikâyet edebilirsin.",
          existingReportId: result.report.id,
        },
        { status: 409, headers: { "Cache-Control": "no-store" } },
      );
    }

    return NextResponse.json(
      { report: result.report, duplicate: result.duplicate },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Report submission failed", error);
    return NextResponse.json(
      { error: "Rapor hizmeti şu anda kullanılamıyor." },
      { status: 503 },
    );
  }
}

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });

  try {
    const rows = await db
      .select({
        id: reports.id,
        category: reports.category,
        details: reports.details,
        status: reports.status,
        createdAt: reports.createdAt,
        assignedToUserId: adminReportWorkflow.assignedToUserId,
      })
      .from(reports)
      .innerJoin(
        adminReportWorkflow,
        eq(adminReportWorkflow.reportId, reports.id),
      )
      .where(
        and(
          eq(reports.reporterUserId, user.id),
          inArray(reports.status, ["open", "reviewing"]),
          isNotNull(adminReportWorkflow.assignedToUserId),
          sql`${reports.evidenceSnapshot}->>'availability' = 'captured'`,
          sql`COALESCE((${reports.evidenceSnapshot}->>'messageCount')::int, 0) > 0`,
        ),
      )
      .orderBy(desc(reports.createdAt))
      .limit(50);

    const assignedIds = [
      ...new Set(
        rows
          .map((row) => row.assignedToUserId)
          .filter((id): id is string => Boolean(id)),
      ),
    ];
    const [assignedProfiles, assignedRoleRows] = assignedIds.length
      ? await Promise.all([
          db
            .select({
              userId: playerProfiles.userId,
              publicName: playerProfiles.publicName,
              membershipNumber: playerProfiles.membershipNumber,
            })
            .from(playerProfiles)
            .where(inArray(playerProfiles.userId, assignedIds)),
          db
            .select({
              userId: adminRoles.userId,
              role: adminRoles.role,
            })
            .from(adminRoles)
            .innerJoin(users, eq(users.id, adminRoles.userId))
            .where(
              and(
                inArray(adminRoles.userId, assignedIds),
                eq(users.status, "active"),
              ),
            ),
        ])
      : [[], []];

    const profileByUserId = new Map(
      assignedProfiles.map((profile) => [profile.userId, profile]),
    );
    const rolesByUserId = new Map<string, string[]>();
    for (const assignment of assignedRoleRows) {
      const current = rolesByUserId.get(assignment.userId) ?? [];
      if (!current.includes(assignment.role)) current.push(assignment.role);
      rolesByUserId.set(assignment.userId, current);
    }
    const allowedRoles = new Set(["owner", "administrator", "moderator", "support"]);
    const assignedByUserId = new Map<
      string,
      {
        name: string;
        membershipNumber: number | null;
        roles: string[];
      }
    >();
    for (const [assignedUserId, roles] of rolesByUserId) {
      const activeRoles = roles.filter((role) => allowedRoles.has(role));
      if (!activeRoles.length) continue;
      const profile = profileByUserId.get(assignedUserId);
      assignedByUserId.set(assignedUserId, {
        name:
          profile?.publicName ??
          (profile?.membershipNumber
            ? "Oyuncu #" + profile.membershipNumber
            : "Atanmış yönetici"),
        membershipNumber: profile?.membershipNumber ?? null,
        roles: activeRoles,
      });
    }

    const visibleRows = rows.filter(
      (row) =>
        row.assignedToUserId !== null &&
        assignedByUserId.has(row.assignedToUserId),
    );
    const events = visibleRows.length
      ? await db
          .select({
            targetId: accountActivityLogs.targetId,
            afterState: accountActivityLogs.afterState,
          })
          .from(accountActivityLogs)
          .where(
            and(
              eq(accountActivityLogs.targetType, "report"),
              eq(accountActivityLogs.action, "report.create"),
              inArray(
                accountActivityLogs.targetId,
                visibleRows.map((row) => row.id),
              ),
            ),
          )
          .orderBy(desc(accountActivityLogs.createdAt))
      : [];
    const createById = new Map<string, (typeof events)[number]>();
    for (const event of events) {
      if (event.targetId && !createById.has(event.targetId))
        createById.set(event.targetId, event);
    }

    return NextResponse.json(
      {
        reports: visibleRows.map((row) => {
          const createdState = createById.get(row.id)?.afterState ?? {};
          const assignedModerator = row.assignedToUserId
            ? assignedByUserId.get(row.assignedToUserId)
            : undefined;
          return {
            id: row.id,
            category: row.category,
            details: row.details,
            status: row.status,
            createdAt: row.createdAt,
            assignedModerator: assignedModerator
              ? {
                  name: assignedModerator.name,
                  membershipNumber: assignedModerator.membershipNumber,
                  roles: assignedModerator.roles,
                }
              : null,
            matchId:
              typeof createdState.matchId === "string"
                ? createdState.matchId
                : null,
            roomId:
              typeof createdState.roomId === "string"
                ? createdState.roomId
                : null,
            evidenceUrl:
              typeof createdState.evidenceUrl === "string"
                ? createdState.evidenceUrl
                : null,
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Own assigned reports lookup failed", error);
    return NextResponse.json(
      { error: "Atanmış şikâyetlerin şu anda alınamadı." },
      { status: 503 },
    );
  }
}
