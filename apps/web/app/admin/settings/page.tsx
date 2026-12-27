import AdminSettingsWorkspace from "./admin-settings-workspace";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminSettingsPage() {
  const access = await requireAdminPageAccess(["owner", "administrator"]);
  return (
    <AdminSettingsWorkspace
      canAccessGeneral={access.roles.includes("owner")}
    />
  );
}
