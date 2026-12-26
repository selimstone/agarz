import type { Metadata } from "next";
import { connection } from "next/server";
import SitePage from "../../site-pages";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/tr/lastrecords", {
    title: "Son Maç Kayıtları | AGARZ",
    description:
      "AGARZ arenasında tamamlanan maçların gerçek kayıtlarını görüntüle.",
    indexable: true,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

export default function Page() {
  return <SitePage kind="records" />;
}
