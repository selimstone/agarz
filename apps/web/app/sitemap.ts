import type { MetadataRoute } from "next";
import { connection } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles } from "@agarz/database/schema";

export const dynamic = "force-dynamic";

const publicPaths = [
  "/",
  "/bestplayers",
  "/bestclans",
  "/halloffame",
  "/lastrecords",
  "/howtoplay",
  "/lastupdates",
  "/skins",
  "/tournaments",
  "/terms",
] as const;

function siteUrl(path: string) {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return new URL(path, base).toString();
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  await connection();
  const now = new Date();
  const staticPages: MetadataRoute.Sitemap = publicPaths.map((path) => ({
    url: siteUrl(path),
    lastModified: now,
    changeFrequency: (
      path === "/" || path === "/lastrecords" || path === "/bestplayers"
        ? "daily"
        : "weekly"
    ) as "daily" | "weekly",
    priority: path === "/" ? 1 : path === "/bestplayers" ? 0.8 : 0.65,
  }));

  try {
    const publicProfiles = await db
      .select({
        membershipNumber: playerProfiles.membershipNumber,
        updatedAt: playerProfiles.updatedAt,
      })
      .from(playerProfiles)
      .where(eq(playerProfiles.isPublic, true))
      .orderBy(desc(playerProfiles.updatedAt))
      .limit(40_000);

    const profilePages: MetadataRoute.Sitemap = publicProfiles.map((profile) => ({
      url: siteUrl("/home/" + profile.membershipNumber),
      lastModified: profile.updatedAt,
      changeFrequency: "weekly",
      priority: 0.35,
    }));
    return [...staticPages, ...profilePages];
  } catch (error) {
    console.error("Public profile sitemap entries unavailable", error);
    return staticPages;
  }
}
