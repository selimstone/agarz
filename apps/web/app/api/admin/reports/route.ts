import { NextRequest, NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, reports } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, [
    "owner",
    "administrator",
    "moderator",
    "support",
    "auditor",
  ]);
  if (!access.ok) return access.response;

  try {
    const status = request.nextUrl.searchParams.get("status");
    const validStatus = ["open", "reviewing", "resolved", "dismissed"].includes(
      status ?? "",
    )
      ? (status as "open" | "reviewing" | "resolved" | "dismissed")
      : null;
    const rows = await db
      .select({
        id: reports.id,
        reporterUserId: reports.reporterUserId,
        targetUserId: reports.targetUserId,
        category: reports.category,
        details: reports.details,
        status: reports.status,
        resolvedByUserId: reports.resolvedByUserId,
        resolvedAt: reports.resolvedAt,
        createdAt: reports.createdAt,
      })
      .from(reports)
      .where(validStatus ? eq(reports.status, validStatus) : undefined)
      .orderBy(desc(reports.createdAt))
      .limit(100);

    const userIds = [
      ...new Set(
        rows.flatMap((row) =>
          [row.reporterUserId, row.targetUserId].filter((id): id is string =>
            Boolean(id),
          ),
        ),
      ),
    ];
    const profiles = userIds.length
      ? await db
          .select({
            userId: playerProfiles.userId,
            publicName: playerProfiles.publicName,
          })
          .from(playerProfiles)
          .where(inArray(playerProfiles.userId, userIds))
      : [];
    const names = new Map(
      profiles.map((profile) => [profile.userId, profile.publicName]),
    );

    return NextResponse.json(
      {
        reports: rows.map((row) => ({
          ...row,
          reporterName: names.get(row.reporterUserId) ?? "Silinmiş hesap",
          targetName: row.targetUserId
            ? (names.get(row.targetUserId) ?? "Silinmiş hesap")
            : null,
        })),
        permissions: {
          canModerate: access.roles.some((role) =>
            ["owner", "administrator", "moderator"].includes(role),
          ),
        },
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin reports lookup failed", error);
    return NextResponse.json(
      { error: "Rapor kuyruğu alınamadı." },
      { status: 500 },
    );
  }
}
