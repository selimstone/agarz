import ClanProfileClient from "@/app/clan/[clanId]/clan-profile-client";

export default async function TurkishClanProfilePage({
  params,
}: {
  params: Promise<{ clanNumber: string }>;
}) {
  const { clanNumber } = await params;
  return <ClanProfileClient clanId={clanNumber} />;
}
