import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, clans } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z
  .object({
    name: z.string().trim().min(2).max(48),
    tag: z
      .string()
      .trim()
      .min(2)
      .max(12)
      .regex(/^[A-Za-z0-9_-]+$/),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ clanId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const { clanId } = await context.params;
  if (!z.string().uuid().safeParse(clanId).success)
    return NextResponse.json(
      { error: "Geçersiz klan kimliği." },
      { status: 400 },
    );
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli klan adı ve etiketi gerekli." },
      { status: 400 },
    );
  try {
    const result = await db.transaction(async (tx) => {
      const [before] = await tx
        .select({ name: clans.name, tag: clans.tag })
        .from(clans)
        .where(eq(clans.id, clanId))
        .for("update")
        .limit(1);
      if (!before) return null;
      const [updated] = await tx
        .update(clans)
        .set(parsed.data)
        .where(eq(clans.id, clanId))
        .returning({ id: clans.id, name: clans.name, tag: clans.tag });
      await tx
        .insert(adminAuditLog)
        .values({
          actorUserId: access.user.id,
          action: "clan.updated",
          targetType: "clan",
          targetId: clanId,
          reason: "Admin clan management",
          beforeState: before,
          afterState: parsed.data,
        });
      return updated;
    });
    if (!result)
      return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });
    return NextResponse.json({ success: true, clan: result });
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return NextResponse.json(
        { error: "Bu klan etiketi zaten kullanılıyor." },
        { status: 409 },
      );
    console.error("Admin clan update failed", error);
    return NextResponse.json(
      { error: "Klan güncellenemedi." },
      { status: 503 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ clanId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const { clanId } = await context.params;
  if (!z.string().uuid().safeParse(clanId).success)
    return NextResponse.json(
      { error: "Geçersiz klan kimliği." },
      { status: 400 },
    );
  try {
    const removed = await db.transaction(async (tx) => {
      const [before] = await tx
        .select({
          name: clans.name,
          tag: clans.tag,
          ownerUserId: clans.ownerUserId,
        })
        .from(clans)
        .where(eq(clans.id, clanId))
        .for("update")
        .limit(1);
      if (!before) return false;
      await tx.delete(clans).where(eq(clans.id, clanId));
      await tx
        .insert(adminAuditLog)
        .values({
          actorUserId: access.user.id,
          action: "clan.disbanded",
          targetType: "clan",
          targetId: clanId,
          reason: "Admin disbanded clan",
          beforeState: before,
        });
      return true;
    });
    if (!removed)
      return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin clan disband failed", error);
    return NextResponse.json({ error: "Klan kapatılamadı." }, { status: 503 });
  }
}
