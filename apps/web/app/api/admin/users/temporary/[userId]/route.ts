import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  adminAuditLog,
  userSessions,
  users,
} from "@agarz/database/schema";
import { isSameOriginRequest } from "@/lib/auth-session";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const { userId } = await context.params;
  if (!/^[0-9a-f-]{36}$/i.test(userId))
    return NextResponse.json(
      { error: "Kullanıcı bulunamadı." },
      { status: 404 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [target] = await tx
        .select({
          id: users.id,
          email: users.email,
          status: users.status,
          isTemporary: users.isTemporary,
          temporaryExpiresAt: users.temporaryExpiresAt,
        })
        .from(users)
        .where(eq(users.id, userId))
        .for("update")
        .limit(1);
      if (!target) return { error: "not-found" as const };
      if (!target.isTemporary) return { error: "not-temporary" as const };
      if (target.status === "suspended")
        return { error: "already-disabled" as const };

      await tx
        .update(users)
        .set({ status: "suspended", updatedAt: new Date() })
        .where(and(eq(users.id, userId), eq(users.isTemporary, true)));
      await tx.delete(userSessions).where(eq(userSessions.userId, userId));

      await tx.insert(accountActivityLogs).values({
        actorUserId: access.user.id,
        subjectUserId: userId,
        action: "account.temporary.disable",
        targetType: "user",
        targetId: userId,
        outcome: "success",
        source: "admin_panel",
        beforeState: {
          status: target.status,
          temporaryExpiresAt: target.temporaryExpiresAt?.toISOString() ?? null,
        },
        afterState: { status: "suspended" },
      });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "temporary_account.disable",
        targetType: "user",
        targetId: userId,
        reason: "Admin panel temporary account deactivation",
        beforeState: { status: target.status },
        afterState: { status: "suspended" },
      });

      return { error: null as null, email: target.email };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı." },
        { status: 404 },
      );
    if (result.error === "not-temporary")
      return NextResponse.json(
        { error: "Bu hesap geçici hesap olarak işaretlenmemiş." },
        { status: 409 },
      );
    if (result.error === "already-disabled")
      return NextResponse.json(
        { error: "Bu geçici hesap zaten devre dışı." },
        { status: 409 },
      );

    return NextResponse.json(
      { success: true, email: result.email, status: "suspended" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Temporary account deactivation failed", error);
    return NextResponse.json(
      { error: "Geçici hesap devre dışı bırakılamadı." },
      { status: 503 },
    );
  }
}
