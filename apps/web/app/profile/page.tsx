import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { db, getSession } from "@agarz/database";
import { playerProfiles } from "@agarz/database/schema";

export const dynamic = "force-dynamic";

export default async function ProfilePage() {
  const cookieStore = await cookies();
  const token = cookieStore.get("agarz_session")?.value;
  if (!token) redirect("/?auth=login");

  const user = await getSession(token);
  if (!user) redirect("/?auth=login");

  const [profile] = await db
    .select({ membershipNumber: playerProfiles.membershipNumber })
    .from(playerProfiles)
    .where(eq(playerProfiles.userId, user.id))
    .limit(1);

  if (!profile) redirect("/?auth=login");
  redirect("/home/" + profile.membershipNumber);
}
