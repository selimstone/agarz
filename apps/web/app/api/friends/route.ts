import { and, desc, eq, inArray, or } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { consumeApiRateLimit, db } from "@agarz/database";
import {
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

const requestSchema = z
  .object({
    membershipNumber: z.number().int().min(1).max(Number.MAX_SAFE_INTEGER),
  })
  .strict();

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Arkadaş listesini görmek için giriş yapmalısın." },
      { status: 401 },
    );

  try {
    const [incoming, outgoing, accepted] = await Promise.all([
      db
        .select({
          id: friendRequests.id,
          createdAt: friendRequests.createdAt,
          userId: playerProfiles.userId,
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
          profileCode: playerProfiles.profileCode,
        })
        .from(friendRequests)
        .innerJoin(
          playerProfiles,
          eq(playerProfiles.userId, friendRequests.requesterUserId),
        )
        .where(
          and(
            eq(friendRequests.recipientUserId, user.id),
            eq(friendRequests.status, "pending"),
          ),
        )
        .orderBy(desc(friendRequests.createdAt))
        .limit(50),
      db
        .select({
          id: friendRequests.id,
          createdAt: friendRequests.createdAt,
          userId: playerProfiles.userId,
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
          profileCode: playerProfiles.profileCode,
        })
        .from(friendRequests)
        .innerJoin(
          playerProfiles,
          eq(playerProfiles.userId, friendRequests.recipientUserId),
        )
        .where(
          and(
            eq(friendRequests.requesterUserId, user.id),
            eq(friendRequests.status, "pending"),
          ),
        )
        .orderBy(desc(friendRequests.createdAt))
        .limit(50),
      db
        .select({
          id: friendRequests.id,
          requesterUserId: friendRequests.requesterUserId,
          recipientUserId: friendRequests.recipientUserId,
          createdAt: friendRequests.createdAt,
        })
        .from(friendRequests)
        .where(
          and(
            eq(friendRequests.status, "accepted"),
            or(
              eq(friendRequests.requesterUserId, user.id),
              eq(friendRequests.recipientUserId, user.id),
            ),
          ),
        )
        .orderBy(desc(friendRequests.respondedAt))
        .limit(200),
    ]);

    const friendIds = [
      ...new Set(
        accepted.map((item) =>
          item.requesterUserId === user.id
            ? item.recipientUserId
            : item.requesterUserId,
        ),
      ),
    ];
    const profiles = friendIds.length
      ? await db
          .select({
            userId: playerProfiles.userId,
            publicName: playerProfiles.publicName,
            membershipNumber: playerProfiles.membershipNumber,
            profileCode: playerProfiles.profileCode,
          })
          .from(playerProfiles)
          .where(inArray(playerProfiles.userId, friendIds))
      : [];
    const byUserId = new Map(
      profiles.map((profile) => [profile.userId, profile]),
    );
    const friends = accepted.flatMap((item) => {
      const otherId =
        item.requesterUserId === user.id
          ? item.recipientUserId
          : item.requesterUserId;
      const profile = byUserId.get(otherId);
      return profile
        ? [{ id: item.id, ...profile, since: item.createdAt }]
        : [];
    });

    return NextResponse.json(
      { friends, incomingRequests: incoming, outgoingRequests: outgoing },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Friends list lookup failed", error);
    return NextResponse.json(
      { error: "Arkadaş listesi alınamadı." },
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
      { error: "Arkadaşlık isteği göndermek için giriş yapmalısın." },
      { status: 401 },
    );

  const parsed = requestSchema.safeParse(await readJsonBody(request, 4_096));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Geçerli bir üyelik numarası gir." },
      { status: 400 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "friend-request:" + user.id,
      15,
      3_600_000,
    );
    if (!allowed)
      return NextResponse.json(
        {
          error:
            "Çok fazla arkadaşlık isteği gönderdin. Daha sonra tekrar dene.",
        },
        { status: 429 },
      );

    const result = await db.transaction(async (tx) => {
      const [target] = await tx
        .select({
          userId: playerProfiles.userId,
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
          isPublic: playerProfiles.isPublic,
        })
        .from(playerProfiles)
        .where(
          eq(playerProfiles.membershipNumber, parsed.data.membershipNumber),
        )
        .limit(1);
      if (!target || !target.isPublic) return { error: "not-found" as const };
      if (target.userId === user.id) return { error: "self" as const };

      const pair = await tx
        .select({
          id: friendRequests.id,
          requesterUserId: friendRequests.requesterUserId,
          recipientUserId: friendRequests.recipientUserId,
          status: friendRequests.status,
        })
        .from(friendRequests)
        .where(
          or(
            and(
              eq(friendRequests.requesterUserId, user.id),
              eq(friendRequests.recipientUserId, target.userId),
            ),
            and(
              eq(friendRequests.requesterUserId, target.userId),
              eq(friendRequests.recipientUserId, user.id),
            ),
          ),
        )
        .for("update")
        .limit(1);
      const existing = pair[0];
      if (existing?.status === "accepted") return { error: "friends" as const };
      if (existing?.status === "pending") {
        return {
          error:
            existing.requesterUserId === user.id
              ? ("pending" as const)
              : ("incoming" as const),
        };
      }

      let requestId: string;
      if (existing) {
        const [updated] = await tx
          .update(friendRequests)
          .set({
            requesterUserId: user.id,
            recipientUserId: target.userId,
            status: "pending",
            createdAt: new Date(),
            respondedAt: null,
          })
          .where(eq(friendRequests.id, existing.id))
          .returning({ id: friendRequests.id });
        if (!updated) throw new Error("Friend request could not be reopened");
        requestId = updated.id;
      } else {
        const [created] = await tx
          .insert(friendRequests)
          .values({
            requesterUserId: user.id,
            recipientUserId: target.userId,
            status: "pending",
          })
          .returning({ id: friendRequests.id });
        requestId = created.id;
      }

      const [sender] = await tx
        .select({
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
        })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .limit(1);
      await tx.insert(userNotifications).values({
        userId: target.userId,
        kind: "friend_request",
        title: "Yeni arkadaşlık isteği",
        body:
          (sender?.publicName ?? "Bir oyuncu") +
          " seninle arkadaş olmak istiyor.",
        href: "/friends",
        data: {
          requestId,
          membershipNumber: user.id === target.userId ? null : undefined,
        },
      });
      return { error: null as null, requestId, publicName: target.publicName };
    });

    if (result.error === "not-found")
      return NextResponse.json(
        { error: "Bu üyelik numarasıyla herkese açık oyuncu bulunamadı." },
        { status: 404 },
      );
    if (result.error === "self")
      return NextResponse.json(
        { error: "Kendine arkadaşlık isteği gönderemezsin." },
        { status: 400 },
      );
    if (result.error === "friends")
      return NextResponse.json(
        { error: "Bu oyuncu zaten arkadaş listende." },
        { status: 409 },
      );
    if (result.error === "pending")
      return NextResponse.json(
        { error: "Bu oyuncuya zaten bekleyen bir istek gönderdin." },
        { status: 409 },
      );
    if (result.error === "incoming")
      return NextResponse.json(
        {
          error: "Bu oyuncunun sana gönderdiği isteği gelen kutundan yanıtla.",
        },
        { status: 409 },
      );

    return NextResponse.json(
      {
        success: true,
        requestId: result.requestId,
        message:
          result.publicName + " oyuncusuna arkadaşlık isteği gönderildi.",
      },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return NextResponse.json(
        {
          error:
            "Bu oyuncuyla zaten bir arkadaşlık ilişkisi veya bekleyen istek var.",
        },
        { status: 409 },
      );
    console.error("Friend request creation failed", error);
    return NextResponse.json(
      { error: "Arkadaşlık isteği gönderilemedi." },
      { status: 503 },
    );
  }
}
