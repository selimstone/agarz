import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import { adminAuditLog, tournaments } from "@agarz/database/schema";
import { requireAdmin } from "@/lib/admin-access";
import { isSameOriginRequest, readJsonBody } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    name: z.string().trim().min(3).max(80),
    description: z.string().trim().max(1_000).default(""),
    capacity: z
      .number()
      .int()
      .min(4)
      .max(64)
      .refine(
        (value) => (value & (value - 1)) === 0,
        "Kapasite 4, 8, 16, 32 veya 64 olmalı.",
      ),
  })
  .strict();

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const access = await requireAdmin(request, ["owner", "administrator"]);
  if (!access.ok) return access.response;
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Turnuva adı, açıklama ve 4/8/16/32/64 kontenjan gerekli." },
      { status: 400 },
    );

  try {
    const created = await db.transaction(async (tx) => {
      const [tournament] = await tx
        .insert(tournaments)
        .values({
          name: parsed.data.name,
          description: parsed.data.description,
          capacity: parsed.data.capacity,
          createdByUserId: access.user.id,
        })
        .returning();
      if (!tournament) throw new Error("Tournament creation returned no row");
      await tx.insert(adminAuditLog).values({
        actorUserId: access.user.id,
        action: "tournament.created",
        targetType: "tournament",
        targetId: tournament.id,
        reason: "Turnuva kayıtları açıldı.",
        afterState: { name: tournament.name, capacity: tournament.capacity },
      });
      return tournament;
    });
    return NextResponse.json(
      { success: true, tournament: created },
      { status: 201 },
    );
  } catch (error) {
    console.error("Tournament creation failed", error);
    return NextResponse.json(
      { error: "Turnuva oluşturulamadı." },
      { status: 503 },
    );
  }
}
