import { NextRequest, NextResponse } from "next/server";
import { count, desc, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { appSettings, siteUpdates } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RELEASE_SETTING_KEY = "site_updates.release_version";

const updateSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    content: z.string().trim().min(3).max(8000),
    publishedAt: z.string().datetime().optional(),
    isPublished: z.boolean().optional(),
  })
  .strict();

const UPDATES_PER_VERSION = 9;

function versionForPublishedCount(publishedCount: number) {
  const releaseNumber = Math.max(
    1,
    Math.ceil(Math.max(0, publishedCount) / UPDATES_PER_VERSION),
  );
  const major = Math.floor((releaseNumber - 1) / 1_000_000);
  const minor = ((releaseNumber - 1) % 1_000_000) + 1;
  return "v" + major + "." + minor + ".0";
}

async function getPublishedCount() {
  const [result] = await db
    .select({ total: count() })
    .from(siteUpdates)
    .where(eq(siteUpdates.isPublished, true));
  return Number(result?.total ?? 0);
}

async function getReleaseState() {
  const [setting] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, RELEASE_SETTING_KEY))
    .limit(1);

  const storedCount =
    setting?.value && typeof setting.value.publishedCount === "number"
      ? Math.max(0, Math.floor(setting.value.publishedCount))
      : null;
  const publishedCount = storedCount ?? (await getPublishedCount());
  return {
    publishedCount,
    currentVersion: versionForPublishedCount(publishedCount),
    nextVersion: versionForPublishedCount(publishedCount + 1),
  };
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  try {
    const [updates, releaseState] = await Promise.all([
      db
        .select()
        .from(siteUpdates)
        .orderBy(desc(siteUpdates.publishedAt), desc(siteUpdates.createdAt))
        .limit(200),
      getReleaseState(),
    ]);
    return NextResponse.json(
      {
        updates,
        nextVersion: releaseState.nextVersion,
        currentVersion: releaseState.currentVersion,
        publishedCount: releaseState.publishedCount,
        permissions: {
          canDelete: access.roles.some((role) =>
            ["owner", "administrator"].includes(role),
          ),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin updates lookup failed", error);
    return NextResponse.json(
      { error: "Güncellemeler alınamadı." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = updateSchema.safeParse(await readJsonBody(request, 12_000));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Başlık ve güncelleme içeriği gerekli." },
      { status: 400 },
    );
  try {
    const created = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('agarz.site_updates.release_version'))`,
      );

      const [setting] = await tx
        .select({ value: appSettings.value })
        .from(appSettings)
        .where(eq(appSettings.key, RELEASE_SETTING_KEY))
        .limit(1);

      const storedCount =
        setting?.value && typeof setting.value.publishedCount === "number"
          ? Math.max(0, Math.floor(setting.value.publishedCount))
          : null;
      let publishedCount = storedCount;
      if (publishedCount === null) {
        const [result] = await tx
          .select({ total: count() })
          .from(siteUpdates)
          .where(eq(siteUpdates.isPublished, true));
        publishedCount = Number(result?.total ?? 0);
      }

      const willPublish = parsed.data.isPublished ?? true;
      const nextCount = willPublish ? publishedCount + 1 : publishedCount;
      const version = willPublish ? versionForPublishedCount(nextCount) : null;
      const [createdUpdate] = await tx
        .insert(siteUpdates)
        .values({
          title: parsed.data.title,
          version,
          content: parsed.data.content,
          publishedAt: parsed.data.publishedAt
            ? new Date(parsed.data.publishedAt)
            : new Date(),
          isPublished: willPublish,
          createdByUserId: access.user.id,
        })
        .returning();

      if (willPublish) {
        await tx
          .insert(appSettings)
          .values({
            key: RELEASE_SETTING_KEY,
            value: { version, publishedCount: nextCount },
            updatedByUserId: access.user.id,
          })
          .onConflictDoUpdate({
            target: appSettings.key,
            set: {
              value: { version, publishedCount: nextCount },
              updatedByUserId: access.user.id,
              updatedAt: new Date(),
            },
          });
      }
      return createdUpdate;
    });
    return NextResponse.json(
      { update: created, version: created.version },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin update creation failed", error);
    return NextResponse.json(
      { error: "Güncelleme eklenemedi." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const body = await readJsonBody(request, 12_000);
  const parsed = z
    .object({ id: z.string().uuid(), ...updateSchema.shape })
    .strict()
    .safeParse(body);
  if (!parsed.success)
    return NextResponse.json(
      { error: "Güncelleme bilgileri geçersiz." },
      { status: 400 },
    );
  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext('agarz.site_updates.release_version'))`,
      );
      const [existing] = await tx
        .select({
          id: siteUpdates.id,
          isPublished: siteUpdates.isPublished,
          version: siteUpdates.version,
        })
        .from(siteUpdates)
        .where(eq(siteUpdates.id, parsed.data.id))
        .for("update")
        .limit(1);
      if (!existing) return null;

      const willPublish = parsed.data.isPublished ?? existing.isPublished;
      let version = existing.version;
      if (willPublish && !existing.isPublished && !existing.version) {
        const [setting] = await tx
          .select({ value: appSettings.value })
          .from(appSettings)
          .where(eq(appSettings.key, RELEASE_SETTING_KEY))
          .limit(1);
        const storedCount =
          setting?.value && typeof setting.value.publishedCount === "number"
            ? Math.max(0, Math.floor(setting.value.publishedCount))
            : null;
        let publishedCount = storedCount;
        if (publishedCount === null) {
          const [countResult] = await tx
            .select({ total: count() })
            .from(siteUpdates)
            .where(eq(siteUpdates.isPublished, true));
          publishedCount = Number(countResult?.total ?? 0);
        }
        publishedCount += 1;
        version = versionForPublishedCount(publishedCount);
        await tx
          .insert(appSettings)
          .values({
            key: RELEASE_SETTING_KEY,
            value: { version, publishedCount },
            updatedByUserId: access.user.id,
          })
          .onConflictDoUpdate({
            target: appSettings.key,
            set: {
              value: { version, publishedCount },
              updatedByUserId: access.user.id,
              updatedAt: new Date(),
            },
          });
      }

      const [updated] = await tx
        .update(siteUpdates)
        .set({
          title: parsed.data.title,
          content: parsed.data.content,
          ...(parsed.data.publishedAt
            ? { publishedAt: new Date(parsed.data.publishedAt) }
            : {}),
          ...(parsed.data.isPublished !== undefined
            ? { isPublished: parsed.data.isPublished }
            : {}),
          ...(version !== existing.version ? { version } : {}),
          updatedAt: new Date(),
        })
        .where(eq(siteUpdates.id, parsed.data.id))
        .returning();
      return updated ?? null;
    });
    if (!result)
      return NextResponse.json(
        { error: "Güncelleme bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ update: result });
  } catch (error) {
    console.error("Admin update edit failed", error);
    return NextResponse.json(
      { error: "Güncelleme kaydedilemedi." },
      { status: 503 },
    );
  }
}

export async function DELETE(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = z
    .object({ id: z.string().uuid() })
    .strict()
    .safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Güncelleme kimliği geçersiz." },
      { status: 400 },
    );
  try {
    const [deleted] = await db
      .delete(siteUpdates)
      .where(eq(siteUpdates.id, parsed.data.id))
      .returning({ id: siteUpdates.id });
    if (!deleted)
      return NextResponse.json(
        { error: "Güncelleme bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Admin update deletion failed", error);
    return NextResponse.json(
      { error: "Güncelleme silinemedi." },
      { status: 503 },
    );
  }
}
