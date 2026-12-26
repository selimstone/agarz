import { redirect } from "next/navigation";

export default async function LegacyProfilePage({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  redirect("/home/" + encodeURIComponent(membershipNumber));
}
