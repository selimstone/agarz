import AdminControlCenter from "../admin-control-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminSettingsPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminControlCenter section="settings" />;
}
