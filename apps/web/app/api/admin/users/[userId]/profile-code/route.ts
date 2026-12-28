import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  adminAuditLog,
  adminRoles,
  playerProfiles,
} from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
const schema = z
  .object({
    membershipNumber: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    reason: z.string().trim().min(5).max(240),
  })
  .strict();

export async function PATCH(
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
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli hesap numarası ve işlem gerekçesi gerekli." },
      { status: 400 },
    );
  try {
    const result = await db.transaction(async (tx) => {
      const [ownerRole] = await tx
        .select({ userId: adminRoles.userId })
        .from(adminRoles)
        .where(and(eq(adminRoles.userId, userId), eq(adminRoles.role, "owner")))
        .limit(1);
      if (ownerRole) return { error: "owner-protected" as const };
      const [before] = await tx
        .select({
          membershipNumber: playerProfiles.membershipNumber,
          publicName: playerProfiles.publicName,
        })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, userId))
        .for("update")
        .limit(1);
      if (!before) return { error: "not-found" as const };
      const [updated] = await tx
        .update(playerProfiles)
        .set({
          membershipNumber: parsed.data.membershipNumber,
          updatedAt: new Date(),
        })
        .where(eq(playerProfiles.userId, userId))
        .returning({
          profileCode: playerProfiles.profileCode,
          membershipNumber: playerProfiles.membershipNumber,
        });
      if (!updated) return { error: "not-found" as const };
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "member.membership_number_updated",
        targetType: "user",
        targetId: userId,
        reason: parsed.data.reason,
        beforeState: {
          membershipNumber: before.membershipNumber,
        },
        afterState: {
          membershipNumber: updated.membershipNumber,
        },
      });
      return {
        error: null as null,
        publicName: before.publicName,
        membershipNumber: updated.membershipNumber,
      };
    });
    if (result.error === "owner-protected")
      return NextResponse.json(
        {
          error: "Owner hesabının üyelik numarası bu ekrandan değiştirilemez.",
        },
        { status: 403 },
      );
    if (result.error)
      return NextResponse.json(
        { error: "Kullanıcı bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    const databaseError = error as {
      code?: string;
      cause?: { code?: string; constraint?: string; constraint_name?: string };
    };
    if (databaseError.code === "23505" || databaseError.cause?.code === "23505")
      return NextResponse.json(
        {
          error: "Bu hesap numarası başka bir kullanıcı tarafından kullanılıyor. Farklı bir numara seç.",
        },
        { status: 409 },
      );
    console.error("Admin profile code update failed", error);
    return NextResponse.json(
      { error: "Profil kodu güncellenemedi." },
      { status: 503 },
    );
  }
}
