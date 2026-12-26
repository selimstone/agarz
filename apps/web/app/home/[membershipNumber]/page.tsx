import type { Metadata } from "next";
import HomeProfileClient from "./home-profile-client";

export const metadata: Metadata = {
  title: "Oyuncu Profili | AGARZ",
  description: "AGARZ oyuncu profili ve galibiyet kayıtları.",
  robots: { index: false, follow: false },
};

export default async function HomeProfilePage({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  return <HomeProfileClient membershipNumber={membershipNumber} />;
}
