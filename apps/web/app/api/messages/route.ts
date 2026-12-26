import { and, desc, eq, isNull, or, sql } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { consumeApiRateLimit, db } from "@agarz/database";
import {
  directMessages,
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

const sendSchema = z.object({
  recipientMembershipNumber: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  body: z.string().trim().min(1).max(1_000),
}).strict();

async function findAcceptedFriend(currentUserId: string, otherUserId: string) {
  const [friendship] = await db
    .select({ id: friendRequests.id })
    .from(friendRequests)
    .where(and(
      eq(friendRequests.status, "accepted"),
      or(
        and(
          eq(friendRequests.requesterUserId, currentUserId),
          eq(friendRequests.recipientUserId, otherUserId),
        ),
        and(
          eq(friendRequests.requesterUserId, otherUserId),
          eq(friendRequests.recipientUserId, currentUserId),
        ),
      ),
    ))
    .limit(1);
  return friendship ?? null;
}

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Özel mesajları görmek için giriş yapmalısın." },
      { status: 401 },
    );

  const rawMembership = request.nextUrl.searchParams.get("with");
  const membershipNumber = Number(rawMembership);
  if (!rawMembership || !Number.isSafeInteger(membershipNumber) || membershipNumber < 1)
    return NextResponse.json(
      { error: "Konuşmak istediğin arkadaşının üyelik numarası geçersiz." },
      { status: 400 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "messages-read:" + user.id,
      120,
      60_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Konuşmayı çok sık yeniliyorsun." },
        { status: 429 },
      );

    const [peer] = await db
      .select({
        userId: playerProfiles.userId,
        membershipNumber: playerProfiles.membershipNumber,
        publicName: playerProfiles.publicName,
      })
      .from(playerProfiles)
      .where(eq(playerProfiles.membershipNumber, membershipNumber))
      .limit(1);
    if (!peer)
      return NextResponse.json({ error: "Oyuncu profili bulunamadı." }, { status: 404 });

    const friendship = await findAcceptedFriend(user.id, peer.userId);
    if (!friendship)
      return NextResponse.json(
        { error: "Özel mesajlaşma yalnızca kabul edilmiş arkadaşlar arasında kullanılabilir." },
        { status: 403 },
      );

    const rows = await db
      .select({
        id: directMessages.id,
        senderUserId: directMessages.senderUserId,
        body: directMessages.body,
        readAt: directMessages.readAt,
        createdAt: directMessages.createdAt,
      })
      .from(directMessages)
      .where(or(
        and(
          eq(directMessages.senderUserId, user.id),
          eq(directMessages.recipientUserId, peer.userId),
        ),
        and(
          eq(directMessages.senderUserId, peer.userId),
          eq(directMessages.recipientUserId, user.id),
        ),
      ))
      .orderBy(desc(directMessages.createdAt))
      .limit(100);

    return NextResponse.json(
      {
        peer,
        messages: rows.reverse().map((message) => ({
          ...message,
          isOwn: message.senderUserId === user.id,
        })),
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Private conversation lookup failed", error);
    return NextResponse.json(
      { error: "Özel konuşma alınamadı." },
      { status: 503 },
    );
  }
}

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Konuşmayı güncellemek için giriş yapmalısın." },
      { status: 401 },
    );

  const rawMembership = request.nextUrl.searchParams.get("with");
  const membershipNumber = Number(rawMembership);
  if (
    !rawMembership ||
    !Number.isSafeInteger(membershipNumber) ||
    membershipNumber < 1
  )
    return NextResponse.json(
      { error: "Konuşma üyelik numarası geçersiz." },
      { status: 400 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "messages-read-state:" + user.id,
      60,
      60_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Konuşma okundu durumunu çok sık güncelliyorsun." },
        { status: 429 },
      );

    const [peer] = await db
      .select({
        userId: playerProfiles.userId,
        membershipNumber: playerProfiles.membershipNumber,
      })
      .from(playerProfiles)
      .where(eq(playerProfiles.membershipNumber, membershipNumber))
      .limit(1);
    if (!peer)
      return NextResponse.json({ error: "Oyuncu profili bulunamadı." }, { status: 404 });

    const friendship = await findAcceptedFriend(user.id, peer.userId);
    if (!friendship)
      return NextResponse.json(
        { error: "Konuşma yalnızca kabul edilmiş arkadaşlar arasında kullanılabilir." },
        { status: 403 },
      );

    const readAt = new Date();
    const [updatedMessages, updatedNotifications] = await Promise.all([
      db
        .update(directMessages)
        .set({ readAt })
        .where(and(
          eq(directMessages.senderUserId, peer.userId),
          eq(directMessages.recipientUserId, user.id),
          isNull(directMessages.readAt),
        ))
        .returning({ id: directMessages.id }),
      db
        .update(userNotifications)
        .set({ readAt })
        .where(and(
          eq(userNotifications.userId, user.id),
          eq(userNotifications.kind, "event"),
          isNull(userNotifications.readAt),
          sql`${userNotifications.data}->>'senderMembershipNumber' = ${String(peer.membershipNumber)}`,
        ))
        .returning({ id: userNotifications.id }),
    ]);

    return NextResponse.json(
      {
        success: true,
        readMessages: updatedMessages.length,
        readNotifications: updatedNotifications.length,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Private conversation read update failed", error);
    return NextResponse.json(
      { error: "Konuşma okunmuş olarak işaretlenemedi." },
      { status: 503 },
    );
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json(
      { error: "İstek kaynağına izin verilmiyor." },
      { status: 403 },
    );
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Mesaj göndermek için giriş yapmalısın." },
      { status: 401 },
    );

  const parsed = sendSchema.safeParse(await readJsonBody(request, 8_192));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Mesaj 1–1000 karakter olmalı ve geçerli bir üyelik numarası içermeli." },
      { status: 400 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "direct-message:" + user.id,
      30,
      60_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Çok hızlı mesaj gönderiyorsun. Biraz bekleyip tekrar dene." },
        { status: 429 },
      );

    const result = await db.transaction(async (tx) => {
      const [peer] = await tx
        .select({
          userId: playerProfiles.userId,
          membershipNumber: playerProfiles.membershipNumber,
          publicName: playerProfiles.publicName,
        })
        .from(playerProfiles)
        .where(eq(playerProfiles.membershipNumber, parsed.data.recipientMembershipNumber))
        .limit(1);
      if (!peer) return { error: "not-found" as const };
      if (peer.userId === user.id) return { error: "self" as const };

      const [friendship] = await tx
        .select({ id: friendRequests.id })
        .from(friendRequests)
        .where(and(
          eq(friendRequests.status, "accepted"),
          or(
            and(
              eq(friendRequests.requesterUserId, user.id),
              eq(friendRequests.recipientUserId, peer.userId),
            ),
            and(
              eq(friendRequests.requesterUserId, peer.userId),
              eq(friendRequests.recipientUserId, user.id),
            ),
          ),
        ))
        .limit(1);
      if (!friendship) return { error: "not-friends" as const };

      const [sender] = await tx
        .select({
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
        })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .limit(1);

      const [created] = await tx
        .insert(directMessages)
        .values({
          senderUserId: user.id,
          recipientUserId: peer.userId,
          body: parsed.data.body,
        })
        .returning({
          id: directMessages.id,
          senderUserId: directMessages.senderUserId,
          body: directMessages.body,
          readAt: directMessages.readAt,
          createdAt: directMessages.createdAt,
        });

      await tx.insert(userNotifications).values({
        userId: peer.userId,
        kind: "event",
        title: "Yeni özel mesaj",
        body: (sender?.publicName ?? "Bir arkadaşın") + ": " + parsed.data.body.slice(0, 90),
        href: "/messages?with=" + String(sender?.membershipNumber ?? ""),
        data: { senderMembershipNumber: sender?.membershipNumber ?? null },
      });

      return {
        error: null as null,
        peer,
        message: { ...created, isOwn: true },
      };
    });

    if (result.error === "not-found")
      return NextResponse.json({ error: "Oyuncu bulunamadı." }, { status: 404 });
    if (result.error === "self")
      return NextResponse.json({ error: "Kendine özel mesaj gönderemezsin." }, { status: 400 });
    if (result.error === "not-friends")
      return NextResponse.json({ error: "Özel mesaj göndermek için önce arkadaş olmalısınız." }, { status: 403 });

    return NextResponse.json(
      { success: true, peer: result.peer, message: result.message },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Private message send failed", error);
    return NextResponse.json(
      { error: "Özel mesaj gönderilemedi." },
      { status: 503 },
    );
  }
}
