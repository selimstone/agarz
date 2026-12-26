import type { Metadata } from "next";
import { connection } from "next/server";
import LeaderboardClient from "../../leaderboard/leaderboard-client";
import { getPageSeo } from "@/lib/seo";

export async function generateMetadata(): Promise<Metadata> {
  await connection();
  const seo = await getPageSeo("/tr/bestplayers", {
    title: "En İyi Oyuncular | AGARZ",
    description:
      "AGARZ arenasındaki gerçek oyuncu sıralaması ve galibiyet kayıtları.",
    indexable: true,
  });
  return {
    title: seo.title,
    description: seo.description,
    robots: seo.indexable ? undefined : { index: false, follow: false },
  };
}

export default function Page() {
  return <LeaderboardClient />;
}
