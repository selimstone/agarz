import { and, eq, gte, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  playerNotifications,
  reportGoldPenalties,
  reports,
  walletBalances,
  walletLedger,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    amount: z.number().int().min(1).max(1_000_000),
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ reportId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const { reportId } = await context.params;
  if (!z.string().uuid().safeParse(reportId).success)
    return NextResponse.json({ error: "Geçersiz şikâyet numarası." }, { status: 400 });
  const parsed = schema.safeParse(await readJsonBody(request, 4_096));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Ceza miktarı ve en az 5 karakterlik gerekçe gerekli." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [report] = await tx
        .select({
          id: reports.id,
          targetUserId: reports.targetUserId,
          status: reports.status,
          reviewedAt: reports.reviewedAt,
        })
        .from(reports)
        .where(eq(reports.id, reportId))
        .for("update")
        .limit(1);
      if (!report) return { error: "not-found" as const };
      if (!report.targetUserId) return { error: "no-target" as const };
      if (!report.reviewedAt) return { error: "not-reviewed" as const };
      if (report.status === "resolved" || report.status === "dismissed")
        return { error: "closed" as const };

      const [existing] = await tx
        .select({ reportId: reportGoldPenalties.reportId })
        .from(reportGoldPenalties)
        .where(eq(reportGoldPenalties.reportId, reportId))
        .limit(1);
      if (existing) return { error: "already-applied" as const };

      await tx
        .insert(walletBalances)
        .values({ userId: report.targetUserId })
        .onConflictDoNothing();
      const [wallet] = await tx
        .select({ gold: walletBalances.gold })
        .from(walletBalances)
        .where(eq(walletBalances.userId, report.targetUserId))
        .for("update")
        .limit(1);
      if (!wallet) throw new Error("Gold cüzdanı kilitlenemedi.");
      if (wallet.gold < parsed.data.amount)
        return { error: "insufficient" as const, balance: wallet.gold };

      const [updated] = await tx
        .update(walletBalances)
        .set({
          gold: sql`${walletBalances.gold} - ${parsed.data.amount}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(walletBalances.userId, report.targetUserId),
            gte(walletBalances.gold, parsed.data.amount),
          ),
        )
        .returning({ gold: walletBalances.gold });
      if (!updated)
        return { error: "insufficient" as const, balance: wallet.gold };

      const [ledger] = await tx
        .insert(walletLedger)
        .values({
          userId: report.targetUserId,
          actorUserId: access.user.id,
          currency: "gold",
          entryType: "debit",
          amount: parsed.data.amount,
          balanceAfter: updated.gold,
          reason: parsed.data.reason.trim().slice(0, 240),
          referenceId: reportId,
          metadata: {
            source: "report_gold_penalty",
            reportId,
            balanceBefore: wallet.gold,
            balanceAfter: updated.gold,
          },
        })
        .returning({ id: walletLedger.id });
      if (!ledger) throw new Error("Gold işlem kaydı oluşturulamadı.");

      await tx.insert(reportGoldPenalties).values({
        reportId,
        targetUserId: report.targetUserId,
        actorUserId: access.user.id,
        ledgerId: ledger.id,
        amount: parsed.data.amount,
        balanceBefore: wallet.gold,
        balanceAfter: updated.gold,
        reason: parsed.data.reason.trim(),
      });

      const actionAt = new Date();
      const actionDate = new Intl.DateTimeFormat("tr-TR", {
        timeZone: "Europe/Istanbul",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(actionAt);
      const notificationMessage =
        "Sohbet kayıtlarınız incelenmiştir. Tespit edilen kural ihlali nedeniyle hesabınızdan " +
        parsed.data.amount.toLocaleString("tr-TR") +
        " Gold kesilmiştir.\nSebep: " +
        parsed.data.reason.trim() +
        "\nİşlem tarihi: " +
        actionDate;

      const [notification] = await tx
        .insert(playerNotifications)
        .values({
          userId: report.targetUserId,
          type: "gold_penalty",
          title: "Gold Cezası Uygulandı",
          message: notificationMessage,
          sourceRef: "report-gold-penalty:" + reportId,
          metadata: {
            reportId,
            amount: parsed.data.amount,
            reason: parsed.data.reason.trim(),
            balanceBefore: wallet.gold,
            balanceAfter: updated.gold,
            createdAt: actionAt.toISOString(),
          },
        })
        .returning({ id: playerNotifications.id });
      if (!notification) throw new Error("Oyuncu bildirimi oluşturulamadı.");

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "notification.created",
        targetType: "user",
        targetId: report.targetUserId,
        reason: "Gold cezası bildirimi oluşturuldu. İlgili şikâyet: #" + reportId.slice(0, 8).toUpperCase(),
        afterState: {
          notificationId: notification.id,
          reportId,
          type: "gold_penalty",
        },
      });

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "gold.penalty.applied",
        targetType: "report",
        targetId: reportId,
        reason: parsed.data.reason.trim(),
        beforeState: { gold: wallet.gold },
        afterState: {
          targetUserId: report.targetUserId,
          amount: parsed.data.amount,
          gold: updated.gold,
          ledgerId: ledger.id,
        },
      });
      return {
        error: null as null,
        amount: parsed.data.amount,
        balanceBefore: wallet.gold,
        balanceAfter: updated.gold,
      };
    });

    if (result.error === "not-found")
      return NextResponse.json({ error: "Şikâyet bulunamadı." }, { status: 404 });
    if (result.error === "no-target")
      return NextResponse.json({ error: "Şikâyette hedef oyuncu bulunmuyor." }, { status: 400 });
    if (result.error === "closed")
      return NextResponse.json({ error: "Sonuçlandırılmış şikâyete ceza uygulanamaz." }, { status: 409 });
    if (result.error === "not-reviewed")
      return NextResponse.json({ error: "Gold cezasından önce sohbet delillerinin incelenmesi gerekir." }, { status: 409 });
    if (result.error === "already-applied")
      return NextResponse.json({ error: "Bu şikâyet için daha önce Gold cezası uygulanmış." }, { status: 409 });
    if (result.error === "insufficient")
      return NextResponse.json(
        { error: "Oyuncunun Gold bakiyesi bu ceza için yetersiz.", balance: result.balance },
        { status: 409 },
      );

    return NextResponse.json({ success: true, penalty: result });
  } catch (error) {
    console.error("Report Gold penalty failed", error);
    return NextResponse.json(
      { error: "Gold cezası uygulanamadı." },
      { status: 503 },
    );
  }
}
