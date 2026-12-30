import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, getSession } from "@agarz/database";
import { adminRoles } from "@agarz/database/schema";
import { ADMIN_SESSION_COOKIE } from "@/lib/auth-session";

export async function requireAdminPageAccess(
  allowedRoles: readonly string[] = [
    "owner",
    "administrator",
    "moderator",
    "support",
  ],
) {
  const cookieStore = await cookies();
  const token = cookieStore.get(ADMIN_SESSION_COOKIE)?.value;
  if (!token) redirect("/admin/giris");

  let user: Awaited<ReturnType<typeof getSession>>;
  try {
    user = await getSession(token);
  } catch {
    redirect("/admin/giris");
  }
  if (!user) redirect("/admin/giris");

  let assignments: Array<{ role: string }>;
  try {
    assignments = await db
      .select({ role: adminRoles.role })
      .from(adminRoles)
      .where(eq(adminRoles.userId, user.id));
  } catch {
    redirect("/admin/giris");
  }
  const roles = assignments.map((item) => item.role);
  if (!roles.some((role) => allowedRoles.includes(role))) {
    redirect("/admin/giris");
  }
  return { userId: user.id, roles };
}
