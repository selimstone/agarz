import { NextRequest, NextResponse } from "next/server";
import { desc, eq, sql } from "drizzle-orm";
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

type VersionParts = { major: number; minor: number; patch: number };

function parseVersion(value: unknown): VersionParts | null {
  if (typeof value !== "string") return null;
  const match = value.trim().match(/^v?(\d+)\.(\d+)\.(\d+)$/);
  if (!match) return null;
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
  };
}

function formatVersion(parts: VersionParts) {
  return "v" + parts.major + "." + parts.minor + "." + parts.patch;
}

function nextVersion(value: unknown) {
  const current = parseVersion(value) ?? { major: 0, minor: 0, patch: 0 };
  if (current.minor >= 999_999) {
    return { major: current.major + 1, minor: 0, patch: 0 };
  }
  return { major: current.major, minor: current.minor + 1, patch: 0 };
}

async function getCurrentVersion() {
  const [setting] = await db
    .select({ value: appSettings.value })
    .from(appSettings)
    .where(eq(appSettings.key, RELEASE_SETTING_KEY))
    .limit(1);
  const stored =
    setting?.value && typeof setting.value.version === "string"
      ? setting.value.version
      : null;
  if (parseVersion(stored)) return stored as string;

  const [latest] = await db
    .select({ version: siteUpdates.version })
    .from(siteUpdates)
    .where(eq(siteUpdates.isPublished, true))
    .orderBy(desc(siteUpdates.publishedAt), desc(siteUpdates.createdAt))
    .limit(1);
  return parseVersion(latest?.version) ? latest?.version ?? null : null;
}

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  try {
    const [updates, currentVersion] = await Promise.all([
      db
        .select()
        .from(siteUpdates)
        .orderBy(desc(siteUpdates.publishedAt), desc(siteUpdates.createdAt))
        .limit(200),
      getCurrentVersion(),
    ]);
    return NextResponse.json(
      {
        updates,
        nextVersion: formatVersion(nextVersion(currentVersion)),
        currentVersion,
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
      let current =
        setting?.value && typeof setting.value.version === "string"
          ? setting.value.version
          : null;

      if (!parseVersion(current)) {
        const [latest] = await tx
          .select({ version: siteUpdates.version })
          .from(siteUpdates)
          .where(eq(siteUpdates.isPublished, true))
          .orderBy(desc(siteUpdates.publishedAt), desc(siteUpdates.createdAt))
          .limit(1);
        current = parseVersion(latest?.version) ? latest?.version ?? null : null;
      }

      const next = formatVersion(nextVersion(current));
      const [createdUpdate] = await tx
        .insert(siteUpdates)
        .values({
          title: parsed.data.title,
          version: next,
          content: parsed.data.content,
          publishedAt: parsed.data.publishedAt
            ? new Date(parsed.data.publishedAt)
            : new Date(),
          isPublished: parsed.data.isPublished ?? true,
          createdByUserId: access.user.id,
        })
        .returning();

      await tx
        .insert(appSettings)
        .values({
          key: RELEASE_SETTING_KEY,
          value: { version: next },
          updatedByUserId: access.user.id,
        })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: {
            value: { version: next },
            updatedByUserId: access.user.id,
            updatedAt: new Date(),
          },
        });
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
    const [updated] = await db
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
        updatedAt: new Date(),
      })
      .where(eq(siteUpdates.id, parsed.data.id))
      .returning();
    if (!updated)
      return NextResponse.json(
        { error: "Güncelleme bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ update: updated });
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
