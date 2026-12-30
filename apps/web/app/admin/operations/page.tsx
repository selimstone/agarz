import AdminOperationsCenter from "../admin-operations-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminOperationsPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminOperationsCenter />;
}
