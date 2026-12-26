import type { Metadata } from "next";
import { connection } from "next/server";
import HomePage from "./home-client";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/", {
    title: "AGARZ | FFA Cell Arena",
    description:
      "AGARZ çok oyunculu hücre arenasında büyü, bölün ve hayatta kal.",
    indexable: true,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

export default function Page() {
  return <HomePage />;
}
