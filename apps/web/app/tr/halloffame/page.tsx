import type { Metadata } from "next";
import { connection } from "next/server";
import SitePage from "../../site-pages";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/tr/halloffame", {
    title: "Onur Tablosu | AGARZ",
    description:
      "AGARZ FFA sunucularının son kazananlarını, oda rekorlarını ve canlı oyun sürelerini görüntüle.",
    indexable: true,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

export default function Page() {
  return <SitePage kind="hall" />;
}
