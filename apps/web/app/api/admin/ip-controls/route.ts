import { NextRequest, NextResponse } from "next/server";
import { isIP } from "node:net";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminLoginIpControls } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;

  try {
    const rows = await db
      .select({
        ipAddress: adminLoginIpControls.ipAddress,
        failedAttempts: adminLoginIpControls.failedAttempts,
        lockedUntil: adminLoginIpControls.lockedUntil,
        bannedAt: adminLoginIpControls.bannedAt,
        lastFailedAt: adminLoginIpControls.lastFailedAt,
        lastAttemptedEmail: adminLoginIpControls.lastAttemptedEmail,
        lastUserAgent: adminLoginIpControls.lastUserAgent,
        updatedAt: adminLoginIpControls.updatedAt,
      })
      .from(adminLoginIpControls)
      .orderBy(
        desc(adminLoginIpControls.bannedAt),
        desc(adminLoginIpControls.lockedUntil),
        desc(adminLoginIpControls.lastFailedAt),
      )
      .limit(300);

    return NextResponse.json(
      {
        entries: rows.map((row) => ({
          ...row,
          state: row.bannedAt
            ? "banned"
            : row.lockedUntil && row.lockedUntil > new Date()
              ? "locked"
              : "attempts",
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin IP restrictions lookup failed", error);
    return NextResponse.json(
      { error: "IP engel kayıtları alınamadı." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });

  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;

  const parsed = z
    .object({ ipAddress: z.string().trim().min(1).max(45).refine((value) => isIP(value) !== 0) })
    .strict()
    .safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli bir IP adresi gerekli." },
      { status: 400 },
    );

  try {
    const [updated] = await db
      .update(adminLoginIpControls)
      .set({
        failedAttempts: 0,
        lockedUntil: null,
        bannedAt: null,
        updatedAt: new Date(),
      })
      .where(eq(adminLoginIpControls.ipAddress, parsed.data.ipAddress))
      .returning({ ipAddress: adminLoginIpControls.ipAddress });

    if (!updated)
      return NextResponse.json(
        { error: "IP engel kaydı bulunamadı." },
        { status: 404 },
      );

    return NextResponse.json(
      { success: true, ipAddress: updated.ipAddress },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin IP restriction removal failed", error);
    return NextResponse.json(
      { error: "IP engeli kaldırılamadı." },
      { status: 503 },
    );
  }
}
