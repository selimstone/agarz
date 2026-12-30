import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  adminRoles,
  userSessions,
} from "@agarz/database/schema";
import { canManageAdminTarget, requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ sessionId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const { sessionId } = await context.params;
  if (!z.string().uuid().safeParse(sessionId).success)
    return NextResponse.json(
      { error: "Geçersiz oturum kimliği." },
      { status: 400 },
    );
  try {
    const result = await db.transaction(async (tx) => {
      const [session] = await tx
        .select({
          id: userSessions.id,
          userId: userSessions.userId,
          expiresAt: userSessions.expiresAt,
          lastSeenAt: userSessions.lastSeenAt,
        })
        .from(userSessions)
        .where(eq(userSessions.id, sessionId))
        .for("update")
        .limit(1);
      if (!session) return { error: "not-found" as const };
      if (session.userId === access.user.id) return { error: "self" as const };
      const [admin] = await tx
        .select({ role: adminRoles.role })
        .from(adminRoles)
        .where(eq(adminRoles.userId, session.userId))
        .limit(1);
      if (!admin) return { error: "not-admin" as const };
      const targetRoles = await tx.select({ role: adminRoles.role }).from(adminRoles).where(eq(adminRoles.userId, session.userId));
      if (!canManageAdminTarget(access.roles, targetRoles.map((item) => item.role))) return { error: "protected" as const };
      await tx.delete(userSessions).where(eq(userSessions.id, sessionId));
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "security.admin_session_revoked",
        targetType: "admin_session",
        targetId: sessionId,
        reason: "Yönetici oturumu güvenlik merkezinden sonlandırıldı.",
        beforeState: {
          userId: session.userId,
          expiresAt: session.expiresAt,
          lastSeenAt: session.lastSeenAt,
        },
        afterState: { revoked: true },
      });
      return { error: null as null };
    });
    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Oturum bulunamadı." },
        { status: 404 },
      );
    if (result.error === "self")
      return NextResponse.json(
        { error: "Kendi aktif oturumunu bu ekrandan sonlandıramazsın." },
        { status: 409 },
      );
    if (result.error === "protected")
      return NextResponse.json({ error: "Yetki seviyenden üstte veya seninle aynı seviyedeki yöneticilerin oturumlarını sonlandıramazsın." }, { status: 403 });
    if (result.error === "not-admin")
      return NextResponse.json(
        { error: "Bu oturum bir yönetici hesabına ait değil." },
        { status: 409 },
      );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin session revoke failed", error);
    return NextResponse.json(
      { error: "Yönetici oturumu sonlandırılamadı." },
      { status: 503 },
    );
  }
}
