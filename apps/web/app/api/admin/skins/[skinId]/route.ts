import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, skins } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    decision: z.enum(["approve", "reject"]),
    reason: z.string().trim().max(500).optional(),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ skinId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
    "support",
  ]);
  if (!access.ok) return access.response;

  const { skinId } = await context.params;
  if (!z.string().uuid().safeParse(skinId).success)
    return NextResponse.json(
      { error: "Geçersiz skin kimliği." },
      { status: 400 },
    );
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçersiz moderasyon kararı." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [before] = await tx
        .select({
          id: skins.id,
          ownerUserId: skins.ownerUserId,
          name: skins.name,
          moderationStatus: skins.moderationStatus,
          source: skins.source,
          priceGold: skins.priceGold,
        })
        .from(skins)
        .where(eq(skins.id, skinId))
        .for("update")
        .limit(1);
      if (!before || before.source !== "user_upload")
        return { error: "not-found" as const };
      if (before.moderationStatus !== "pending")
        return { error: "already-reviewed" as const };

      const nextStatus =
        parsed.data.decision === "approve" ? "approved" : "rejected";
      const [updated] = await tx
        .update(skins)
        .set({
          moderationStatus: nextStatus,
          visibility: nextStatus === "approved" ? "public" : "private",
        })
        .where(and(eq(skins.id, skinId), eq(skins.moderationStatus, "pending")))
        .returning({ id: skins.id, moderationStatus: skins.moderationStatus });

      if (!updated) return { error: "already-reviewed" as const };
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action:
          parsed.data.decision === "approve"
            ? "skin.approved"
            : "skin.rejected",
        targetType: "skin",
        targetId: skinId,
        reason:
          parsed.data.reason?.trim() ||
          (parsed.data.decision === "approve"
            ? "Skin markette yayınlandı."
            : "Skin moderasyon tarafından reddedildi."),
        beforeState: {
          moderationStatus: before.moderationStatus,
          visibility: "public",
        },
        afterState: {
          moderationStatus: nextStatus,
          visibility: nextStatus === "approved" ? "public" : "private",
        },
      });
      return { error: null as null, moderationStatus: nextStatus };
    });
    if (result.error === "not-found")
      return NextResponse.json({ error: "Skin bulunamadı." }, { status: 404 });
    if (result.error === "already-reviewed")
      return NextResponse.json(
        { error: "Skin daha önce incelenmiş." },
        { status: 409 },
      );
    return NextResponse.json({
      success: true,
      moderationStatus: result.moderationStatus,
    });
  } catch (error) {
    console.error("Skin moderation failed", error);
    return NextResponse.json(
      { error: "Skin moderasyon kararı kaydedilemedi." },
      { status: 503 },
    );
  }
}
