import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  adminRoles,
  chatMutes,
  users,
} from "@agarz/database/schema";
import { canManageAdminTarget, requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("mute"),
      reason: z.string().trim().min(5).max(500),
      durationHours: z.number().int().min(1).max(720),
    })
    .strict(),
  z.object({ action: z.literal("unmute") }).strict(),
]);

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
      { error: "Sohbet yasağı işlemi veya süresi geçersiz." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [target] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (!target) return { error: "not-found" as const };

      const targetRoles = await tx
        .select({ role: adminRoles.role })
        .from(adminRoles)
        .where(eq(adminRoles.userId, userId));
      if (
        !canManageAdminTarget(
          access.roles,
          targetRoles.map((item) => item.role),
        )
      )
        return { error: "protected" as const };

      const now = new Date();
      if (parsed.data.action === "mute") {
        const [existing] = await tx
          .select({ id: chatMutes.id })
          .from(chatMutes)
          .where(
            and(
              eq(chatMutes.userId, userId),
              isNull(chatMutes.revokedAt),
              or(isNull(chatMutes.expiresAt), gt(chatMutes.expiresAt, now)),
            ),
          )
          .limit(1);
        if (existing) return { error: "already-muted" as const };

        const expiresAt = new Date(
          now.getTime() + parsed.data.durationHours * 60 * 60 * 1_000,
        );
        const [created] = await tx
          .insert(chatMutes)
          .values({
            userId,
            actorUserId: access.user.id,
            reason: parsed.data.reason,
            expiresAt,
          })
          .returning({ id: chatMutes.id, expiresAt: chatMutes.expiresAt });

        await tx.insert(adminAuditLog).values({
          actorUserId: access.user.id,
          action: "user.chat_muted",
          targetType: "user",
          targetId: userId,
          reason: parsed.data.reason,
          afterState: {
            muteId: created?.id,
            expiresAt: expiresAt.toISOString(),
          },
        });
        return { error: null as null, action: "muted" as const, expiresAt };
      }

      const revoked = await tx
        .update(chatMutes)
        .set({ revokedAt: now })
        .where(
          and(
            eq(chatMutes.userId, userId),
            isNull(chatMutes.revokedAt),
            or(isNull(chatMutes.expiresAt), gt(chatMutes.expiresAt, now)),
          ),
        )
        .returning({ id: chatMutes.id });
      if (revoked.length > 0) {
        await tx.insert(adminAuditLog).values({
          actorUserId: access.user.id,
          action: "user.chat_unmuted",
          targetType: "user",
          targetId: userId,
          reason: "Sohbet yasağı yönetici tarafından kaldırıldı.",
          beforeState: { muteIds: revoked.map((item) => item.id) },
        });
      }
      return {
        error: null as null,
        action: "unmuted" as const,
        revokedCount: revoked.length,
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
            "Yönetici hesaplarının sohbet yetkisini yalnızca ana yönetici yönetebilir.",
        },
        { status: 403 },
      );
    if (result.error === "already-muted")
      return NextResponse.json(
        { error: "Kullanıcının zaten aktif sohbet yasağı var." },
        { status: 409 },
      );

    return NextResponse.json(
      {
        success: true,
        action: result.action,
        ...(result.action === "muted"
          ? { expiresAt: result.expiresAt.toISOString() }
          : { revokedCount: result.revokedCount }),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin chat mute update failed", error);
    return NextResponse.json(
      { error: "Sohbet yasağı güncellenemedi." },
      { status: 503 },
    );
  }
}
