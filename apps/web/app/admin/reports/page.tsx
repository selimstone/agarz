import AdminControlCenter from "../admin-control-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminReportsPage() {
  await requireAdminPageAccess([
    "owner",
    "administrator",
    "moderator",
    "support",
  ]);
  return <AdminControlCenter section="reports" />;
}
