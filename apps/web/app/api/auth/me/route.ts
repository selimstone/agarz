import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { adminRoles } from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

const ADMIN_ROLE_PRIORITY = [
  "owner",
  "administrator",
  "moderator",
  "support",
  "auditor",
] as const;

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  try {
    const user = await getRequestUser(request);
    if (!user)
      return NextResponse.json(
        { user: null },
        { status: 401, headers: { "Cache-Control": "no-store" } },
      );
    const assignments = await db
      .select({ role: adminRoles.role })
      .from(adminRoles)
      .where(eq(adminRoles.userId, user.id));
    const roles = assignments.map((assignment) => assignment.role);
    const adminRole =
      ADMIN_ROLE_PRIORITY.find((role) => roles.includes(role)) ?? null;

    return NextResponse.json(
      { user, adminRole },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Session lookup failed", error);
    return NextResponse.json(
      { error: "Session lookup failed" },
      { status: 500 },
    );
  }
}
