import { and, eq, or } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  friendRequests,
  playerProfiles,
  userNotifications,
} from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const decisionSchema = z
  .object({ decision: z.enum(["accepted", "rejected"]) })
  .strict();

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ requestId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Arkadaşlık isteğini yanıtlamak için giriş yapmalısın." },
      { status: 401 },
    );

  const { requestId } = await context.params;
  if (!z.string().uuid().safeParse(requestId).success)
    return NextResponse.json(
      { error: "Geçersiz istek kimliği." },
      { status: 400 },
    );
  const parsed = decisionSchema.safeParse(await readJsonBody(request, 4_096));
  if (!parsed.success)
    return NextResponse.json(
      { error: "İstek kararı geçersiz." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [friendRequest] = await tx
        .select({
          id: friendRequests.id,
          requesterUserId: friendRequests.requesterUserId,
          recipientUserId: friendRequests.recipientUserId,
          status: friendRequests.status,
        })
        .from(friendRequests)
        .where(
          and(
            eq(friendRequests.id, requestId),
            eq(friendRequests.recipientUserId, user.id),
            eq(friendRequests.status, "pending"),
          ),
        )
        .for("update")
        .limit(1);
      if (!friendRequest) return { error: "not-found" as const };

      await tx
        .update(friendRequests)
        .set({
          status: parsed.data.decision,
          respondedAt: new Date(),
        })
        .where(
          and(
            eq(friendRequests.id, requestId),
            eq(friendRequests.status, "pending"),
          ),
        );

      const [recipient] = await tx
        .select({ publicName: playerProfiles.publicName })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .limit(1);
      const [requester] = await tx
        .select({ publicName: playerProfiles.publicName })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, friendRequest.requesterUserId))
        .limit(1);

      if (parsed.data.decision === "accepted") {
        await tx.insert(userNotifications).values({
          userId: friendRequest.requesterUserId,
          kind: "friend_accepted",
          title: "Arkadaşlık isteğin kabul edildi",
          body:
            (recipient?.publicName ?? "Bir oyuncu") +
            " arkadaşlık isteğini kabul etti.",
          href: "/friends",
          data: { requestId },
        });
      }

      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: friendRequest.requesterUserId,
        action:
          parsed.data.decision === "accepted"
            ? "friend.request.accept"
            : "friend.request.reject",
        targetType: "friend_request",
        targetId: requestId,
        source: "friends",
        beforeState: { status: "pending" },
        afterState: { status: parsed.data.decision },
      });

      return {
        error: null as null,
        requesterName: requester?.publicName ?? "Oyuncu",
        recipientName: recipient?.publicName ?? "Oyuncu",
      };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Bekleyen arkadaşlık isteği bulunamadı veya sana ait değil." },
        { status: 404 },
      );

    return NextResponse.json({
      success: true,
      status: parsed.data.decision,
      message:
        parsed.data.decision === "accepted"
          ? result.requesterName + " artık arkadaş listende."
          : "Arkadaşlık isteği reddedildi.",
    });
  } catch (error) {
    console.error("Friend request decision failed", error);
    return NextResponse.json(
      { error: "Arkadaşlık isteği yanıtlanamadı." },
      { status: 503 },
    );
  }
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ requestId: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Arkadaşlığını kaldırmak için giriş yapmalısın." },
      { status: 401 },
    );

  const { requestId } = await context.params;
  if (!z.string().uuid().safeParse(requestId).success)
    return NextResponse.json(
      { error: "Geçersiz arkadaşlık kimliği." },
      { status: 400 },
    );

  try {
    const result = await db.transaction(async (tx) => {
      const [friendship] = await tx
        .select({
          id: friendRequests.id,
          requesterUserId: friendRequests.requesterUserId,
          recipientUserId: friendRequests.recipientUserId,
        })
        .from(friendRequests)
        .where(
          and(
            eq(friendRequests.id, requestId),
            eq(friendRequests.status, "accepted"),
            or(
              eq(friendRequests.requesterUserId, user.id),
              eq(friendRequests.recipientUserId, user.id),
            ),
          ),
        )
        .for("update")
        .limit(1);
      if (!friendship) return { error: "not-found" as const };

      const otherUserId =
        friendship.requesterUserId === user.id
          ? friendship.recipientUserId
          : friendship.requesterUserId;
      const [remover] = await tx
        .select({ publicName: playerProfiles.publicName })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .limit(1);

      await tx
        .delete(friendRequests)
        .where(eq(friendRequests.id, friendship.id));
      await tx.insert(userNotifications).values({
        userId: otherUserId,
        kind: "friend_removed",
        title: "Arkadaşlık kaldırıldı",
        body:
          (remover?.publicName ?? "Bir oyuncu") +
          " seni arkadaş listesinden çıkardı.",
        href: "/friends",
        data: { requestId },
      });
      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: otherUserId,
        action: "friend.remove",
        targetType: "friend_request",
        targetId: requestId,
        source: "friends",
        afterState: { friendshipRemoved: true },
      });
      return { error: null as null };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Arkadaşlık bulunamadı." },
        { status: 404 },
      );
    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("Friend removal failed", error);
    return NextResponse.json(
      { error: "Arkadaşlık kaldırılamadı." },
      { status: 503 },
    );
  }
}
