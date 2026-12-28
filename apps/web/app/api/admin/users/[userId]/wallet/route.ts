import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  adminRoles,
  playerProfiles,
  walletBalances,
  walletLedger,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    operation: z.enum(["credit", "debit"]),
    amount: z.number().int().min(1).max(1_000_000),
    reason: z.string().trim().min(5).max(240),
  })
  .strict();

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const { userId } = await context.params;
  if (!z.string().uuid().safeParse(userId).success)
    return NextResponse.json(
      { error: "Geçersiz kullanıcı kimliği." },
      { status: 400 },
    );
  try {
    const [wallet] = await db
      .select({
        gold: walletBalances.gold,
        bonusGold: walletBalances.bonusGold,
      })
      .from(walletBalances)
      .where(eq(walletBalances.userId, userId))
      .limit(1);
    const history = await db
      .select({
        id: walletLedger.id,
        entryType: walletLedger.entryType,
        amount: walletLedger.amount,
        balanceAfter: walletLedger.balanceAfter,
        reason: walletLedger.reason,
        actorUserId: walletLedger.actorUserId,
        createdAt: walletLedger.createdAt,
      })
      .from(walletLedger)
      .where(eq(walletLedger.userId, userId))
      .orderBy(sql`${walletLedger.createdAt} DESC`)
      .limit(50);
    return NextResponse.json(
      { balance: wallet ?? { gold: 0, bonusGold: 0 }, history },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin wallet history lookup failed", error);
    return NextResponse.json(
      { error: "Gold geçmişi alınamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
  ]);
  if (!access.ok) return access.response;

  const { userId } = await context.params;
  if (!z.string().uuid().safeParse(userId).success)
    return NextResponse.json(
      { error: "Geçersiz kullanıcı kimliği." },
      { status: 400 },
    );
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      {
        error:
          "İşlem, 1–1.000.000 arası tutar ve en az 5 karakterlik gerekçe gerekli.",
      },
      { status: 400 },
    );
  const canManageAdministratorWallet = access.roles.some((role) =>
    ["owner", "administrator"].includes(role),
  );
  if (parsed.data.operation === "debit" && !canManageAdministratorWallet) {
    return NextResponse.json(
      { error: "Moderator yalnızca oyuncuya Gold ekleyebilir." },
      { status: 403 },
    );
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select({
          userId: playerProfiles.userId,
          publicName: playerProfiles.publicName,
        })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, userId))
        .limit(1);
      if (!profile) return { error: "not-found" as const };

      const targetRoles = await tx
        .select({ role: adminRoles.role })
        .from(adminRoles)
        .where(eq(adminRoles.userId, userId));
      if (targetRoles.length > 0 && !canManageAdministratorWallet)
        return { error: "protected" as const };

      await tx.insert(walletBalances).values({ userId }).onConflictDoNothing();
      const [wallet] = await tx
        .select()
        .from(walletBalances)
        .where(eq(walletBalances.userId, userId))
        .for("update")
        .limit(1);
      if (!wallet) throw new Error("Wallet row could not be locked");

      if (
        parsed.data.operation === "debit" &&
        wallet.gold < parsed.data.amount
      ) {
        return { error: "insufficient" as const, balance: wallet.gold };
      }

      const balanceAfter =
        parsed.data.operation === "credit"
          ? wallet.gold + parsed.data.amount
          : wallet.gold - parsed.data.amount;

      const [updated] = await tx
        .update(walletBalances)
        .set({
          gold:
            parsed.data.operation === "credit"
              ? sql`${walletBalances.gold} + ${parsed.data.amount}`
              : sql`${walletBalances.gold} - ${parsed.data.amount}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(walletBalances.userId, userId),
            ...(parsed.data.operation === "debit"
              ? [gte(walletBalances.gold, parsed.data.amount)]
              : []),
          ),
        )
        .returning({ gold: walletBalances.gold });
      if (!updated)
        return { error: "insufficient" as const, balance: wallet.gold };

      await tx.insert(walletLedger).values({
        userId,
        actorUserId: access.user.id,
        currency: "gold",
        entryType: "adjustment",
        amount: parsed.data.amount,
        balanceAfter: updated.gold,
        reason: parsed.data.reason,
        metadata: { operation: parsed.data.operation, source: "admin" },
      });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "wallet.gold_adjusted",
        targetType: "user",
        targetId: userId,
        reason: parsed.data.reason,
        beforeState: { gold: wallet.gold },
        afterState: {
          gold: updated.gold,
          amount: parsed.data.amount,
          operation: parsed.data.operation,
        },
      });

      return {
        error: null as null,
        balance: updated.gold,
        publicName: profile.publicName,
      };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı." },
        { status: 404 },
      );
    if (result.error === "protected")
      return NextResponse.json(
        {
          error:
            "Bu yönetici hesabının Gold bakiyesini düzenlemek için Owner veya Admin yetkisi gerekir.",
        },
        { status: 403 },
      );
    if (result.error === "insufficient")
      return NextResponse.json(
        { error: "Oyuncunun Gold bakiyesi bu işlem için yetersiz." },
        { status: 409 },
      );
    return NextResponse.json({
      success: true,
      balance: result.balance,
      publicName: result.publicName,
    });
  } catch (error) {
    console.error("Admin Gold adjustment failed", error);
    return NextResponse.json(
      { error: "Gold bakiyesi güncellenemedi." },
      { status: 503 },
    );
  }
}
