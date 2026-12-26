import ClanProfileClient from "./clan-profile-client";

export default async function ClanProfilePage({
  params,
}: {
  params: Promise<{ clanId: string }>;
}) {
  const { clanId } = await params;
  return <ClanProfileClient clanId={clanId} />;
}
