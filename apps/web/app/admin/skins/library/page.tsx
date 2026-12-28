import { requireAdminPageAccess } from "@/lib/admin-page-access";
import SkinLibraryClient from "./skin-library-client";

export default async function AdminSkinLibraryPage() {
  await requireAdminPageAccess(["owner", "administrator"]);
  return <SkinLibraryClient />;
}
