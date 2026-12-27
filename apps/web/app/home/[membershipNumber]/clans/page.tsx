import ClansManagementClient from "./clans-management-client";
export default async function HomeClansPage({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  return (
    <ClansManagementClient
      membershipNumber={membershipNumber}
      redirectToPublic
    />
  );
}
