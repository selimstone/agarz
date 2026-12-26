import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const base = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000";
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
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
          "/profile/",
        ],
        disallow: [
          "/admin",
          "/api/",
          "/account",
          "/register",
          "/resetpass",
          "/friends",
          "/messages",
          "/notifications",
          "/home/",
          "/health",
          "/wallet/",
        ],
      },
    ],
    sitemap: new URL("/sitemap.xml", base).toString(),
    host: new URL(base).host,
  };
}
