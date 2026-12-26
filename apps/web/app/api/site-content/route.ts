import { NextRequest, NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db, siteDemoContent } from "@agarz/database";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const allowedPages = new Set([
  "hall",
  "players",
  "clans",
  "records",
  "updates",
]);

export async function GET(request: NextRequest) {
  const page = request.nextUrl.searchParams.get("page") ?? "";
  if (!allowedPages.has(page)) {
    return NextResponse.json(
      { error: "Geçersiz içerik sayfası." },
      { status: 400 },
    );
  }
  try {
    const rows = await db
      .select({
        id: siteDemoContent.id,
        sortOrder: siteDemoContent.sortOrder,
        payload: siteDemoContent.payload,
        isTestData: siteDemoContent.isTestData,
      })
      .from(siteDemoContent)
      .where(eq(siteDemoContent.pageKey, page))
      .orderBy(asc(siteDemoContent.sortOrder));
    return NextResponse.json(
      { page, items: rows, isTestData: true, source: "isolated-demo-content" },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Website demo content lookup failed", error);
    return NextResponse.json(
      {
        error:
          "Test içerikleri alınamadı. 0014_site_demo_content.sql migration dosyasının uygulanması gerekiyor.",
      },
      { status: 503 },
    );
  }
}
