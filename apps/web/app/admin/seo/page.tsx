import AdminSeo from "../admin-seo";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminSeoPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminSeo canEdit />;
}
