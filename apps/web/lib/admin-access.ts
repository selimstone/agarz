import { NextRequest, NextResponse } from "next/server";
import { db } from "@agarz/database";
import { adminRoles } from "@agarz/database/schema";
import { eq } from "drizzle-orm";
import { getRequestUser } from "@/lib/auth-session";

export type AdminRole =
  "owner" | "administrator" | "moderator" | "support" | "auditor";

export async function requireAdmin(
  request: NextRequest,
  allowedRoles: AdminRole[] = ["owner", "administrator"],
) {
  const user = await getRequestUser(request);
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
