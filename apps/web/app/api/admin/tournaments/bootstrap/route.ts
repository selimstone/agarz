import { NextRequest, NextResponse } from "next/server";
import { eq, sql } from "drizzle-orm";
import { db } from "@agarz/database";
import { adminAuditLog, tournaments } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const DEFAULT_TOURNAMENTS = [
  { name: "Turnuva 1", description: "AGARZ resmi turnuvası 1.", capacity: 16 },
  { name: "Turnuva 2", description: "AGARZ resmi turnuvası 2.", capacity: 16 },
] as const;

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;

  try {
    const result = await db.transaction(async (tx) => {
      await tx.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext('agarz:default-tournaments:v1'))`,
      );
      const created: Array<{ id: string; name: string }> = [];
      const existing: Array<{ id: string; name: string }> = [];
      for (const definition of DEFAULT_TOURNAMENTS) {
        const [found] = await tx
          .select({ id: tournaments.id, name: tournaments.name })
          .from(tournaments)
          .where(eq(tournaments.name, definition.name))
          .limit(1);
        if (found) {
          existing.push(found);
          continue;
        }
        const [row] = await tx
          .insert(tournaments)
          .values({
            name: definition.name,
            description: definition.description,
            capacity: definition.capacity,
            createdByUserId: access.user.id,
          })
          .returning({ id: tournaments.id, name: tournaments.name });
        if (!row)
          throw new Error("Default tournament creation returned no row");
        created.push(row);
        await tx.insert(adminAuditLog).values({
          actorUserId: access.user.id,
          action: "tournament.default_created",
          targetType: "tournament",
          targetId: row.id,
          reason: "Yönetim merkezi varsayılan turnuva kaydını oluşturdu.",
          afterState: { name: row.name, capacity: definition.capacity },
        });
      }
      return { created, existing };
    });
    return NextResponse.json({ success: true, ...result });
  } catch (error) {
    console.error("Default tournament bootstrap failed", error);
    return NextResponse.json(
      { error: "Turnuva 1 ve Turnuva 2 oluşturulamadı." },
      { status: 503 },
    );
  }
}
