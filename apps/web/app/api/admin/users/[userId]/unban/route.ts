import { NextRequest, NextResponse } from "next/server";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, adminRoles, bans, users } from "@agarz/database/schema";
import { canManageAdminTarget, requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(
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
  if (!z.string().uuid().safeParse(userId).success) {
    return NextResponse.json(
      { error: "Geçersiz kullanıcı kimliği." },
      { status: 400 },
    );
  }
  if (userId === access.user.id) {
    return NextResponse.json(
      { error: "Kendi hesabın üzerinde bu işlemi yapamazsın." },
      { status: 400 },
    );
  }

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
    const revoked = await tx
      .update(bans)
      .set({ revokedAt: now })
      .where(and(eq(bans.userId, userId), isNull(bans.revokedAt)))
      .returning({ id: bans.id });

    await tx.insert(adminAuditLog).values({
      actorUserId: access.user.id,
      action: "user.unban",
      targetType: "user",
      targetId: userId,
      reason: "Admin tarafından aktif yasaklar kaldırıldı.",
      afterState: { revokedBanIds: revoked.map((record) => record.id) },
    });

    return { error: null as null, count: revoked.length };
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
          "Yetki seviyenden daha üstte veya seninle aynı seviyede olan hesapların yasağını kaldıramazsın.",
      },
      { status: 403 },
    );
  return NextResponse.json({ success: true, revokedCount: result.count });
}
