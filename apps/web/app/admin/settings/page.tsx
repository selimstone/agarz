import { redirect } from "next/navigation";

export default function RemovedAdminSettingsPage() {
  redirect("/admin/operations");
}
