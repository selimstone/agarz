import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, getSession } from "@agarz/database";
import { adminRoles } from "@agarz/database/schema";
import AdminClient from "./admin-client";
import "./admin.css";

export default async function AdminPage() {
  try {
    const cookieStore = await cookies();
    const token = cookieStore.get("agarz_session")?.value;
    if (!token) redirect("/admin/giris");
    const user = await getSession(token);
    if (!user) redirect("/admin/giris");
    const assignments = await db
      .select({ role: adminRoles.role })
      .from(adminRoles)
      .where(eq(adminRoles.userId, user.id));
    if (
      !assignments.some((item) =>
        ["owner", "administrator", "moderator", "support", "auditor"].includes(
          item.role,
        ),
      )
    ) {
      redirect("/admin/giris");
    }
  } catch {
    redirect("/admin/giris");
  }
  return <AdminClient />;
}
