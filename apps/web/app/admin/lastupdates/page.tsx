import AdminUpdatesClient from "./admin-updates-client";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminLastUpdatesPage() {
  await requireAdminPageAccess(["owner", "administrator", "moderator"]);
  return <AdminUpdatesClient />;
}
