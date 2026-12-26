import { eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { appSettings } from "@agarz/database/schema";

export type PageSeo = {
  title: string;
  description: string;
  indexable: boolean;
};

export async function getPageSeo(
  path: string,
  fallback: PageSeo,
): Promise<PageSeo> {
  try {
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "seo"))
      .limit(1);
    const pages = row?.value?.pages;
    if (!pages || typeof pages !== "object") return fallback;
    const value = (pages as Record<string, unknown>)[path];
    if (!value || typeof value !== "object") return fallback;
    const entry = value as Record<string, unknown>;
    return {
      title: typeof entry.title === "string" ? entry.title : fallback.title,
      description:
        typeof entry.description === "string"
          ? entry.description
          : fallback.description,
      indexable:
        typeof entry.indexable === "boolean"
          ? entry.indexable
          : fallback.indexable,
    };
  } catch (error) {
    console.error("Dynamic SEO metadata unavailable", error);
    return fallback;
  }
}
