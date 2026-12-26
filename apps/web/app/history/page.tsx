import type { Metadata } from "next";
import { connection } from "next/server";
import RecordsClient from "./history-client";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/history", {
    title: "Son Rekorlar | AGARZ",
    description: "FFA sunucularındaki en yüksek gerçek skor kayıtları.",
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
