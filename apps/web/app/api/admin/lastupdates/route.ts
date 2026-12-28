import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { siteUpdates } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z
  .object({
    title: z.string().trim().min(3).max(160),
    version: z.string().trim().max(32).nullable().optional(),
    content: z.string().trim().min(3).max(8000),
    publishedAt: z.string().datetime().optional(),
    isPublished: z.boolean().optional(),
  })
  .strict();

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  try {
    const updates = await db
      .select()
      .from(siteUpdates)
      .orderBy(desc(siteUpdates.publishedAt))
      .limit(200);
    return NextResponse.json(
      {
        updates,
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
    const [created] = await db
      .insert(siteUpdates)
      .values({
        title: parsed.data.title,
        version: parsed.data.version?.trim() || null,
        content: parsed.data.content,
        publishedAt: parsed.data.publishedAt
          ? new Date(parsed.data.publishedAt)
          : new Date(),
        isPublished: parsed.data.isPublished ?? true,
        createdByUserId: access.user.id,
      })
      .returning();
    return NextResponse.json({ update: created }, { status: 201 });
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
        ...(parsed.data.version !== undefined
          ? { version: parsed.data.version?.trim() || null }
          : {}),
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
