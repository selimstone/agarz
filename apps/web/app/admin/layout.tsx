import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, getSession } from "@agarz/database";
import { adminRoles } from "@agarz/database/schema";
import { SESSION_COOKIE } from "@/lib/auth-session";

const allowedRoles = [
  "owner",
  "administrator",
  "moderator",
  "support",
  "auditor",
] as const;

export default async function AdminLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  const user = token ? await getSession(token) : null;
  if (!user) redirect("/?auth=login");

  const [role] = await db
    .select({ role: adminRoles.role })
    .from(adminRoles)
    .where(eq(adminRoles.userId, user.id))
    .limit(1);
  if (
    !role ||
    !allowedRoles.includes(role.role as (typeof allowedRoles)[number])
  ) {
    redirect("/");
  }
  return <>{children}</>;
}
