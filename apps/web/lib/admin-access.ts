import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import { adminRoles } from "@agarz/database/schema";
import { eq } from "drizzle-orm";
import { getAdminRequestUser } from "@/lib/auth-session";

export type AdminRole = "owner" | "administrator" | "moderator" | "support";

const ROLE_POWER: Record<AdminRole, number> = {
  owner: 4,
  administrator: 3,
  moderator: 1,
  support: 2,
};

export function canManageAdminTarget(
  actorRoles: readonly AdminRole[],
  targetRoles: readonly AdminRole[],
) {
  const actorPower = Math.max(0, ...actorRoles.map((role) => ROLE_POWER[role]));
  const targetPower = Math.max(
    0,
    ...targetRoles.map((role) => ROLE_POWER[role]),
  );
  return actorPower > targetPower;
}

export async function requireAdmin(
  request: NextRequest,
  allowedRoles: AdminRole[] = ["owner", "administrator"],
) {
  const user = await getAdminRequestUser(request);
  if (!user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Giriş yapman gerekiyor." },
        { status: 401 },
      ),
    };
  }

  const assignments = await db
    .select({ role: adminRoles.role })
    .from(adminRoles)
    .where(eq(adminRoles.userId, user.id));
  const roles = assignments.map((assignment) => assignment.role as AdminRole);
  if (!roles.some((role) => allowedRoles.includes(role))) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { error: "Bu işlem için admin yetkin bulunmuyor." },
        { status: 403 },
      ),
    };
  }

  return { ok: true as const, user, roles };
}
