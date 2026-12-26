import type { Metadata } from "next";
import PrivateSkinsClient from "./private-skins-client";

export const metadata: Metadata = {
  title: "Özel Skinlerim | AGARZ",
  robots: { index: false, follow: false },
};

export default async function HomeSkinsPage({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  return <PrivateSkinsClient membershipNumber={membershipNumber} />;
}
