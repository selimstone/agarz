import AdminServers from "../admin-servers";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminServersPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminServers />;
}
