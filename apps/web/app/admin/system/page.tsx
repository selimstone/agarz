import AdminSystemClient from "./admin-system-client";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminSystemPage() {
  await requireAdminPageAccess(["owner", "administrator"]);
  return <AdminSystemClient />;
}
