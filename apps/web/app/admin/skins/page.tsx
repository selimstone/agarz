import AdminClient from "../admin-client";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminSkinsPage() {
  await requireAdminPageAccess([
    "owner",
    "administrator",
    "moderator",
  ]);
  return <AdminClient initialSection="skins" />;
}
