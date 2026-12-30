import AdminLastWinners from "../admin-last-winners";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminLastWinnersPage() {
  const access = await requireAdminPageAccess(["owner", "moderator", "support"]);
  return <AdminLastWinners canEdit={access.roles.includes("owner")} />;
}
