import AdminControlCenter from "../admin-control-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminSkinsPage() {
  await requireAdminPageAccess(["owner", "administrator", "moderator"]);
  return <AdminControlCenter section="skins" />;
}
