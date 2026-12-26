import AdminClient from "./admin-client";
import "./admin.css";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminPage() {
  await requireAdminPageAccess();
  return <AdminClient />;
}
