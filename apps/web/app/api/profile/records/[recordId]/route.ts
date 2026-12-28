import { and, asc, desc, eq } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import { accountActivityLogs, playerRecords } from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    recordTitle: z.string().trim().min(2).max(48),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ recordId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Rekor adını değiştirmek için giriş yapmalısın." },
      { status: 401 },
    );

  const { recordId } = await context.params;
  if (!z.string().uuid().safeParse(recordId).success)
    return NextResponse.json(
      { error: "Geçersiz rekor kimliği." },
      { status: 400 },
    );
  const parsed = schema.safeParse(await readJsonBody(request, 4_096));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Rekor adı 2–48 karakter olmalı." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [target] = await tx
        .select({
          id: playerRecords.id,
          userId: playerRecords.userId,
          roomId: playerRecords.roomId,
          score: playerRecords.score,
          recordTitle: playerRecords.recordTitle,
        })
        .from(playerRecords)
        .where(eq(playerRecords.id, recordId))
        .for("update")
        .limit(1);
      if (!target || target.userId !== user.id)
        return { error: "not-owner" as const };

      const [currentHolder] = await tx
        .select({
          id: playerRecords.id,
          userId: playerRecords.userId,
          score: playerRecords.score,
          recordTitle: playerRecords.recordTitle,
        })
        .from(playerRecords)
        .where(eq(playerRecords.roomId, target.roomId))
        .orderBy(
          desc(playerRecords.score),
          asc(playerRecords.createdAt),
          asc(playerRecords.id),
        )
        .limit(1);
      if (currentHolder?.id !== target.id)
        return { error: "not-current" as const };

      const [updated] = await tx
        .update(playerRecords)
        .set({ recordTitle: parsed.data.recordTitle })
        .where(
          and(
            eq(playerRecords.id, recordId),
            eq(playerRecords.userId, user.id),
          ),
        )
        .returning({
          id: playerRecords.id,
          roomId: playerRecords.roomId,
          score: playerRecords.score,
          recordTitle: playerRecords.recordTitle,
        });
      if (!updated) return { error: "not-owner" as const };

      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "record.title.update",
        targetType: "player_record",
        targetId: recordId,
        source: "home_profile",
        beforeState: {
          recordTitle: target.recordTitle,
          roomId: target.roomId,
          score: target.score,
        },
        afterState: {
          recordTitle: updated.recordTitle,
          roomId: updated.roomId,
          score: updated.score,
        },
      });
      return { error: null as null, record: updated };
    });

    if (result.error === "not-owner")
      return NextResponse.json(
        { error: "Bu rekor sana ait değil." },
        { status: 403 },
      );
    if (result.error === "not-current")
      return NextResponse.json(
        {
          error:
            "Yalnızca o oyun modunun güncel rekor sahibi rekor adını değiştirebilir.",
        },
        { status: 409 },
      );
    return NextResponse.json({ success: true, record: result.record });
  } catch (error) {
    console.error("Record title update failed", error);
    return NextResponse.json(
      { error: "Rekor adı kaydedilemedi." },
      { status: 503 },
    );
  }
}
