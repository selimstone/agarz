import AdminAnnouncementsClient from "./admin-announcements-client";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminAnnouncementsPage() {
  await requireAdminPageAccess(["owner", "administrator"]);
  return <AdminAnnouncementsClient />;
}
