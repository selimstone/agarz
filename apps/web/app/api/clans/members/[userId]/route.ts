import { NextRequest, NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { clanMembers, users } from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const updateSchema = z
  .object({
    role: z.enum(["member", "officer"]),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  }
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const { userId } = await context.params;
  if (!z.string().uuid().safeParse(userId).success) {
    return NextResponse.json({ error: "Geçersiz üye." }, { status: 400 });
  }
  const parsed = updateSchema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçerli üye rolü seç." },
      { status: 400 },
    );
  }
  try {
    const result = await db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");
      const [actor] = await tx
        .select({ clanId: clanMembers.clanId, role: clanMembers.role })
        .from(clanMembers)
        .where(eq(clanMembers.userId, user.id))
        .limit(1);
      if (!actor || actor.role !== "leader")
        return { error: "forbidden" as const };
      const [target] = await tx
        .select({ role: clanMembers.role })
        .from(clanMembers)
        .where(
          and(
            eq(clanMembers.clanId, actor.clanId),
            eq(clanMembers.userId, userId),
          ),
        )
        .limit(1);
      if (!target) return { error: "not-found" as const };
      if (target.role === "leader") return { error: "leader" as const };
      await tx
        .update(clanMembers)
        .set({ role: parsed.data.role })
        .where(
          and(
            eq(clanMembers.clanId, actor.clanId),
            eq(clanMembers.userId, userId),
          ),
        );
      return { error: null as null };
    });
    if (result.error === "forbidden")
      return NextResponse.json(
        {
          error:
            "Yetkili atama veya kaldırma işlemini yalnızca klan lideri yapabilir.",
        },
        { status: 403 },
      );
    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Klan üyesi bulunamadı." },
        { status: 404 },
      );
    if (result.error === "leader")
      return NextResponse.json(
        { error: "Klan liderinin rolü değiştirilemez." },
        { status: 409 },
      );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Clan member role update failed", error);
    return NextResponse.json(
      { error: "Klan üyesi rolü değiştirilemedi." },
      { status: 503 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ userId: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  }
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json({ error: "Giriş yapmalısın." }, { status: 401 });
  const { userId } = await context.params;
  if (!z.string().uuid().safeParse(userId).success) {
    return NextResponse.json({ error: "Geçersiz üye." }, { status: 400 });
  }

  try {
    const result = await db.transaction(async (tx) => {
      await tx
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for("update");
      const [actor] = await tx
        .select({ clanId: clanMembers.clanId, role: clanMembers.role })
        .from(clanMembers)
        .where(eq(clanMembers.userId, user.id))
        .limit(1);
      if (!actor || (actor.role !== "leader" && actor.role !== "officer")) {
        return { error: "forbidden" as const };
      }
      const [target] = await tx
        .select({ role: clanMembers.role })
        .from(clanMembers)
        .where(
          and(
            eq(clanMembers.clanId, actor.clanId),
            eq(clanMembers.userId, userId),
          ),
        )
        .limit(1);
      if (!target) return { error: "not-found" as const };
      if (
        target.role === "leader" ||
        (actor.role === "officer" && target.role === "officer")
      ) {
        return { error: "role" as const };
      }
      await tx
        .delete(clanMembers)
        .where(
          and(
            eq(clanMembers.clanId, actor.clanId),
            eq(clanMembers.userId, userId),
          ),
        );
      return { error: null as null };
    });
    if (result.error === "forbidden")
      return NextResponse.json(
        { error: "Üye yönetme yetkin yok." },
        { status: 403 },
      );
    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Klan üyesi bulunamadı." },
        { status: 404 },
      );
    if (result.error === "role")
      return NextResponse.json(
        { error: "Bu üyenin rolünü kaldıramazsın." },
        { status: 409 },
      );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Clan member removal failed", error);
    return NextResponse.json(
      { error: "Klan üyesi çıkarılamadı." },
      { status: 503 },
    );
  }
}
