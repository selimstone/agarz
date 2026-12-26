import AdminClient from "../admin-client";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminServersPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminClient initialSection="servers" />;
}
