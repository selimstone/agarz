import { NextRequest, NextResponse } from "next/server";
import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  clanJoinRequests,
  clanMembers,
  clans,
  playerProfiles,
} from "@agarz/database/schema";
import {
  getRequestUser,
  isSameOriginRequest,
  readJsonBody,
} from "@/lib/auth-session";
import { recordAccountActivity } from "@/lib/activity-log";
import { signClanImageUrl } from "@/lib/avatar-storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klan yönetimi için giriş yapmalısın." },
      { status: 401 },
    );

  try {
    const [membership] = await db
      .select({
        clanId: clanMembers.clanId,
        userId: clanMembers.userId,
        publicName: playerProfiles.publicName,
        role: clanMembers.role,
      })
      .from(clanMembers)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clanMembers.userId))
      .where(eq(clanMembers.userId, user.id))
      .limit(1);

    if (!membership) {
      const outgoingRequests = await db
        .select({
          id: clanJoinRequests.id,
          status: clanJoinRequests.status,
          createdAt: clanJoinRequests.createdAt,
          clanName: clans.name,
          tag: clans.tag,
        })
        .from(clanJoinRequests)
        .innerJoin(clans, eq(clans.id, clanJoinRequests.clanId))
        .where(
          and(
            eq(clanJoinRequests.userId, user.id),
            eq(clanJoinRequests.status, "pending"),
          ),
        )
        .orderBy(desc(clanJoinRequests.createdAt));
      return NextResponse.json(
        {
          clans: [],
          myMembership: null,
          incomingRequests: [],
          outgoingRequests,
        },
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    const [clan] = await db
      .select({
        id: clans.id,
        clanNumber: clans.clanNumber,
        name: clans.name,
        imagePath: clans.imageUrl,
        tag: clans.tag,
        ownerUserId: clans.ownerUserId,
        createdAt: clans.createdAt,
        ownerName: playerProfiles.publicName,
      })
      .from(clans)
      .innerJoin(playerProfiles, eq(playerProfiles.userId, clans.ownerUserId))
      .where(eq(clans.id, membership.clanId))
      .limit(1);

    if (!clan)
      return NextResponse.json({
        clans: [],
        myMembership: null,
        incomingRequests: [],
        outgoingRequests: [],
      });

    const [members, outgoingRequests] = await Promise.all([
      db
        .select({
          clanId: clanMembers.clanId,
          userId: clanMembers.userId,
          publicName: playerProfiles.publicName,
          role: clanMembers.role,
        })
        .from(clanMembers)
        .innerJoin(
          playerProfiles,
          eq(playerProfiles.userId, clanMembers.userId),
        )
        .where(eq(clanMembers.clanId, membership.clanId)),
      db
        .select({
          id: clanJoinRequests.id,
          status: clanJoinRequests.status,
          createdAt: clanJoinRequests.createdAt,
          clanName: clans.name,
          tag: clans.tag,
        })
        .from(clanJoinRequests)
        .innerJoin(clans, eq(clans.id, clanJoinRequests.clanId))
        .where(
          and(
            eq(clanJoinRequests.userId, user.id),
            eq(clanJoinRequests.status, "pending"),
          ),
        )
        .orderBy(desc(clanJoinRequests.createdAt)),
    ]);

    const incomingRequests = ["leader", "officer"].includes(membership.role)
      ? await db
          .select({
            id: clanJoinRequests.id,
            userId: clanJoinRequests.userId,
            publicName: playerProfiles.publicName,
            createdAt: clanJoinRequests.createdAt,
          })
          .from(clanJoinRequests)
          .innerJoin(
            playerProfiles,
            eq(playerProfiles.userId, clanJoinRequests.userId),
          )
          .where(
            and(
              eq(clanJoinRequests.clanId, membership.clanId),
              eq(clanJoinRequests.status, "pending"),
            ),
          )
          .orderBy(desc(clanJoinRequests.createdAt))
          .limit(100)
      : [];

    return NextResponse.json(
      {
        clans: [
          {
            id: clan.id,
            clanNumber: String(clan.clanNumber),
            name: clan.name,
            tag: clan.tag,
            ownerUserId: clan.ownerUserId,
            createdAt: clan.createdAt,
            ownerName: clan.ownerName,
            imageUrl: await signClanImageUrl(clan.imagePath),
            members: members.slice(0, 50),
            memberCount: members.length,
          },
        ],
        myMembership: membership,
        incomingRequests,
        outgoingRequests,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Account clan lookup failed", error);
    return NextResponse.json(
      { error: "Klan bilgisi alınamadı." },
      { status: 503 },
    );
  }
}

const updateClanSchema = z
  .object({
    name: z.string().trim().min(3).max(48).optional(),
    tag: z
      .string()
      .trim()
      .min(1)
      .max(12)
      .regex(/^[A-Za-z0-9]+$/)
      .transform((value) => value.toUpperCase())
      .optional(),
  })
  .strict()
  .refine((value) => value.name !== undefined || value.tag !== undefined);

export async function PATCH(request: NextRequest) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Klanı düzenlemek için giriş yapmalısın." },
      { status: 401 },
    );

  const parsed = updateClanSchema.safeParse(await readJsonBody(request));
  if (!parsed.success)
    return NextResponse.json(
      { error: "Klan adı 3–48 karakter, TAG ise 1–12 harf/rakam olmalı." },
      { status: 400 },
    );

  try {
    const [membership] = await db
      .select({ clanId: clanMembers.clanId, role: clanMembers.role })
      .from(clanMembers)
      .where(eq(clanMembers.userId, user.id))
      .limit(1);
    if (!membership || membership.role !== "leader")
      return NextResponse.json(
        { error: "Klan adını yalnızca klan lideri değiştirebilir." },
        { status: 403 },
      );

    const [previous] = await db
      .select({
        name: clans.name,
        tag: clans.tag,
        clanNumber: clans.clanNumber,
      })
      .from(clans)
      .where(eq(clans.id, membership.clanId))
      .limit(1);
    if (!previous)
      return NextResponse.json({ error: "Klan bulunamadı." }, { status: 404 });

    const [updated] = await db
      .update(clans)
      .set({
        ...(parsed.data.name !== undefined ? { name: parsed.data.name } : {}),
        ...(parsed.data.tag !== undefined ? { tag: parsed.data.tag } : {}),
      })
      .where(eq(clans.id, membership.clanId))
      .returning({
        name: clans.name,
        tag: clans.tag,
        clanNumber: clans.clanNumber,
      });
    if (!updated)
      return NextResponse.json(
        { error: "Klan güncellenemedi." },
        { status: 503 },
      );

    await recordAccountActivity({
      actorUserId: user.id,
      subjectUserId: user.id,
      action: "clan.update",
      targetType: "clan",
      targetId: String(updated.clanNumber),
      source: "clan_management",
      beforeState: { name: previous.name, tag: previous.tag },
      afterState: { name: updated.name, tag: updated.tag },
    });

    return NextResponse.json({
      success: true,
      clan: {
        clanNumber: String(updated.clanNumber),
        name: updated.name,
        tag: updated.tag,
      },
    });
  } catch (error) {
    if ((error as { code?: string }).code === "23505")
      return NextResponse.json(
        { error: "Bu klan TAG kodu başka bir klan tarafından kullanılıyor." },
        { status: 409 },
      );
    console.error("Clan update failed", error);
    return NextResponse.json(
      { error: "Klan adı güncellenemedi." },
      { status: 503 },
    );
  }
}
