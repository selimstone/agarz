import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { siteUpdates } from "@agarz/database/schema";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const updates = await db
      .select({
        id: siteUpdates.id,
        title: siteUpdates.title,
        version: siteUpdates.version,
        content: siteUpdates.content,
        publishedAt: siteUpdates.publishedAt,
      })
      .from(siteUpdates)
      .where(eq(siteUpdates.isPublished, true))
      .orderBy(desc(siteUpdates.publishedAt))
      .limit(100);
    return NextResponse.json(
      { updates },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Published updates lookup failed", error);
    return NextResponse.json(
      { error: "Güncellemeler şu anda alınamıyor." },
      { status: 503 },
    );
  }
}
