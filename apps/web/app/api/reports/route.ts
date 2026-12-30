import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq, gt, gte, inArray, lt } from "drizzle-orm";
import { z } from "zod";
import {
  consumeApiRateLimit,
  db,
  getIstanbulDayWindow,
  groupChatEvidence,
} from "@agarz/database";
import {
  accountActivityLogs,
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
  .strict();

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

    const evidenceRowsNewestFirst = targetUserId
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
          .limit(1_001)
      : [];
    const evidenceTruncated = evidenceRowsNewestFirst.length > 1_000;
    const evidenceRows = evidenceRowsNewestFirst.slice(0, 1_000).reverse();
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
        : evidenceRows.length
          ? "Bu tarihte mesajlar kaydedilmişti ancak ortak Team/Clan grubu bulunmadığı için özel kanal mesajları delile eklenmedi."
          : "Şikâyet gününde ilgili oyuncular için kayıtlı sohbet mesajı bulunamadı. Geçmiş mesajlar geriye dönük oluşturulmaz.",
      privacyScope:
        "Genel sohbetten yalnızca şikâyet eden ve edilen oyuncuların mesajları; Team ve Clan sohbetlerinden ise yalnızca iki oyuncunun ortak grup kayıtları alınır.",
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
      })
      .from(reports)
      .where(eq(reports.reporterUserId, user.id))
      .orderBy(desc(reports.createdAt))
      .limit(20);
    const events = rows.length
      ? await db
          .select({
            targetId: accountActivityLogs.targetId,
            action: accountActivityLogs.action,
            afterState: accountActivityLogs.afterState,
            createdAt: accountActivityLogs.createdAt,
          })
          .from(accountActivityLogs)
          .where(
            and(
              eq(accountActivityLogs.targetType, "report"),
              inArray(accountActivityLogs.action, ["report.create", "report.appeal"]),
              inArray(accountActivityLogs.targetId, rows.map((row) => row.id)),
            ),
          )
          .orderBy(desc(accountActivityLogs.createdAt))
      : [];
    const createById = new Map<string, (typeof events)[number]>();
    const appealById = new Map<string, (typeof events)[number]>();
    for (const event of events) {
      if (!event.targetId) continue;
      if (event.action === "report.create" && !createById.has(event.targetId))
        createById.set(event.targetId, event);
      if (event.action === "report.appeal" && !appealById.has(event.targetId))
        appealById.set(event.targetId, event);
    }

    return NextResponse.json(
      {
        reports: rows.map((row) => {
          const createdEvent = createById.get(row.id);
          const appealEvent = appealById.get(row.id);
          const createdState = createdEvent?.afterState ?? {};
          const appealState = appealEvent?.afterState ?? {};
          return {
            ...row,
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
            appeal: appealEvent
              ? {
                  message:
                    typeof appealState.message === "string"
                      ? appealState.message
                      : "",
                  createdAt: appealEvent.createdAt,
                }
              : null,
          };
        }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Own reports lookup failed", error);
    return NextResponse.json(
      { error: "Raporların alınamadı." },
      { status: 500 },
    );
  }
}
