import { NextRequest, NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@agarz/database";
import { playerProfiles, playerRecords, users } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const access = await requireAdmin(request, ["owner"]);
  if (!access.ok) return access.response;
  const status = request.nextUrl.searchParams.get("status");
  const validStatus = ["pending", "verified", "void"].includes(status ?? "")
    ? (status as "pending" | "verified" | "void")
    : null;
  try {
    const query = db
      .select({
        id: playerRecords.id,
        matchId: playerRecords.matchId,
        userId: playerRecords.userId,
        playerName: playerRecords.playerName,
        roomId: playerRecords.roomId,
        score: playerRecords.score,
        rank: playerRecords.rank,
        recordTitle: playerRecords.recordTitle,
        reviewStatus: playerRecords.reviewStatus,
        reviewNote: playerRecords.reviewNote,
        reviewedAt: playerRecords.reviewedAt,
        createdAt: playerRecords.createdAt,
        publicName: playerProfiles.publicName,
        email: users.email,
      })
      .from(playerRecords)
      .leftJoin(playerProfiles, eq(playerProfiles.userId, playerRecords.userId))
      .leftJoin(users, eq(users.id, playerRecords.userId));
    const rows = await (
      validStatus
        ? query.where(eq(playerRecords.reviewStatus, validStatus))
        : query
    )
      .orderBy(desc(playerRecords.createdAt))
      .limit(150);
    return NextResponse.json(
      { records: rows },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Admin record review lookup failed", error);
    return NextResponse.json(
      { error: "Rekor inceleme listesi alınamadı." },
      { status: 503 },
    );
  }
}
