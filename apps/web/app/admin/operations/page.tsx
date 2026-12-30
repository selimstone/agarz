import AdminSystemClient from "../system/admin-system-client";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminOperationsPage() {
  await requireAdminPageAccess(["owner", "administrator"]);
  return <AdminSystemClient />;
}
