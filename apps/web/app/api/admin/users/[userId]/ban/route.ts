import { NextRequest, NextResponse } from "next/server";
import { and, eq, gt, isNull, or } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, adminRoles, bans, users } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const banSchema = z.object({
  reason: z.string().trim().min(5).max(500),
  durationHours: z.number().int().min(1).max(8_760).optional(),
}).strict();

export async function POST(request: NextRequest, context: { params: Promise<{ userId: string }> }) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator", "moderator"]);
  if (!access.ok) return access.response;

  const { userId } = await context.params;
  if (!z.string().uuid().safeParse(userId).success) {
    return NextResponse.json({ error: "Geçersiz kullanıcı kimliği." }, { status: 400 });
  }
  if (userId === access.user.id) {
    return NextResponse.json({ error: "Kendi hesabını yasaklayamazsın." }, { status: 400 });
  }

  const payload = banSchema.safeParse(await readJsonBody(request));
  if (!payload.success) {
    return NextResponse.json({ error: "Geçerli bir gerekçe ve süre belirt." }, { status: 400 });
  }

  try {
    const result = await db.transaction(async (tx) => {
      const [target] = await tx.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1);
      if (!target) return { error: "not-found" as const };

      const targetRoles = await tx.select({ role: adminRoles.role }).from(adminRoles).where(eq(adminRoles.userId, userId));
      if (targetRoles.length > 0 && !access.roles.includes("owner")) return { error: "protected" as const };

      const now = new Date();
      const [active] = await tx.select({ id: bans.id }).from(bans).where(and(
        eq(bans.userId, userId),
        isNull(bans.revokedAt),
        or(isNull(bans.expiresAt), gt(bans.expiresAt, now)),
      )).limit(1);
      if (active) return { error: "already-banned" as const };

      const expiresAt = payload.data.durationHours
        ? new Date(now.getTime() + payload.data.durationHours * 60 * 60 * 1_000)
        : null;
      const [banRecord] = await tx.insert(bans).values({
        userId,
        actorUserId: access.user.id,
        reason: payload.data.reason,
        expiresAt,
      }).returning({ id: bans.id });

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "user.ban",
        targetType: "user",
        targetId: userId,
        reason: payload.data.reason,
        afterState: { banId: banRecord?.id, expiresAt: expiresAt?.toISOString() ?? null },
      });
      return { error: null as null, banId: banRecord?.id };
    });

    if (result.error === "not-found") return NextResponse.json({ error: "Kullanıcı bulunamadı." }, { status: 404 });
    if (result.error === "protected") return NextResponse.json({ error: "Yönetici hesaplarını yalnızca ana yönetici yasaklayabilir." }, { status: 403 });
    if (result.error === "already-banned") return NextResponse.json({ error: "Kullanıcının zaten aktif yasağı var." }, { status: 409 });
    return NextResponse.json({ success: true, banId: result.banId });
  } catch (error) {
    console.error("Admin ban action failed", error);
    return NextResponse.json({ error: "Yasaklama işlemi tamamlanamadı." }, { status: 500 });
  }
}
