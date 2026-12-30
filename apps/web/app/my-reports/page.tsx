import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getSession } from "@agarz/database";
import MyReportsClient from "./my-reports-client";

export const dynamic = "force-dynamic";

export default async function MyReportsPage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("agarz_session")?.value;
  if (!token) redirect("/?auth=login");
  const user = await getSession(token);
  if (!user) redirect("/?auth=login");
  return <MyReportsClient />;
}
