import type { Metadata } from "next";
import { connection } from "next/server";
import RecordsClient from "../../records/records-client";
import { getPageSeo } from "@/lib/seo";
export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/tr/lastrecords", {
    title: "Son Rekorlar | AGARZ",
    description: "Her FFA sunucusunun en yüksek skor kaydı.",
    indexable: true,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}
export default function RecordsPage() {
  return <RecordsClient />;
}
