import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, adminRoles, users } from "@agarz/database/schema";
import { canManageAdminTarget, requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const roleSchema = z
  .object({
    role: z.enum(["administrator", "moderator", "support"]),
  })
  .strict();

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const { userId } = await context.params;
  if (!z.string().uuid().safeParse(userId).success)
    return NextResponse.json(
      { error: "Geçersiz kullanıcı kimliği." },
      { status: 400 },
    );
  if (userId === access.user.id)
    return NextResponse.json({ error: "Kendi yönetici rollerini değiştiremezsin." }, { status: 400 });

  const payload = roleSchema.safeParse(await readJsonBody(request));
  if (!payload.success)
    return NextResponse.json({ error: "Geçersiz yönetici rolü." }, { status: 400 });
  if (access.roles.includes("administrator") && payload.data.role === "administrator")
    return NextResponse.json({ error: "Yönetici rolü yalnızca Owner tarafından verilebilir." }, { status: 403 });

  try {
    const result = await db.transaction(async (tx) => {
      const [target] = await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .limit(1);
      if (!target) return { error: "not-found" as const };
      const targetRoles = await tx.select({ role: adminRoles.role }).from(adminRoles).where(eq(adminRoles.userId, userId));
      if (!canManageAdminTarget(access.roles, targetRoles.map((item) => item.role))) return { error: "protected" as const };
      const [existing] = await tx
        .select({ role: adminRoles.role })
        .from(adminRoles)
        .where(
          and(
            eq(adminRoles.userId, userId),
            eq(adminRoles.role, payload.data.role),
          ),
        )
        .limit(1);
      if (existing) return { error: "exists" as const };

      await tx.insert(adminRoles).values({
        userId,
        role: payload.data.role,
        grantedByUserId: access.user.id,
      });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "admin.role.grant",
        targetType: "user",
        targetId: userId,
        reason: payload.data.role + " rolü verildi.",
        afterState: { role: payload.data.role },
      });
      return { error: null as null };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı." },
        { status: 404 },
      );
    if (result.error === "protected") return NextResponse.json({ error: "Bu hesabın yönetici rolünü değiştirmek için yetkin yetersiz." }, { status: 403 });
    if (result.error === "exists")
      return NextResponse.json(
        { error: "Bu kullanıcıda söz konusu rol zaten var." },
        { status: 409 },
      );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin role grant failed", error);
    return NextResponse.json(
      { error: "Yönetici rolü verilemedi." },
      { status: 500 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  const { userId } = await context.params;
  if (!z.string().uuid().safeParse(userId).success)
    return NextResponse.json(
      { error: "Geçersiz kullanıcı kimliği." },
      { status: 400 },
    );
  if (userId === access.user.id)
    return NextResponse.json({ error: "Kendi yönetici rollerini değiştiremezsin." }, { status: 400 });

  const payload = roleSchema.safeParse(await readJsonBody(request));
  if (!payload.success)
    return NextResponse.json(
      { error: "Geçersiz yönetici rolü." },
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
      const targetRoles = await tx.select({ role: adminRoles.role }).from(adminRoles).where(eq(adminRoles.userId, userId));
      if (!canManageAdminTarget(access.roles, targetRoles.map((item) => item.role))) return { error: "protected" as const };
      const removed = await tx
        .delete(adminRoles)
        .where(
          and(
            eq(adminRoles.userId, userId),
            eq(adminRoles.role, payload.data.role),
          ),
        )
        .returning({ role: adminRoles.role });
      if (removed.length === 0) return { error: "missing" as const };

      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "admin.role.revoke",
        targetType: "user",
        targetId: userId,
        reason: payload.data.role + " rolü kaldırıldı.",
        beforeState: { role: payload.data.role },
      });
      return { error: null as null };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı." },
        { status: 404 },
      );
    if (result.error === "protected") return NextResponse.json({ error: "Bu hesabın yönetici rolünü değiştirmek için yetkin yetersiz." }, { status: 403 });
    if (result.error === "missing")
      return NextResponse.json(
        { error: "Kullanıcıda bu rol bulunmuyor." },
        { status: 404 },
      );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin role revoke failed", error);
    return NextResponse.json(
      { error: "Yönetici rolü kaldırılamadı." },
      { status: 500 },
    );
  }
}
