import { and, eq, gte, max, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  nameOwnerships,
  playerProfiles,
  walletBalances,
  walletLedger,
} from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const purchaseSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(3)
      .max(24)
      .regex(/^[\p{L}\p{N}_-]+$/u)
      .refine((value) => value.normalize("NFKC").toLowerCase() !== "guest"),
  })
  .strict();

function getNamePrice() {
  const configured = Number.parseInt(
    process.env.NAME_PURCHASE_PRICE_GOLD ?? "1000",
    10,
  );
  return Number.isSafeInteger(configured) && configured > 0 ? configured : 1000;
}

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "İsim satın almak için giriş yapmalısın." },
      { status: 401 },
    );
  return NextResponse.json(
    { priceGold: getNamePrice() },
    { headers: { "Cache-Control": "no-store" } },
  );
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "İsim satın almak için giriş yapmalısın." },
      { status: 401 },
    );

  const parsed = purchaseSchema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "3–24 karakterli, geçerli bir oyuncu adı gir." },
      { status: 400 },
    );

  const name = parsed.data.name.normalize("NFKC");
  const nameKey = name.toLowerCase();
  const price = getNamePrice();

  try {
    const result = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select({
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
        })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .for("update")
        .limit(1);
      if (!profile) return { error: "profile" as const };

      // The browser sends the target profile number from the visible
      // /home/{id} page. The authenticated session is independently checked
      // against the database-owned membership number above; do not rely on
      // Referer, which reverse proxies and privacy settings may omit or rewrite.
      const profileNumberHeader = request.headers.get("x-agarz-profile-number");
      const profilePageRequest =
        profileNumberHeader === String(profile.membershipNumber);
      if (!profilePageRequest) return { error: "profile-page" as const };

      const [profileOwner] = await tx
        .select({ userId: playerProfiles.userId })
        .from(playerProfiles)
        .where(sql`lower(${playerProfiles.publicName}) = ${nameKey}`)
        .limit(1);
      if (profileOwner && profileOwner.userId !== user.id)
        return { error: "taken" as const };

      const [existing] = await tx
        .select({
          ownerUserId: nameOwnerships.ownerUserId,
          reserved: nameOwnerships.reserved,
        })
        .from(nameOwnerships)
        .where(eq(nameOwnerships.nameKey, nameKey))
        .limit(1);
      if (existing?.reserved || (existing && existing.ownerUserId !== user.id))
        return { error: "taken" as const };

      if (existing?.ownerUserId === user.id) {
        const [activated] = await tx
          .update(playerProfiles)
          .set({ publicName: name, updatedAt: new Date() })
          .where(eq(playerProfiles.userId, user.id))
          .returning({ publicName: playerProfiles.publicName });
        const [wallet] = await tx
          .select({ gold: walletBalances.gold })
          .from(walletBalances)
          .where(eq(walletBalances.userId, user.id))
          .limit(1);
        await tx.insert(accountActivityLogs).values({
          actorUserId: user.id,
          subjectUserId: user.id,
          action: "name.activate",
          targetType: "player_name",
          targetId: nameKey,
          outcome: "success",
          source: "home_profile",
          beforeState: { publicName: profile.publicName },
          afterState: { publicName: activated?.publicName ?? name },
          metadata: { alreadyOwned: true },
        });
        return {
          error: null as null,
          publicName: activated?.publicName ?? name,
          balance: wallet?.gold ?? 0,
          priceGold: 0,
          activated: true,
        };
      }

      await tx
        .insert(walletBalances)
        .values({ userId: user.id })
        .onConflictDoNothing();
      const [wallet] = await tx
        .select({ gold: walletBalances.gold })
        .from(walletBalances)
        .where(eq(walletBalances.userId, user.id))
        .for("update")
        .limit(1);
      if (!wallet) return { error: "wallet" as const };
      if (wallet.gold < price)
        return {
          error: "insufficient" as const,
          balance: wallet.gold,
        };

      const [updatedWallet] = await tx
        .update(walletBalances)
        .set({
          gold: sql`${walletBalances.gold} - ${price}`,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(walletBalances.userId, user.id),
            gte(walletBalances.gold, price),
          ),
        )
        .returning({ gold: walletBalances.gold });
      if (!updatedWallet) return { error: "balance-changed" as const };

      const [lastNameOrder] = await tx
        .select({ sortOrder: max(nameOwnerships.sortOrder) })
        .from(nameOwnerships)
        .where(eq(nameOwnerships.ownerUserId, user.id));
      const nextSortOrder = (lastNameOrder?.sortOrder ?? -1) + 1;

      await tx.insert(nameOwnerships).values({
        name,
        nameKey,
        ownerUserId: user.id,
        reserved: false,
        sortOrder: nextSortOrder,
      });
      const [updatedProfile] = await tx
        .update(playerProfiles)
        .set({ publicName: name, updatedAt: new Date() })
        .where(eq(playerProfiles.userId, user.id))
        .returning({ publicName: playerProfiles.publicName });
      if (!updatedProfile) throw new Error("Profile update failed");

      await tx.insert(walletLedger).values({
        userId: user.id,
        actorUserId: user.id,
        currency: "gold",
        entryType: "debit",
        amount: price,
        balanceAfter: updatedWallet.gold,
        reason: "Oyuncu adı satın alımı",
        referenceId: "name-purchase:" + nameKey,
        metadata: { name },
      });

      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "name.purchase",
        targetType: "player_name",
        targetId: nameKey,
        outcome: "success",
        source: "home_profile",
        beforeState: {
          publicName: profile.publicName,
          gold: wallet.gold,
        },
        afterState: {
          publicName: updatedProfile.publicName,
          gold: updatedWallet.gold,
        },
        metadata: { priceGold: price, name },
      });

      return {
        error: null as null,
        publicName: updatedProfile.publicName,
        balance: updatedWallet.gold,
      };
    });

    if (result.error === "profile")
      return NextResponse.json(
        { error: "Profil bulunamadı." },
        { status: 404 },
      );
    if (result.error === "profile-page")
      return NextResponse.json(
        {
          error:
            "İsim satın alma işlemi yalnızca kendi /home/{id} profil sayfandan yapılabilir.",
        },
        { status: 403 },
      );
    if (result.error === "wallet")
      return NextResponse.json(
        { error: "Cüzdan bulunamadı." },
        { status: 503 },
      );
    if (result.error === "taken")
      return NextResponse.json(
        { error: "Bu oyuncu adı başka bir hesaba ait." },
        { status: 409 },
      );
    if (result.error === "insufficient")
      return NextResponse.json(
        {
          error: `Yetersiz Gold. Gerekli: ${price.toLocaleString("tr-TR")}, mevcut: ${result.balance.toLocaleString("tr-TR")}.`,
          balance: result.balance,
          priceGold: price,
        },
        { status: 402 },
      );
    if (result.error === "balance-changed")
      return NextResponse.json(
        { error: "Gold bakiyesi değişti. Lütfen tekrar dene." },
        { status: 409 },
      );

    return NextResponse.json(
      {
        success: true,
        publicName: result.publicName,
        balance: result.balance,
        priceGold: "priceGold" in result ? result.priceGold : price,
        activated: "activated" in result ? result.activated : false,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return NextResponse.json(
        {
          error:
            "Bu oyuncu adı aynı anda başka bir hesap tarafından satın alındı.",
        },
        { status: 409 },
      );
    console.error("Player name purchase failed", error);
    return NextResponse.json(
      { error: "Oyuncu adı satın alınamadı." },
      { status: 500 },
    );
  }
}
