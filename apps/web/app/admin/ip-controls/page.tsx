import AdminIpControls from "../admin-ip-controls";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminIpControlsPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminIpControls />;
}
