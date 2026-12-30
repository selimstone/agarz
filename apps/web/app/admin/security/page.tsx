import AdminOperationsCenter from "../admin-operations-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminSecurityPage() {
  await requireAdminPageAccess(["owner", "administrator"]);
  return <AdminOperationsCenter initialTab="security" showTabs={false} />;
}
