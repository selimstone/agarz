import type { Metadata } from "next";
import { connection } from "next/server";
import SkinsClient from "./skins-client";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/skins", {
    title: "Skin Galerisi | AGARZ",
    description: "AGARZ oyuncu hesabındaki skinleri görüntüle ve kuşan.",
    indexable: true,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

export default function SkinsPage() {
  return <SkinsClient />;
}
