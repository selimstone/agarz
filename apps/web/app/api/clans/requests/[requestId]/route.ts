import { NextRequest, NextResponse } from "next/server";
import { and, count, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import { clanJoinRequests, clanMembers, users } from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z
  .object({
    action: z.enum(["accept", "reject", "cancel"]),
  })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ requestId: string }> },
) {
  if (!isSameOriginRequest(request)) {
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  }
  const user = await getRequestUser(request);
  if (!user) {
    return NextResponse.json(
      { error: "Bu işlem için giriş yapmalısın." },
      { status: 401 },
    );
  }
  const { requestId } = await context.params;
  if (!z.string().uuid().safeParse(requestId).success) {
    return NextResponse.json({ error: "Geçersiz talep." }, { status: 400 });
  }
  const parsed = schema.safeParse(await readJsonBody(request));
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Geçerli talep işlemi seç." },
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
      const [joinRequest] = await tx
        .select({
          id: clanJoinRequests.id,
          clanId: clanJoinRequests.clanId,
          userId: clanJoinRequests.userId,
          status: clanJoinRequests.status,
        })
        .from(clanJoinRequests)
        .where(eq(clanJoinRequests.id, requestId))
        .for("update")
        .limit(1);
      if (!joinRequest) return { error: "not-found" as const };
      if (joinRequest.status !== "pending")
        return { error: "finished" as const };

      if (parsed.data.action === "cancel") {
        if (joinRequest.userId !== user.id)
          return { error: "forbidden" as const };
        await tx
          .update(clanJoinRequests)
          .set({
            status: "cancelled",
            decidedAt: new Date(),
            decidedByUserId: user.id,
          })
          .where(eq(clanJoinRequests.id, requestId));
        return { error: null as null, status: "cancelled" as const };
      }

      const [membership] = await tx
        .select({ role: clanMembers.role })
        .from(clanMembers)
        .where(
          and(
            eq(clanMembers.clanId, joinRequest.clanId),
            eq(clanMembers.userId, user.id),
          ),
        )
        .limit(1);
      if (
        !membership ||
        (membership.role !== "leader" && membership.role !== "officer")
      ) {
        return { error: "forbidden" as const };
      }

      if (parsed.data.action === "accept") {
        // Serialize admissions for the applicant so simultaneous approvals cannot
        // place one account in two clans.
        await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, joinRequest.userId))
          .for("update");
        const [alreadyMember] = await tx
          .select({ userId: clanMembers.userId })
          .from(clanMembers)
          .where(eq(clanMembers.userId, joinRequest.userId))
          .limit(1);
        if (alreadyMember) return { error: "already-member" as const };
        const [memberCount] = await tx
          .select({ value: count() })
          .from(clanMembers)
          .where(eq(clanMembers.clanId, joinRequest.clanId));
        if ((memberCount?.value ?? 0) >= 50) return { error: "full" as const };
        await tx.insert(clanMembers).values({
          clanId: joinRequest.clanId,
          userId: joinRequest.userId,
          role: "member",
        });
      }

      await tx
        .update(clanJoinRequests)
        .set({
          status: parsed.data.action === "accept" ? "accepted" : "rejected",
          decidedAt: new Date(),
          decidedByUserId: user.id,
        })
        .where(eq(clanJoinRequests.id, requestId));
      return {
        error: null as null,
        status:
          parsed.data.action === "accept"
            ? ("accepted" as const)
            : ("rejected" as const),
      };
    });

    if (result.error === "not-found")
      return NextResponse.json({ error: "Talep bulunamadı." }, { status: 404 });
    if (result.error === "finished")
      return NextResponse.json(
        { error: "Bu talep daha önce sonuçlandırılmış." },
        { status: 409 },
      );
    if (result.error === "forbidden")
      return NextResponse.json(
        { error: "Bu talep üzerinde işlem yapma yetkin yok." },
        { status: 403 },
      );
    if (result.error === "already-member")
      return NextResponse.json(
        { error: "Oyuncu zaten bir klanın üyesi." },
        { status: 409 },
      );
    if (result.error === "full")
      return NextResponse.json(
        { error: "Klan üye sınırına ulaştı." },
        { status: 409 },
      );
    return NextResponse.json({ success: true, status: result.status });
  } catch (error) {
    console.error("Clan join request decision failed", error);
    return NextResponse.json(
      { error: "Talep işlemi tamamlanamadı." },
      { status: 503 },
    );
  }
}
