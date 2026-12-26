import type { Metadata } from "next";
import { connection } from "next/server";
import ProfileClient from "./profile-client";
import ClansClient from "../clans/clans-client";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/profile", {
    title: "Oyuncu Profilim | AGARZ",
    description: "AGARZ oyuncu profilini ve oyun kayıtlarını yönet.",
    indexable: false,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

export default function ProfilePage() {
  return (
    <>
      <ProfileClient />
      <ClansClient />
    </>
  );
}
