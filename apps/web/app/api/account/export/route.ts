import { NextRequest, NextResponse } from "next/server";
import { desc, eq, or, sql } from "drizzle-orm";
import { consumeApiRateLimit, db } from "@agarz/database";
import {
  accountActivityLogs,
  clanInvitations,
  clanJoinRequests,
  clanMembers,
  directMessages,
  clans,
  friendRequests,
  nameOwnerships,
  playerProfiles,
  playerRecords,
  skinPurchases,
  skins,
  teamMembers,
  teams,
  tournamentEntrants,
  userNotifications,
  userPreferences,
  users,
  walletBalances,
  walletLedger,
} from "@agarz/database/schema";
import { getRequestUser } from "@/lib/auth-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_EXPORT_ROWS = 500;

export async function GET(request: NextRequest) {
  const user = await getRequestUser(request);
  if (!user)
    return NextResponse.json(
      { error: "Hesap verilerini dışa aktarmak için giriş yapmalısın." },
      { status: 401 },
    );

  try {
    const allowed = await consumeApiRateLimit(
      "account-export:" + user.id,
      3,
      60 * 60 * 1_000,
    );
    if (!allowed)
      return NextResponse.json(
        { error: "Bir saat içinde en fazla üç veri dışa aktarma isteği gönderebilirsin." },
        { status: 429 },
      );

    const [
      accountRows,
      profiles,
      ownedNames,
      balances,
      ledger,
      ownedSkins,
      purchases,
      records,
      memberships,
      createdTeams,
      clanMemberships,
      ownedClans,
      receivedClanInvitations,
      sentClanInvitations,
      clanRequests,
      tournamentEntries,
      sentFriendRequests,
      receivedFriendRequests,
      notifications,
      privateMessages,
      preferences,
      activity,
    ] = await Promise.all([
      db
        .select({
          id: users.id,
          email: users.email,
          emailVerifiedAt: users.emailVerifiedAt,
          status: users.status,
          isTemporary: users.isTemporary,
          temporaryExpiresAt: users.temporaryExpiresAt,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
        })
        .from(users)
        .where(eq(users.id, user.id))
        .limit(1),
      db
        .select({
          publicName: playerProfiles.publicName,
          recordDisplayName: playerProfiles.recordDisplayName,
          membershipNumber: playerProfiles.membershipNumber,
          profileCode: playerProfiles.profileCode,
          isPublic: playerProfiles.isPublic,
          bio: playerProfiles.bio,
          avatarPath: playerProfiles.avatarUrl,
          equippedSkinId: playerProfiles.equippedSkinId,
          createdAt: playerProfiles.createdAt,
          updatedAt: playerProfiles.updatedAt,
        })
        .from(playerProfiles)
        .where(eq(playerProfiles.userId, user.id))
        .limit(1),
      db
        .select({
          name: nameOwnerships.name,
          nameKey: nameOwnerships.nameKey,
          reserved: nameOwnerships.reserved,
          createdAt: nameOwnerships.createdAt,
        })
        .from(nameOwnerships)
        .where(eq(nameOwnerships.ownerUserId, user.id))
        .orderBy(desc(nameOwnerships.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          gold: walletBalances.gold,
          bonusGold: walletBalances.bonusGold,
          updatedAt: walletBalances.updatedAt,
        })
        .from(walletBalances)
        .where(eq(walletBalances.userId, user.id))
        .limit(1),
      db
        .select({
          currency: walletLedger.currency,
          entryType: walletLedger.entryType,
          amount: walletLedger.amount,
          balanceAfter: walletLedger.balanceAfter,
          reason: walletLedger.reason,
          referenceId: walletLedger.referenceId,
          metadata: walletLedger.metadata,
          createdAt: walletLedger.createdAt,
        })
        .from(walletLedger)
        .where(eq(walletLedger.userId, user.id))
        .orderBy(desc(walletLedger.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          id: skins.id,
          name: skins.name,
          imagePath: skins.imageUrl,
          source: skins.source,
          visibility: skins.visibility,
          moderationStatus: skins.moderationStatus,
          priceGold: skins.priceGold,
          createdAt: skins.createdAt,
        })
        .from(skins)
        .where(eq(skins.ownerUserId, user.id))
        .orderBy(desc(skins.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          id: skinPurchases.id,
          skinId: skinPurchases.skinId,
          priceGold: skinPurchases.priceGold,
          role: sql<string>`case when ${skinPurchases.buyerUserId} = ${user.id} then 'buyer' else 'seller' end`,
          createdAt: skinPurchases.createdAt,
        })
        .from(skinPurchases)
        .where(or(
          eq(skinPurchases.buyerUserId, user.id),
          eq(skinPurchases.sellerUserId, user.id),
        ))
        .orderBy(desc(skinPurchases.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          playerName: playerRecords.playerName,
          roomId: playerRecords.roomId,
          score: playerRecords.score,
          rank: playerRecords.rank,
          recordTitle: playerRecords.recordTitle,
          createdAt: playerRecords.createdAt,
        })
        .from(playerRecords)
        .where(eq(playerRecords.userId, user.id))
        .orderBy(desc(playerRecords.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          teamId: teamMembers.teamId,
          joinedAt: teamMembers.joinedAt,
        })
        .from(teamMembers)
        .where(eq(teamMembers.userId, user.id))
        .orderBy(desc(teamMembers.joinedAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          id: teams.id,
          code: teams.code,
          expiresAt: teams.expiresAt,
          createdAt: teams.createdAt,
        })
        .from(teams)
        .where(eq(teams.createdByUserId, user.id))
        .orderBy(desc(teams.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          clanId: clanMembers.clanId,
          role: clanMembers.role,
          joinedAt: clanMembers.joinedAt,
        })
        .from(clanMembers)
        .where(eq(clanMembers.userId, user.id))
        .orderBy(desc(clanMembers.joinedAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          clanNumber: clans.clanNumber,
          name: clans.name,
          tag: clans.tag,
          imagePath: clans.imageUrl,
          createdAt: clans.createdAt,
        })
        .from(clans)
        .where(eq(clans.ownerUserId, user.id))
        .orderBy(desc(clans.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          clanId: clanInvitations.clanId,
          status: clanInvitations.status,
          createdAt: clanInvitations.createdAt,
          respondedAt: clanInvitations.respondedAt,
        })
        .from(clanInvitations)
        .where(eq(clanInvitations.invitedUserId, user.id))
        .orderBy(desc(clanInvitations.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          clanId: clanInvitations.clanId,
          invitedUserId: clanInvitations.invitedUserId,
          status: clanInvitations.status,
          createdAt: clanInvitations.createdAt,
          respondedAt: clanInvitations.respondedAt,
        })
        .from(clanInvitations)
        .where(eq(clanInvitations.invitedByUserId, user.id))
        .orderBy(desc(clanInvitations.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          clanId: clanJoinRequests.clanId,
          status: clanJoinRequests.status,
          createdAt: clanJoinRequests.createdAt,
          resolvedAt: clanJoinRequests.resolvedAt,
        })
        .from(clanJoinRequests)
        .where(eq(clanJoinRequests.userId, user.id))
        .orderBy(desc(clanJoinRequests.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          tournamentId: tournamentEntrants.tournamentId,
          seed: tournamentEntrants.seed,
          joinedAt: tournamentEntrants.joinedAt,
        })
        .from(tournamentEntrants)
        .where(eq(tournamentEntrants.userId, user.id))
        .orderBy(desc(tournamentEntrants.joinedAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          id: friendRequests.id,
          recipientUserId: friendRequests.recipientUserId,
          status: friendRequests.status,
          createdAt: friendRequests.createdAt,
          respondedAt: friendRequests.respondedAt,
        })
        .from(friendRequests)
        .where(eq(friendRequests.requesterUserId, user.id))
        .orderBy(desc(friendRequests.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          id: friendRequests.id,
          requesterUserId: friendRequests.requesterUserId,
          status: friendRequests.status,
          createdAt: friendRequests.createdAt,
          respondedAt: friendRequests.respondedAt,
        })
        .from(friendRequests)
        .where(eq(friendRequests.recipientUserId, user.id))
        .orderBy(desc(friendRequests.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          kind: userNotifications.kind,
          title: userNotifications.title,
          body: userNotifications.body,
          href: userNotifications.href,
          data: userNotifications.data,
          readAt: userNotifications.readAt,
          createdAt: userNotifications.createdAt,
        })
        .from(userNotifications)
        .where(eq(userNotifications.userId, user.id))
        .orderBy(desc(userNotifications.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          body: directMessages.body,
          direction: sql<string>`case when ${directMessages.senderUserId} = ${user.id} then 'sent' else 'received' end`,
          readAt: directMessages.readAt,
          createdAt: directMessages.createdAt,
        })
        .from(directMessages)
        .where(or(
          eq(directMessages.senderUserId, user.id),
          eq(directMessages.recipientUserId, user.id),
        ))
        .orderBy(desc(directMessages.createdAt))
        .limit(MAX_EXPORT_ROWS),
      db
        .select({
          preferences: userPreferences.preferences,
          updatedAt: userPreferences.updatedAt,
        })
        .from(userPreferences)
        .where(eq(userPreferences.userId, user.id))
        .limit(1),
      db
        .select({
          action: accountActivityLogs.action,
          targetType: accountActivityLogs.targetType,
          targetId: accountActivityLogs.targetId,
          outcome: accountActivityLogs.outcome,
          source: accountActivityLogs.source,
          createdAt: accountActivityLogs.createdAt,
        })
        .from(accountActivityLogs)
        .where(or(
          eq(accountActivityLogs.actorUserId, user.id),
          eq(accountActivityLogs.subjectUserId, user.id),
        ))
        .orderBy(desc(accountActivityLogs.createdAt))
        .limit(MAX_EXPORT_ROWS),
    ]);

    const collections = {
      nameOwnerships: ownedNames,
      walletLedger: ledger,
      skins: ownedSkins,
      skinPurchases: purchases,
      playerRecords: records,
      teamMemberships,
      teamMemberships: memberships,
      createdTeams,
      clanMemberships,
      ownedClans,
      receivedClanInvitations,
      sentClanInvitations,
      clanJoinRequests: clanRequests,
      tournamentEntries,
      sentFriendRequests,
      receivedFriendRequests,
      notifications,
      privateMessages,
      accountActivity: activity,
    };
    const truncatedCollections = Object.entries(collections)
      .filter(([, rows]) => rows.length === MAX_EXPORT_ROWS)
      .map(([key]) => key);

    const exportData = {
      format: "agarz-account-export",
      version: 1,
      exportedAt: new Date().toISOString(),
      account: accountRows[0] ?? null,
      profile: profiles[0] ?? null,
      wallet: balances[0] ?? null,
      preferences: preferences[0] ?? null,
      ...collections,
      exportNotes: {
        maxRowsPerCollection: MAX_EXPORT_ROWS,
        possiblyTruncatedCollections: truncatedCollections,
        excluded: [
          "Password hashes",
          "Session cookies and session tokens",
          "Authentication and verification tokens",
          "Server secrets and API keys",
          "Other players' email addresses and private account data",
        ],
      },
    };

    const date = new Date().toISOString().slice(0, 10);
    return new Response(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="agarz-account-export-${date}.json"`,
        "Cache-Control": "no-store, private",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    console.error("Account data export failed", error);
    return NextResponse.json(
      { error: "Hesap verileri dışa aktarılamadı. Lütfen daha sonra tekrar dene." },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
