import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles } from "@agarz/database/schema";
import type { Metadata } from "next";
import { connection } from "next/server";
import HomeProfileClient from "./home-profile-client";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/profile", {
    title: "Oyuncu Profili | AGARZ",
    description: "AGARZ oyuncu profili, galibiyetleri ve rekorları.",
    indexable: true,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

export default async function HomeProfilePage({
  params,
}: {
  params: Promise<{ membershipNumber: string }>;
}) {
  const { membershipNumber } = await params;
  return <HomeProfileClient membershipNumber={membershipNumber} />;
}
