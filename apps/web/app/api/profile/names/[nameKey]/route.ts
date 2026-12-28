import { and, desc, eq, ne } from "drizzle-orm";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@agarz/database";
import {
  accountActivityLogs,
  nameOwnerships,
  playerProfiles,
} from "@agarz/database/schema";
import { getRequestUser, isSameOriginRequest } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ nameKey: string }> },
) {
  if (!isSameOriginRequest(request))
    return NextResponse.json({ error: "Origin not allowed" }, { status: 403 });

  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Kayıtlı isimleri silmek için giriş yapmalısın." },
      { status: 401 },
    );

  const { nameKey: rawNameKey } = await context.params;
  const parsedNameKey = z.string().trim().min(1).max(24).safeParse(rawNameKey);
  if (!parsedNameKey.success)
    return NextResponse.json(
      { error: "Geçersiz oyuncu adı." },
      { status: 400 },
    );

  const nameKey = parsedNameKey.data.normalize("NFKC").toLowerCase();

  try {
    const result = await db.transaction(async (tx) => {
      const [profile] = await tx
        .select({
          publicName: playerProfiles.publicName,
          membershipNumber: playerProfiles.membershipNumber,
        })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .for("update")
        .limit(1);

      if (!profile) return { error: "profile" as const };

      const [ownedName] = await tx
        .select({
          id: nameOwnerships.id,
          name: nameOwnerships.name,
          nameKey: nameOwnerships.nameKey,
          reserved: nameOwnerships.reserved,
        })
        .from(nameOwnerships)
        .where(
          and(
            eq(nameOwnerships.nameKey, nameKey),
            eq(nameOwnerships.ownerUserId, user.id),
            eq(nameOwnerships.reserved, false),
          ),
        )
        .for("update")
        .limit(1);

      if (!ownedName) return { error: "not-owner" as const };

      let nextPublicName = profile.publicName;
      const isActiveName =
        profile.publicName.normalize("NFKC").toLowerCase() === nameKey;

      if (isActiveName) {
        const [replacement] = await tx
          .select({ name: nameOwnerships.name })
          .from(nameOwnerships)
          .where(
            and(
              eq(nameOwnerships.ownerUserId, user.id),
              eq(nameOwnerships.reserved, false),
              ne(nameOwnerships.nameKey, nameKey),
            ),
          )
          .orderBy(desc(nameOwnerships.createdAt))
          .limit(1);

        nextPublicName =
          replacement?.name ?? `Oyuncu-${profile.membershipNumber}`;

        if (replacement) {
          const [conflict] = await tx
            .select({ id: playerProfiles.userId })
            .from(playerProfiles)
            .where(
              and(
                eq(playerProfiles.publicName, nextPublicName),
                ne(playerProfiles.userId, user.id),
              ),
            )
            .limit(1);
          if (conflict) return { error: "replacement-conflict" as const };
        }

        const [updatedProfile] = await tx
          .update(playerProfiles)
          .set({ publicName: nextPublicName, updatedAt: new Date() })
          .where(eq(playerProfiles.userId, user.id))
          .returning({ publicName: playerProfiles.publicName });

        if (!updatedProfile) throw new Error("PROFILE_UPDATE_FAILED");
        nextPublicName = updatedProfile.publicName;
      }

      await tx
        .delete(nameOwnerships)
        .where(
          and(
            eq(nameOwnerships.id, ownedName.id),
            eq(nameOwnerships.ownerUserId, user.id),
          ),
        );

      await tx.insert(accountActivityLogs).values({
        actorUserId: user.id,
        subjectUserId: user.id,
        action: "name.delete",
        targetType: "player_name",
        targetId: ownedName.nameKey,
        outcome: "success",
        source: "home_profile",
        beforeState: {
          name: ownedName.name,
          publicName: profile.publicName,
        },
        afterState: {
          deleted: true,
          publicName: nextPublicName,
        },
      });

      return {
        error: null as null,
        deletedName: ownedName.name,
        publicName: nextPublicName,
      };
    });

    if (result.error === "profile")
      return NextResponse.json(
        { error: "Profil bulunamadı." },
        { status: 404 },
      );
    if (result.error === "not-owner")
      return NextResponse.json(
        { error: "Bu oyuncu adı hesabına ait değil." },
        { status: 403 },
      );
    if (result.error === "replacement-conflict")
      return NextResponse.json(
        { error: "Aktif oyuncu adı güvenli şekilde değiştirilemedi." },
        { status: 409 },
      );

    return NextResponse.json(
      {
        success: true,
        deletedName: result.deletedName,
        publicName: result.publicName,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Registered player name deletion failed", error);
    return NextResponse.json(
      { error: "Oyuncu adı silinemedi." },
      { status: 503 },
    );
  }
}
