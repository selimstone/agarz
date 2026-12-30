import AdminOperationsCenter from "../admin-operations-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminAlertsPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminOperationsCenter initialTab="alerts" showTabs={false} />;
}
