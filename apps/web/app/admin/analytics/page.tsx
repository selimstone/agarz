import AdminOperationsCenter from "../admin-operations-center";
import { requireAdminPageAccess } from "@/lib/admin-page-access";

export default async function AdminAnalyticsPage() {
  await requireAdminPageAccess(["owner"]);
  return <AdminOperationsCenter initialTab="analytics" showTabs={false} />;
}
