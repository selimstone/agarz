import AdminLastWinners from "../admin-last-winners";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminLastWinnersPage() {
  await requireAdminPageAccess(["owner", "moderator", "support"]);
  return <AdminLastWinners />;
}
