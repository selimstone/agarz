import AdminSettingsWorkspace from "./admin-settings-workspace";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminSettingsPage() {
  await requireAdminPageAccess(["owner", "administrator"]);
  return <AdminSettingsWorkspace />;
}
