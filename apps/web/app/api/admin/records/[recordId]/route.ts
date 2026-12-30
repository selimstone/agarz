import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, playerRecords, users } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    reviewStatus: z.enum(["pending", "verified", "void"]),
    reviewNote: z.string().trim().max(500).nullable().optional(),
    userId: z.string().uuid().nullable().optional(),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ recordId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;
  const { recordId } = await context.params;
  if (!z.string().uuid().safeParse(recordId).success)
    return NextResponse.json(
      { error: "Geçersiz rekor kimliği." },
      { status: 400 },
    );
  const parsed = schema.safeParse(await readJsonBody(request, 4096));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Rekor inceleme bilgileri geçersiz." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [before] = await tx
        .select()
        .from(playerRecords)
        .where(eq(playerRecords.id, recordId))
        .for("update")
        .limit(1);
      if (!before) return { error: "not-found" as const };
      if (parsed.data.userId) {
        const [user] = await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, parsed.data.userId))
          .limit(1);
        if (!user) return { error: "user" as const };
      }
      const [after] = await tx
        .update(playerRecords)
        .set({
          reviewStatus: parsed.data.reviewStatus,
          reviewNote:
            parsed.data.reviewNote !== undefined
              ? parsed.data.reviewNote
              : before.reviewNote,
          reviewedByUserId: access.user.id,
          reviewedAt: new Date(),
          ...(parsed.data.userId !== undefined
            ? { userId: parsed.data.userId }
            : {}),
        })
        .where(eq(playerRecords.id, recordId))
        .returning();
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "record.review_updated",
        targetType: "player_record",
        targetId: recordId,
        reason:
          parsed.data.reviewNote?.trim() ||
          "Rekor inceleme durumu güncellendi.",
        beforeState: {
          userId: before.userId,
          reviewStatus: before.reviewStatus,
          reviewNote: before.reviewNote,
          score: before.score,
          roomId: before.roomId,
        },
        afterState: after
          ? {
              userId: after.userId,
              reviewStatus: after.reviewStatus,
              reviewNote: after.reviewNote,
              score: after.score,
              roomId: after.roomId,
            }
          : {},
      });
      return { error: null as null, record: after };
    });
    if (result.error === "not-found")
      return NextResponse.json({ error: "Rekor bulunamadı." }, { status: 404 });
    if (result.error === "user")
      return NextResponse.json(
        { error: "Yeni rekor sahibi bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ success: true, record: result.record });
  } catch (error) {
    console.error("Admin record review update failed", error);
    return NextResponse.json(
      { error: "Rekor güncellenemedi." },
      { status: 503 },
    );
  }
}
