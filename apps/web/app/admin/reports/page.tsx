import AdminClient from "../admin-client";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminReportsPage() {
  await requireAdminPageAccess();
  return <AdminClient initialSection="reports" />;
}
