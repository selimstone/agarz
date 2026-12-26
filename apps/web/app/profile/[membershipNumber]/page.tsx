import PublicProfileClient from "../..//public-profile-client";
export default async function Page({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  return <PublicProfileClient code={membershipNumber} lookup="membership" />;
}
