import { NextRequest, NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, appSettings } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const defaultPages = {
  "/": {
    title: "AGARZ | FFA Cell Arena",
    description:
      "AGARZ çok oyunculu hücre arenasında büyü, bölün ve hayatta kal.",
    indexable: true,
  },
  "/bestplayers": {
    title: "En İyi Oyuncular | AGARZ",
    description:
      "AGARZ arenasındaki gerçek oyuncu sıralaması ve galibiyet kayıtları.",
    indexable: true,
  },
  "/howtoplay": {
    title: "Nasıl Oynanır | AGARZ",
    description: "AGARZ oyun kontrolleri ve FFA arena kuralları.",
    indexable: true,
  },
  "/skins": {
    title: "Skin Galerisi | AGARZ",
    description: "AGARZ oyuncu hesabındaki skinleri görüntüle ve kuşan.",
    indexable: true,
  },
  "/profile": {
    title: "Oyuncu Profilim | AGARZ",
    description: "AGARZ oyuncu profilini ve oyun kayıtlarını yönet.",
    indexable: false,
  },
  "/halloffame": {
    title: "FFA Sunucu Durumu | AGARZ",
    description:
      "AGARZ FFA sunucularının canlı oda ve oyun durumunu görüntüle.",
    indexable: true,
  },
  "/isimara": {
    title: "Oyuncu Ara | AGARZ",
    description:
      "AGARZ oyuncu adlarını ve herkese açık profil bilgilerini ara.",
    indexable: true,
  },
  "/lastrecords": {
    title: "Son Maç Kayıtları | AGARZ",
    description:
      "AGARZ arenasında tamamlanan maçların gerçek kayıtlarını görüntüle.",
    indexable: true,
  },
  "/lastupdates": {
    title: "Son Güncellemeler | AGARZ",
    description: "AGARZ platformundaki sürüm notları ve ürün güncellemeleri.",
    indexable: true,
  },
  "/tr/halloffame": {
    title: "FFA Sunucu Durumu | AGARZ",
    description:
      "AGARZ FFA sunucularının canlı oda ve oyun durumunu görüntüle.",
    indexable: true,
  },
  "/tr/isimara": {
    title: "Oyuncu Ara | AGARZ",
    description:
      "AGARZ oyuncu adlarını ve herkese açık profil bilgilerini ara.",
    indexable: true,
  },
  "/tr/lastrecords": {
    title: "Son Maç Kayıtları | AGARZ",
    description:
      "AGARZ arenasında tamamlanan maçların gerçek kayıtlarını görüntüle.",
    indexable: true,
  },
  "/tr/lastupdates": {
    title: "Son Güncellemeler | AGARZ",
    description: "AGARZ platformundaki sürüm notları ve ürün güncellemeleri.",
    indexable: true,
  },
  "/tr/bestplayers": {
    title: "En İyi Oyuncular | AGARZ",
    description:
      "AGARZ arenasındaki gerçek oyuncu sıralaması ve galibiyet kayıtları.",
    indexable: true,
  },
  "/tr/howtoplay": {
    title: "Nasıl Oynanır | AGARZ",
    description: "AGARZ oyun kontrolleri ve FFA arena kuralları.",
    indexable: true,
  },
};

const updateSchema = z
  .object({
    path: z.enum([
      "/",
      "/bestplayers",
      "/howtoplay",
      "/skins",
      "/profile",
      "/halloffame",
      "/isimara",
      "/lastrecords",
      "/lastupdates",
      "/tr/halloffame",
      "/tr/isimara",
      "/tr/lastrecords",
      "/tr/lastupdates",
      "/tr/bestplayers",
      "/tr/howtoplay",
    ]),
    title: z.string().trim().min(5).max(70),
    description: z.string().trim().min(20).max(180),
    indexable: z.boolean(),
  })
  .strict();

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "auditor",
  ]);
  if (!access.ok) return access.response;
  try {
    const [row] = await db
      .select({ value: appSettings.value })
      .from(appSettings)
      .where(eq(appSettings.key, "seo"))
      .limit(1);
    const stored = row?.value ?? {};
    const storedPages =
      stored.pages && typeof stored.pages === "object"
        ? (stored.pages as Record<string, unknown>)
        : {};
    const pages = Object.fromEntries(
      Object.entries(defaultPages).map(([path, fallback]) => {
        const override =
          storedPages[path] && typeof storedPages[path] === "object"
            ? (storedPages[path] as Record<string, unknown>)
            : {};
        return [
          path,
          {
            title:
              typeof override.title === "string"
                ? override.title
                : fallback.title,
            description:
              typeof override.description === "string"
                ? override.description
                : fallback.description,
            indexable:
              typeof override.indexable === "boolean"
                ? override.indexable
                : fallback.indexable,
          },
        ];
      }),
    );
    return NextResponse.json(
      {
        pages,
        canEdit: access.roles.some(
          (role) => role === "owner" || role === "administrator",
        ),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("SEO settings lookup failed", error);
    return NextResponse.json(
      { error: "SEO ayarları alınamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = updateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Başlık, açıklama veya sayfa seçimi geçersiz." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, "seo"))
        .limit(1);
      const current = existing?.value ?? {};
      const pages =
        current.pages && typeof current.pages === "object"
          ? { ...(current.pages as Record<string, unknown>) }
          : {};
      const before = pages[parsed.data.path] ?? defaultPages[parsed.data.path];
      pages[parsed.data.path] = {
        title: parsed.data.title,
        description: parsed.data.description,
        indexable: parsed.data.indexable,
      };
      await tx
        .insert(appSettings)
        .values({
          key: "seo",
          value: { pages },
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: { pages },
            updatedByUserId: access.user.id,
            updatedAt: new Date(),
          },
        });
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "settings.seo_updated",
        targetType: "seo",
        targetId: parsed.data.path,
        reason: "SEO metadata updated",
        beforeState: before as Record<string, unknown>,
        afterState: parsed.data,
      });
      return pages[parsed.data.path];
    });
    return NextResponse.json({
      success: true,
      path: parsed.data.path,
      settings: result,
    });
  } catch (error) {
    console.error("SEO settings update failed", error);
    return NextResponse.json(
      { error: "SEO ayarı kaydedilemedi." },
      { status: 503 },
    );
  }
}
