import type { Metadata } from "next";
import PrivateClansClient from "./private-clans-client";

export const metadata: Metadata = {
  title: "Klan Yönetimi | AGARZ",
  robots: { index: false, follow: false },
};

export default async function HomeClansPage({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  return <PrivateClansClient membershipNumber={membershipNumber} />;
}
