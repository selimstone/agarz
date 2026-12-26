import { NextRequest, NextResponse } from "next/server";
import { and, eq, gte } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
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

const baseNameSchema = z
  .string()
  .trim()
  .min(3)
  .max(24)
  .regex(/^[\p{L}\p{N}_-]+$/u);
const purchaseNameSchema = baseNameSchema.refine(
  (value) => value.normalize("NFKC").toLowerCase() !== "guest",
);

function purchasePrice(): number {
  const configured = Number(process.env.NAME_PURCHASE_PRICE_GOLD ?? "1000");
  return Number.isSafeInteger(configured) && configured > 0
    ? Math.min(configured, 1_000_000)
    : 1_000;
}

export async function GET(request: NextRequest) {
  const parsed = baseNameSchema.safeParse(
    request.nextUrl.searchParams.get("q") ?? "",
  );
  if (!parsed.success)
    return NextResponse.json(
      {
        error:
          "İsim 3–24 karakter olmalı; harf, sayı, alt çizgi ve tire kullanılabilir.",
      },
      { status: 400 },
    );
  const name = parsed.data.normalize("NFKC");
  const nameKey = name.toLowerCase();
  try {
    let viewerId: string | null = null;
    try {
      viewerId = (await getRequestUser(request))?.id ?? null;
    } catch {
      /* optional viewer session */
    }
    const [ownership] = await db
      .select({
        ownerUserId: nameOwnerships.ownerUserId,
        reserved: nameOwnerships.reserved,
        ownerMembershipNumber: playerProfiles.membershipNumber,
      })
      .from(nameOwnerships)
      .leftJoin(
        playerProfiles,
        eq(playerProfiles.userId, nameOwnerships.ownerUserId),
      )
      .where(eq(nameOwnerships.nameKey, nameKey))
      .limit(1);
    return NextResponse.json(
      {
        name,
        available: !ownership,
        reserved: ownership?.reserved ?? false,
        ownedByMe: Boolean(viewerId && ownership?.ownerUserId === viewerId),
        ownerMembershipNumber: ownership?.ownerMembershipNumber ?? null,
        priceGold: purchasePrice(),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Name ownership lookup failed", error);
    return NextResponse.json(
      {
        error:
          error instanceof Error && error.message.includes("DATABASE_URL")
            ? error.message
            : "İsim sahipliği şu anda sorgulanamıyor.",
      },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  let user: Awaited<ReturnType<typeof getRequestUser>>;
  try {
    user = await getRequestUser(request);
  } catch (error) {
    console.error("Name purchase session lookup failed", error);
    return NextResponse.json(
      { error: "Oturum doğrulaması için veritabanına ulaşılamıyor." },
      { status: 503 },
    );
  }
  if (!user)
    return NextResponse.json(
      { error: "İsim satın almak için giriş yapmalısın." },
      { status: 401 },
    );
  const payload = z
    .object({ name: purchaseNameSchema })
    .strict()
    .safeParse(await readJsonBody(request));
  if (!payload.success)
    return NextResponse.json(
      { error: "Guest sistem adı satın alınamaz; geçerli bir oyuncu adı gir." },
      { status: 400 },
    );
  const name = payload.data.name.normalize("NFKC");
  const nameKey = name.toLowerCase();
  const price = purchasePrice();

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({
          ownerUserId: nameOwnerships.ownerUserId,
          reserved: nameOwnerships.reserved,
        })
        .from(nameOwnerships)
        .where(eq(nameOwnerships.nameKey, nameKey))
        .for("update")
        .limit(1);
      if (existing?.reserved || (existing && existing.ownerUserId !== user.id))
        return { status: "taken" as const };
      if (existing?.ownerUserId === user.id) {
        await tx
          .update(playerProfiles)
          .set({ publicName: name, updatedAt: new Date() })
          .where(eq(playerProfiles.userId, user.id));
        return { status: "owned" as const, balance: null };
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
      if (!wallet || wallet.gold < price) return { status: "funds" as const };

      const [created] = await tx
        .insert(nameOwnerships)
        .values({
          name,
          nameKey,
          ownerUserId: user.id,
          reserved: false,
        })
        .onConflictDoNothing()
        .returning({ id: nameOwnerships.id });
      if (!created) return { status: "taken" as const };

      const [updatedWallet] = await tx
        .update(walletBalances)
        .set({
          gold: wallet.gold - price,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(walletBalances.userId, user.id),
            gte(walletBalances.gold, price),
          ),
        )
        .returning({ gold: walletBalances.gold });
      if (!updatedWallet)
        throw new Error("Gold balance changed during purchase");

      await tx.insert(walletLedger).values({
        userId: user.id,
        actorUserId: user.id,
        currency: "gold",
        entryType: "debit",
        amount: price,
        balanceAfter: updatedWallet.gold,
        reason: "Permanent player name purchase",
        referenceId: created.id,
        metadata: { name, nameKey },
      });
      await tx
        .update(playerProfiles)
        .set({ publicName: name, updatedAt: new Date() })
        .where(eq(playerProfiles.userId, user.id));
      return { status: "purchased" as const, balance: updatedWallet.gold };
    });
    if (result.status === "taken")
      return NextResponse.json(
        {
          error:
            "Bu isim zaten başka bir hesaba ait veya sistem tarafından ayrılmış.",
        },
        { status: 409 },
      );
    if (result.status === "funds")
      return NextResponse.json(
        {
          error: "İsim satın almak için yeterli Gold bakiyen yok.",
          priceGold: price,
        },
        { status: 409 },
      );
    return NextResponse.json({
      success: true,
      purchased: result.status === "purchased",
      name,
      balance: result.balance,
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return NextResponse.json(
        { error: "Bu isim artık kullanılamıyor." },
        { status: 409 },
      );
    console.error("Name purchase failed", error);
    return NextResponse.json(
      { error: "İsim satın alma işlemi tamamlanamadı." },
      { status: 503 },
    );
  }
}
