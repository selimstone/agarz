import AdminOperationsCenter from "../admin-operations-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminRecordsPage() {
  await requireAdminPageAccess(["owner", "administrator", "moderator"]);
  return <AdminOperationsCenter initialTab="records" showTabs={false} />;
}
