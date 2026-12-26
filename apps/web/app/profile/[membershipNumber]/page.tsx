import type { Metadata } from "next";
import { connection } from "next/server";
import PublicProfileClient from "../../public-profile-client";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/profile", {
    title: "Oyuncu Profili | AGARZ",
    description: "AGARZ oyuncu profili ve gerçek oyun istatistikleri.",
    indexable: false,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

export default async function PublicProfilePage({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  return <PublicProfileClient code={membershipNumber} />;
}
