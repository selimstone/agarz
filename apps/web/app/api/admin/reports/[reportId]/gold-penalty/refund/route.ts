import { and, eq, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  playerNotifications,
  reportGoldPenalties,
  reportGoldPenaltyRefunds,
  reports,
  walletBalances,
  walletLedger,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.object({
  reason: z.string().trim().min(5).max(500),
}).strict();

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
      { error: "İade gerekçesi en az 5 karakter olmalıdır." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [report] = await tx
        .select({ id: reports.id })
        .from(reports)
        .where(eq(reports.id, reportId))
        .for("update")
        .limit(1);
      if (!report) return { error: "not-found" as const };

      const [penalty] = await tx
        .select()
        .from(reportGoldPenalties)
        .where(eq(reportGoldPenalties.reportId, reportId))
        .for("update")
        .limit(1);
      if (!penalty) return { error: "no-penalty" as const };

      const [existing] = await tx
        .select({ reportId: reportGoldPenaltyRefunds.reportId })
        .from(reportGoldPenaltyRefunds)
        .where(eq(reportGoldPenaltyRefunds.reportId, reportId))
        .limit(1);
      if (existing) return { error: "already-refunded" as const };

      await tx
        .insert(walletBalances)
        .values({ userId: penalty.targetUserId })
        .onConflictDoNothing();
      const [wallet] = await tx
        .select({ gold: walletBalances.gold })
        .from(walletBalances)
        .where(eq(walletBalances.userId, penalty.targetUserId))
        .for("update")
        .limit(1);
      if (!wallet) throw new Error("Gold cüzdanı kilitlenemedi.");

      const [updated] = await tx
        .update(walletBalances)
        .set({
          gold: sql`${walletBalances.gold} + ${penalty.amount}`,
          updatedAt: new Date(),
        })
        .where(eq(walletBalances.userId, penalty.targetUserId))
        .returning({ gold: walletBalances.gold });
      if (!updated) throw new Error("Gold iadesi uygulanamadı.");

      const [ledger] = await tx
        .insert(walletLedger)
        .values({
          userId: penalty.targetUserId,
          actorUserId: access.user.id,
          currency: "gold",
          entryType: "credit",
          amount: penalty.amount,
          balanceAfter: updated.gold,
          reason: parsed.data.reason.trim().slice(0, 240),
          referenceId: reportId,
          metadata: {
            source: "report_gold_penalty_refund",
            reportId,
            balanceBefore: wallet.gold,
            balanceAfter: updated.gold,
          },
        })
        .returning({ id: walletLedger.id });
      if (!ledger) throw new Error("Gold iade işlem kaydı oluşturulamadı.");

      const [refund] = await tx
        .insert(reportGoldPenaltyRefunds)
        .values({
          reportId,
          targetUserId: penalty.targetUserId,
          actorUserId: access.user.id,
          ledgerId: ledger.id,
          amount: penalty.amount,
          balanceBefore: wallet.gold,
          balanceAfter: updated.gold,
          reason: parsed.data.reason.trim(),
        })
        .returning({ reportId: reportGoldPenaltyRefunds.reportId });

      const actionAt = new Date();
      const actionDate = new Intl.DateTimeFormat("tr-TR", {
        timeZone: "Europe/Istanbul",
        dateStyle: "medium",
        timeStyle: "short",
      }).format(actionAt);
      const [notification] = await tx
        .insert(playerNotifications)
        .values({
          userId: penalty.targetUserId,
          type: "gold_penalty_refund",
          title: "Gold Cezası İade Edildi",
          message:
            penalty.amount.toLocaleString("tr-TR") +
            " Gold hesabınıza iade edilmiştir.\nSebep: " +
            parsed.data.reason.trim() +
            "\nİşlem tarihi: " +
            actionDate,
          sourceRef: "report-gold-penalty-refund:" + reportId,
          metadata: {
            reportId,
            amount: penalty.amount,
            reason: parsed.data.reason.trim(),
            balanceBefore: wallet.gold,
            balanceAfter: updated.gold,
            createdAt: actionAt.toISOString(),
          },
        })
        .returning({ id: playerNotifications.id });
      if (!refund || !notification)
        throw new Error("Gold iadesi veya oyuncu bildirimi kaydedilemedi.");

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "notification.created",
        targetType: "user",
        targetId: penalty.targetUserId,
        reason: "Gold iade bildirimi oluşturuldu. İlgili şikâyet: #" + reportId.slice(0, 8).toUpperCase(),
        afterState: {
          notificationId: notification.id,
          reportId,
          type: "gold_penalty_refund",
        },
      });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "gold.penalty.refunded",
        targetType: "report",
        targetId: reportId,
        reason: parsed.data.reason.trim(),
        beforeState: {
          gold: wallet.gold,
          penaltyAmount: penalty.amount,
        },
        afterState: {
          targetUserId: penalty.targetUserId,
          amount: penalty.amount,
          gold: updated.gold,
          ledgerId: ledger.id,
        },
      });

      return {
        error: null as null,
        amount: penalty.amount,
        balanceBefore: wallet.gold,
        balanceAfter: updated.gold,
      };
    });

    if (result.error === "not-found")
      return NextResponse.json({ error: "Şikâyet bulunamadı." }, { status: 404 });
    if (result.error === "no-penalty")
      return NextResponse.json({ error: "Bu şikâyet için iade edilecek Gold cezası yok." }, { status: 409 });
    if (result.error === "already-refunded")
      return NextResponse.json({ error: "Bu Gold cezası daha önce iade edilmiş." }, { status: 409 });

    return NextResponse.json({ success: true, refund: result });
  } catch (error) {
    console.error("Report Gold penalty refund failed", error);
    return NextResponse.json(
      { error: "Gold cezası iade edilemedi." },
      { status: 503 },
    );
  }
}
