import AdminOperationsCenter from "../admin-operations-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminRecordsPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminOperationsCenter initialTab="records" showTabs={false} />;
}
