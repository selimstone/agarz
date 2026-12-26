import PrivateSkinsClient from "./private-skins-client";
export default async function PrivateSkinsPage({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  return <PrivateSkinsClient membershipNumber={membershipNumber} />;
}
