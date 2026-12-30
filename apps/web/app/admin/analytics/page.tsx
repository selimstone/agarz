import AdminAnalytics from "../admin-analytics";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminAnalyticsPage() {
  await requireAdminPageAccess(["owner", "administrator"]);
  return <AdminAnalytics />;
}
