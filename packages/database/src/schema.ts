import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  primaryKey,
  timestamp,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";
import { sql } from "drizzle-orm";

const createdAt = () =>
  timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true }).notNull().defaultNow();

export const userStatusEnum = pgEnum("user_status", [
  "active",
  "suspended",
  "deleted",
]);
export const walletCurrencyEnum = pgEnum("wallet_currency", [
  "gold",
  "bonus_gold",
]);
export const walletEntryTypeEnum = pgEnum("wallet_entry_type", [
  "credit",
  "debit",
  "transfer",
  "adjustment",
]);
export const skinVisibilityEnum = pgEnum("skin_visibility", [
  "private",
  "public",
]);
export const moderationStatusEnum = pgEnum("moderation_status", [
  "pending",
  "approved",
  "rejected",
]);
export const clanRoleEnum = pgEnum("clan_role", [
  "leader",
  "officer",
  "member",
]);
export const reportStatusEnum = pgEnum("report_status", [
  "open",
  "reviewing",
  "resolved",
  "dismissed",
]);
export const adminRoleEnum = pgEnum("admin_role", [
  "owner",
  "administrator",
  "moderator",
  "support",
]);
export const tournamentStatusEnum = pgEnum("tournament_status", [
  "registration",
  "running",
  "completed",
  "cancelled",
]);
export const tournamentGameStatusEnum = pgEnum("tournament_game_status", [
  "pending",
  "completed",
]);
export const recordReviewStatusEnum = pgEnum("record_review_status", [
  "pending",
  "verified",
  "void",
]);
export const adminAlertSeverityEnum = pgEnum("admin_alert_severity", [
  "critical",
  "warning",
  "info",
]);
export const adminAlertStatusEnum = pgEnum("admin_alert_status", [
  "active",
  "resolved",
]);

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  email: varchar("email", { length: 320 }).unique(),
  passwordHash: varchar("password_hash", { length: 255 }),
  emailVerifiedAt: timestamp("email_verified_at", { withTimezone: true }),
  status: userStatusEnum("status").notNull().default("active"),
  isTemporary: boolean("is_temporary").notNull().default(false),
  temporaryExpiresAt: timestamp("temporary_expires_at", { withTimezone: true }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const playerProfiles = pgTable("player_profiles", {
  userId: uuid("user_id")
    .primaryKey()
    .references(() => users.id, { onDelete: "cascade" }),
  publicName: varchar("public_name", { length: 24 }).notNull().unique(),
  recordDisplayName: varchar("record_display_name", { length: 24 })
    .notNull()
    .default("Oyuncu"),
  recordDisplayNameCustomized: boolean("record_display_name_customized")
    .notNull()
    .default(false),
  membershipNumber: bigint("membership_number", { mode: "number" })
    .notNull()
    .default(sql.raw("nextval('player_membership_number_seq')")),
  profileCode: varchar("profile_code", { length: 32 })
    .notNull()
    .unique()
    .default(sql.raw("nextval('player_profile_code_seq')::text")),
  isPublic: boolean("is_public").notNull().default(true),
  bio: varchar("bio", { length: 500 }),
  avatarUrl: varchar("avatar_url", { length: 2_048 }),
  equippedSkinId: uuid("equipped_skin_id"),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const nameOwnerships = pgTable(
  "name_ownerships",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 24 }).notNull(),
    nameKey: varchar("name_key", { length: 24 }).notNull(),
    ownerUserId: uuid("owner_user_id").references(() => users.id, {
      onDelete: "cascade",
    }),
    reserved: boolean("reserved").notNull().default(false),
    sortOrder: integer("sort_order").notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    check(
      "name_ownerships_owner_reserved_check",
      sql`(${table.reserved} AND ${table.ownerUserId} IS NULL) OR (NOT ${table.reserved} AND ${table.ownerUserId} IS NOT NULL)`,
    ),
    uniqueIndex("name_ownerships_name_key_uidx").on(table.nameKey),
    index("name_ownerships_owner_idx").on(table.ownerUserId),
    index("name_ownerships_owner_sort_idx").on(
      table.ownerUserId,
      table.sortOrder,
      table.createdAt,
    ),
  ],
);

export const walletBalances = pgTable(
  "wallet_balances",
  {
    userId: uuid("user_id")
      .primaryKey()
      .references(() => users.id, { onDelete: "cascade" }),
    gold: bigint("gold", { mode: "number" }).notNull().default(0),
    bonusGold: bigint("bonus_gold", { mode: "number" }).notNull().default(0),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("wallet_gold_nonnegative", sql`${table.gold} >= 0`),
    check("wallet_bonus_gold_nonnegative", sql`${table.bonusGold} >= 0`),
  ],
);

export const walletLedger = pgTable(
  "wallet_ledger",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    currency: walletCurrencyEnum("currency").notNull(),
    entryType: walletEntryTypeEnum("entry_type").notNull(),
    amount: bigint("amount", { mode: "number" }).notNull(),
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    reason: varchar("reason", { length: 240 }).notNull(),
    referenceId: varchar("reference_id", { length: 120 }),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: createdAt(),
  },
  (table) => [
    check("wallet_ledger_amount_positive", sql`${table.amount} > 0`),
    check("wallet_ledger_balance_nonnegative", sql`${table.balanceAfter} >= 0`),
    index("wallet_ledger_user_created_idx").on(table.userId, table.createdAt),
    index("wallet_ledger_actor_user_idx").on(table.actorUserId),
  ],
);

export const goldPayments = pgTable(
  "gold_payments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    bundleId: varchar("bundle_id", { length: 64 }).notNull(),
    goldAmount: bigint("gold_amount", { mode: "number" }).notNull(),
    amountKurus: integer("amount_kurus").notNull(),
    currency: varchar("currency", { length: 3 }).notNull().default("TRY"),
    conversationId: varchar("conversation_id", { length: 80 })
      .notNull()
      .unique(),
    providerToken: varchar("provider_token", { length: 128 }).unique(),
    providerPaymentId: varchar("provider_payment_id", { length: 80 }).unique(),
    status: varchar("status", { length: 20 }).notNull().default("pending"),
    failureReason: varchar("failure_reason", { length: 500 }),
    createdAt: createdAt(),
    paidAt: timestamp("paid_at", { withTimezone: true }),
  },
  (table) => [
    check("gold_payments_gold_positive", sql`${table.goldAmount} > 0`),
    check("gold_payments_amount_positive", sql`${table.amountKurus} > 0`),
    check(
      "gold_payments_status_valid",
      sql`${table.status} IN ('pending', 'reviewing', 'paid', 'failed')`,
    ),
    index("gold_payments_user_created_idx").on(table.userId, table.createdAt),
  ],
);

export const skins = pgTable(
  "skins",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 48 }).notNull(),
    imageUrl: varchar("image_url", { length: 2_048 }).notNull(),
    source: varchar("source", { length: 24 }).notNull().default("user_upload"),
    visibility: skinVisibilityEnum("visibility").notNull().default("private"),
    moderationStatus: moderationStatusEnum("moderation_status")
      .notNull()
      .default("pending"),
    isActive: boolean("is_active").notNull().default(true),
    priceGold: bigint("price_gold", { mode: "number" }).notNull().default(0),
    createdAt: createdAt(),
  },
  (table) => [
    check(
      "skins_source_valid",
      sql`${table.source} IN ('user_upload', 'admin_catalog')`,
    ),
    index("skins_owner_created_idx").on(table.ownerUserId, table.createdAt),
    index("skins_source_status_visibility_idx").on(
      table.source,
      table.moderationStatus,
      table.visibility,
    ),
    index("skins_active_public_idx").on(
      table.isActive,
      table.visibility,
      table.moderationStatus,
    ),
  ],
);

export const skinPurchases = pgTable(
  "skin_purchases",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    skinId: uuid("skin_id").references(() => skins.id, {
      onDelete: "set null",
    }),
    skinNameSnapshot: varchar("skin_name_snapshot", { length: 48 }),
    imageUrlSnapshot: varchar("image_url_snapshot", { length: 2_048 }),
    buyerUserId: uuid("buyer_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    sellerUserId: uuid("seller_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    priceGold: bigint("price_gold", { mode: "number" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check("skin_purchases_price_positive", sql`${table.priceGold} > 0`),
    index("skin_purchases_buyer_created_idx").on(
      table.buyerUserId,
      table.createdAt,
    ),
    index("skin_purchases_seller_created_idx").on(
      table.sellerUserId,
      table.createdAt,
    ),
  ],
);

export const teams = pgTable(
  "teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    code: varchar("code", { length: 8 }).notNull().unique(),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [index("teams_expiry_idx").on(table.expiresAt)],
);

export const teamMembers = pgTable(
  "team_members",
  {
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.teamId, table.userId] }),
    index("team_members_team_idx").on(table.teamId, table.joinedAt),
  ],
);

export const clans = pgTable(
  "clans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clanNumber: bigint("clan_number", { mode: "number" })
      .notNull()
      .default(sql.raw("nextval('clans_clan_number_seq')")),
    name: varchar("name", { length: 48 }).notNull(),
    tag: varchar("tag", { length: 12 }).notNull().unique(),
    ownerUserId: uuid("owner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    imageUrl: varchar("image_url", { length: 2_048 }),
    createdAt: createdAt(),
  },
  (table) => [
    uniqueIndex("clans_clan_number_uidx").on(table.clanNumber),
    index("clans_owner_user_id_idx").on(table.ownerUserId),
  ],
);

export const clanMembers = pgTable(
  "clan_members",
  {
    clanId: uuid("clan_id")
      .notNull()
      .references(() => clans.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: clanRoleEnum("role").notNull().default("member"),
    joinedAt: timestamp("joined_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.clanId, table.userId] }),
    index("clan_members_user_idx").on(table.userId),
  ],
);

export const clanInvitations = pgTable(
  "clan_invitations",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clanId: uuid("clan_id")
      .notNull()
      .references(() => clans.id, { onDelete: "cascade" }),
    invitedUserId: uuid("invited_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    invitedByUserId: uuid("invited_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    createdAt: createdAt(),
    respondedAt: timestamp("responded_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "clan_invitations_status_valid",
      sql`${table.status} IN ('pending', 'accepted', 'rejected', 'cancelled')`,
    ),
    uniqueIndex("clan_invitations_pending_unique_idx")
      .on(table.clanId, table.invitedUserId)
      .where(sql`${table.status} = 'pending'`),
    index("clan_invitations_user_status_idx").on(
      table.invitedUserId,
      table.status,
      table.createdAt,
    ),
    index("clan_invitations_clan_status_idx").on(
      table.clanId,
      table.status,
      table.createdAt,
    ),
  ],
);

export const clanJoinRequests = pgTable(
  "clan_join_requests",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    clanId: uuid("clan_id")
      .notNull()
      .references(() => clans.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    status: varchar("status", { length: 16 }).notNull().default("pending"),
    createdAt: createdAt(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
  },
  (table) => [
    check(
      "clan_join_requests_status_valid",
      sql`${table.status} IN ('pending', 'accepted', 'rejected', 'cancelled')`,
    ),
    uniqueIndex("clan_join_requests_pending_unique_idx")
      .on(table.clanId, table.userId)
      .where(sql`${table.status} = 'pending'`),
    index("clan_join_requests_user_created_idx").on(
      table.userId,
      table.createdAt,
    ),
    index("clan_join_requests_clan_status_idx").on(
      table.clanId,
      table.status,
      table.createdAt,
    ),
  ],
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    roomId: varchar("room_id", { length: 80 }).notNull(),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull(),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    winnerUserId: uuid("winner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    result: jsonb("result")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
  },
  (table) => [
    index("matches_room_started_idx").on(table.roomId, table.startedAt),
  ],
);

export const matchRewards = pgTable(
  "match_rewards",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchId: uuid("match_id")
      .notNull()
      .unique()
      .references(() => matches.id, { onDelete: "cascade" }),
    winnerUserId: uuid("winner_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    amountGold: bigint("amount_gold", { mode: "number" }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check("match_rewards_amount_positive", sql`${table.amountGold} > 0`),
    index("match_rewards_winner_created_idx").on(
      table.winnerUserId,
      table.createdAt,
    ),
  ],
);

export const matchFrames = pgTable(
  "match_frames",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    frameNumber: integer("frame_number").notNull(),
    capturedAt: timestamp("captured_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    state: jsonb("state").$type<Record<string, unknown>>().notNull(),
  },
  (table) => [
    check("match_frames_frame_positive", sql`${table.frameNumber} > 0`),
    uniqueIndex("match_frames_match_frame_unique").on(
      table.matchId,
      table.frameNumber,
    ),
    index("match_frames_match_frame_idx").on(table.matchId, table.frameNumber),
  ],
);

export const playerRecords = pgTable(
  "player_records",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    userId: uuid("user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    playerName: varchar("player_name", { length: 24 }).notNull(),
    roomId: varchar("room_id", { length: 80 }).notNull(),
    score: bigint("score", { mode: "number" }).notNull(),
    rank: integer("rank").notNull(),
    recordTitle: varchar("record_title", { length: 48 })
      .notNull()
      .default("Rekor"),
    reviewStatus: recordReviewStatusEnum("review_status")
      .notNull()
      .default("verified"),
    reviewNote: varchar("review_note", { length: 500 }),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    skinImageUrl: varchar("skin_image_url", { length: 2_048 }),
    skinIsPublic: boolean("skin_is_public").notNull().default(false),
    createdAt: createdAt(),
  },
  (table) => [
    index("player_records_user_score_idx").on(table.userId, table.score),
    index("player_records_room_created_idx").on(table.roomId, table.createdAt),
    index("player_records_review_created_idx").on(
      table.reviewStatus,
      table.createdAt,
    ),
  ],
);

export const gameScoreAdjustments = pgTable(
  "game_score_adjustments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    roomId: varchar("room_id", { length: 32 }).notNull(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    scoreDelta: bigint("score_delta", { mode: "number" }).notNull(),
    reason: varchar("reason", { length: 240 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check("game_score_adjustments_positive", sql`${table.scoreDelta} > 0`),
    index("game_score_adjustments_match_user_idx").on(
      table.matchId,
      table.userId,
    ),
    index("game_score_adjustments_room_created_idx").on(
      table.roomId,
      table.createdAt,
    ),
  ],
);

export const tournaments = pgTable(
  "tournaments",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    name: varchar("name", { length: 80 }).notNull(),
    description: varchar("description", { length: 1_000 })
      .notNull()
      .default(""),
    status: tournamentStatusEnum("status").notNull().default("registration"),
    capacity: integer("capacity").notNull(),
    createdByUserId: uuid("created_by_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endedAt: timestamp("ended_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      "tournaments_capacity_valid",
      sql`${table.capacity} >= 4 AND ${table.capacity} <= 64`,
    ),
    index("tournaments_status_created_idx").on(table.status, table.createdAt),
  ],
);

export const tournamentEntrants = pgTable(
  "tournament_entrants",
  {
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    seed: integer("seed"),
    joinedAt: createdAt(),
  },
  (table) => [
    primaryKey({ columns: [table.tournamentId, table.userId] }),
    index("tournament_entrants_user_idx").on(table.userId, table.joinedAt),
  ],
);

export const tournamentGames = pgTable(
  "tournament_games",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    roundNumber: integer("round_number").notNull(),
    matchNumber: integer("match_number").notNull(),
    playerOneUserId: uuid("player_one_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    playerTwoUserId: uuid("player_two_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    winnerUserId: uuid("winner_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    roomId: varchar("room_id", { length: 80 }).unique(),
    matchId: uuid("match_id").references(() => matches.id, {
      onDelete: "set null",
    }),
    status: tournamentGameStatusEnum("status").notNull().default("pending"),
    playedAt: timestamp("played_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    check("tournament_games_round_positive", sql`${table.roundNumber} > 0`),
    check("tournament_games_match_positive", sql`${table.matchNumber} > 0`),
    index("tournament_games_tournament_round_idx").on(
      table.tournamentId,
      table.roundNumber,
      table.matchNumber,
    ),
  ],
);

export const bans = pgTable(
  "bans",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reason: varchar("reason", { length: 500 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index("bans_user_active_idx").on(
      table.userId,
      table.revokedAt,
      table.expiresAt,
    ),
  ],
);

export const chatMutes = pgTable(
  "chat_mutes",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    reason: varchar("reason", { length: 500 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }),
    revokedAt: timestamp("revoked_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index("chat_mutes_user_active_idx").on(
      table.userId,
      table.revokedAt,
      table.expiresAt,
    ),
    index("chat_mutes_actor_created_idx").on(
      table.actorUserId,
      table.createdAt,
    ),
  ],
);

export const reports = pgTable(
  "reports",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    reporterUserId: uuid("reporter_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    targetUserId: uuid("target_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    category: varchar("category", { length: 48 }).notNull(),
    details: varchar("details", { length: 2_000 }).notNull(),
    status: reportStatusEnum("status").notNull().default("open"),
    resolvedByUserId: uuid("resolved_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    evidenceSnapshot: jsonb("evidence_snapshot")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    evidenceCapturedAt: timestamp("evidence_captured_at", { withTimezone: true }),
    reviewedAt: timestamp("reviewed_at", { withTimezone: true }),
    reviewedByUserId: uuid("reviewed_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    closedWithoutReview: boolean("closed_without_review").notNull().default(false),
    closeReason: varchar("close_reason", { length: 160 }),
    closeNote: varchar("close_note", { length: 2_000 }),
    idempotencyKey: varchar("idempotency_key", { length: 64 }),
    createdAt: createdAt(),
  },
  (table) => [
    index("reports_status_created_idx").on(table.status, table.createdAt),
    uniqueIndex("reports_reporter_idempotency_uidx")
      .on(table.reporterUserId, table.idempotencyKey)
      .where(sql`${table.idempotencyKey} IS NOT NULL`),
  ],
);

export const adminReportWorkflow = pgTable("admin_report_workflow", {
  reportId: uuid("report_id")
    .primaryKey()
    .references(() => reports.id, { onDelete: "cascade" }),
  assignedToUserId: uuid("assigned_to_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  priority: varchar("priority", { length: 16 }).notNull().default("normal"),
  internalNote: varchar("internal_note", { length: 4_000 }),
  updatedByUserId: uuid("updated_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: updatedAt(),
});

export const adminAlerts = pgTable(
  "admin_alerts",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    alertKey: varchar("alert_key", { length: 160 }).notNull().unique(),
    category: varchar("category", { length: 48 }).notNull(),
    severity: adminAlertSeverityEnum("severity").notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    message: varchar("message", { length: 1_000 }).notNull(),
    targetType: varchar("target_type", { length: 64 }),
    targetId: varchar("target_id", { length: 120 }),
    status: adminAlertStatusEnum("status").notNull().default("active"),
    firstSeenAt: timestamp("first_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    resolvedAt: timestamp("resolved_at", { withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("admin_alerts_status_last_seen_idx").on(
      table.status,
      table.lastSeenAt,
    ),
    index("admin_alerts_category_created_idx").on(
      table.category,
      table.createdAt,
    ),
  ],
);

export const adminRoles = pgTable(
  "admin_roles",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: adminRoleEnum("role").notNull(),
    grantedByUserId: uuid("granted_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    grantedAt: timestamp("granted_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.userId, table.role] })],
);

export const adminAuditLog = pgTable(
  "admin_audit_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    action: varchar("action", { length: 100 }).notNull(),
    targetType: varchar("target_type", { length: 64 }).notNull(),
    targetId: varchar("target_id", { length: 120 }),
    reason: varchar("reason", { length: 500 }),
    beforeState: jsonb("before_state").$type<Record<string, unknown>>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>(),
    createdAt: createdAt(),
  },
  (table) => [
    index("admin_audit_actor_created_idx").on(
      table.actorUserId,
      table.createdAt,
    ),
    index("admin_audit_target_idx").on(table.targetType, table.targetId),
  ],
);

export const accountActivityLogs = pgTable(
  "account_activity_log",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    // Audit identifiers remain historical UUIDs even after an account is deleted.
    actorUserId: uuid("actor_user_id"),
    subjectUserId: uuid("subject_user_id"),
    action: varchar("action", { length: 100 }).notNull(),
    targetType: varchar("target_type", { length: 64 }),
    targetId: varchar("target_id", { length: 120 }),
    outcome: varchar("outcome", { length: 20 }).notNull().default("success"),
    source: varchar("source", { length: 80 }),
    beforeState: jsonb("before_state").$type<Record<string, unknown>>(),
    afterState: jsonb("after_state").$type<Record<string, unknown>>(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    createdAt: createdAt(),
  },
  (table) => [
    index("account_activity_subject_created_idx").on(
      table.subjectUserId,
      table.createdAt,
    ),
    index("account_activity_actor_created_idx").on(
      table.actorUserId,
      table.createdAt,
    ),
    index("account_activity_target_idx").on(
      table.targetType,
      table.targetId,
      table.createdAt,
    ),
  ],
);

export const authTokens = pgTable(
  "auth_tokens",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    tokenType: varchar("token_type", { length: 32 }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    consumedAt: timestamp("consumed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index("auth_tokens_user_type_idx").on(
      table.userId,
      table.tokenType,
      table.createdAt,
    ),
    index("auth_tokens_expiry_idx").on(table.expiresAt),
  ],
);

export const userSessions = pgTable(
  "user_sessions",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    tokenHash: varchar("token_hash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("last_seen_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    userAgent: varchar("user_agent", { length: 512 }),
    createdAt: createdAt(),
  },
  (table) => [
    index("user_sessions_user_idx").on(table.userId),
    index("user_sessions_expiry_idx").on(table.expiresAt),
  ],
);

export const appSettings = pgTable("app_settings", {
  key: varchar("key", { length: 96 }).primaryKey(),
  value: jsonb("value").$type<Record<string, unknown>>().notNull(),
  updatedByUserId: uuid("updated_by_user_id").references(() => users.id, {
    onDelete: "set null",
  }),
  updatedAt: updatedAt(),
});

export const siteUpdates = pgTable(
  "site_updates",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 160 }).notNull(),
    version: varchar("version", { length: 32 }),
    content: varchar("content", { length: 8000 }).notNull(),
    publishedAt: timestamp("published_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    isPublished: boolean("is_published").notNull().default(true),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("site_updates_published_idx").on(
      table.isPublished,
      table.publishedAt,
    ),
  ],
);

export const gameAnnouncements = pgTable(
  "game_announcements",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: varchar("title", { length: 120 }).notNull(),
    message: varchar("message", { length: 2_000 }).notNull(),
    subText: varchar("sub_text", { length: 1_000 }),
    isPublished: boolean("is_published").notNull().default(false),
    startsAt: timestamp("starts_at", { withTimezone: true }),
    endsAt: timestamp("ends_at", { withTimezone: true }),
    createdByUserId: uuid("created_by_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check(
      "game_announcements_title_nonempty",
      sql`length(trim(${table.title})) > 0`,
    ),
    check(
      "game_announcements_message_nonempty",
      sql`length(trim(${table.message})) > 0`,
    ),
    check(
      "game_announcements_valid_window",
      sql`${table.endsAt} IS NULL OR ${table.startsAt} IS NULL OR ${table.endsAt} > ${table.startsAt}`,
    ),
    index("game_announcements_published_window_idx").on(
      table.isPublished,
      table.startsAt,
      table.endsAt,
    ),
  ],
);

export const apiRateLimits = pgTable(
  "api_rate_limits",
  {
    keyHash: varchar("key_hash", { length: 64 }).primaryKey(),
    requestCount: integer("request_count").notNull().default(0),
    windowStartedAt: timestamp("window_started_at", {
      withTimezone: true,
    }).notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  },
  (table) => [index("api_rate_limits_expiry_idx").on(table.expiresAt)],
);


export const chatMessages = pgTable(
  "chat_messages",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    messageId: uuid("message_id").notNull().unique(),
    senderUserId: uuid("sender_user_id").references(() => users.id, {
      onDelete: "set null",
    }),
    senderMembershipNumber: bigint("sender_membership_number", { mode: "number" }),
    senderName: varchar("sender_name", { length: 24 }).notNull(),
    channel: varchar("channel", { length: 16 }).notNull(),
    roomId: varchar("room_id", { length: 80 }).notNull(),
    teamId: varchar("team_id", { length: 80 }),
    clanTag: varchar("clan_tag", { length: 16 }),
    message: varchar("message", { length: 600 }).notNull(),
    sentAt: timestamp("sent_at", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check(
      "chat_messages_channel_valid",
      sql`${table.channel} IN ('general', 'team', 'clan')`,
    ),
    index("chat_messages_sender_sent_idx").on(table.senderUserId, table.sentAt),
    index("chat_messages_room_channel_sent_idx").on(
      table.roomId,
      table.channel,
      table.sentAt,
    ),
  ],
);

export const reportGoldPenalties = pgTable(
  "report_gold_penalties",
  {
    reportId: uuid("report_id")
      .primaryKey()
      .references(() => reports.id, { onDelete: "restrict" }),
    targetUserId: uuid("target_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    ledgerId: uuid("ledger_id")
      .notNull()
      .unique()
      .references(() => walletLedger.id, { onDelete: "restrict" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    balanceBefore: bigint("balance_before", { mode: "number" }).notNull(),
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    reason: varchar("reason", { length: 500 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check("report_gold_penalties_amount_positive", sql`${table.amount} > 0`),
    check(
      "report_gold_penalties_balance_nonnegative",
      sql`${table.balanceBefore} >= 0 AND ${table.balanceAfter} >= 0 AND ${table.balanceAfter} = ${table.balanceBefore} - ${table.amount}`,
    ),
    index("report_gold_penalties_target_created_idx").on(
      table.targetUserId,
      table.createdAt,
    ),
  ],
);

export const reportGoldPenaltyRefunds = pgTable(
  "report_gold_penalty_refunds",
  {
    reportId: uuid("report_id")
      .primaryKey()
      .references(() => reportGoldPenalties.reportId, { onDelete: "restrict" }),
    targetUserId: uuid("target_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    actorUserId: uuid("actor_user_id")
      .notNull()
      .references(() => users.id, { onDelete: "restrict" }),
    ledgerId: uuid("ledger_id")
      .notNull()
      .unique()
      .references(() => walletLedger.id, { onDelete: "restrict" }),
    amount: bigint("amount", { mode: "number" }).notNull(),
    balanceBefore: bigint("balance_before", { mode: "number" }).notNull(),
    balanceAfter: bigint("balance_after", { mode: "number" }).notNull(),
    reason: varchar("reason", { length: 500 }).notNull(),
    createdAt: createdAt(),
  },
  (table) => [
    check("report_gold_penalty_refunds_amount_positive", sql`${table.amount} > 0`),
    check(
      "report_gold_penalty_refunds_balance_valid",
      sql`${table.balanceBefore} >= 0 AND ${table.balanceAfter} = ${table.balanceBefore} + ${table.amount}`,
    ),
    index("report_gold_penalty_refunds_target_created_idx").on(
      table.targetUserId,
      table.createdAt,
    ),
  ],
);

export const playerNotifications = pgTable(
  "player_notifications",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    type: varchar("type", { length: 48 }).notNull(),
    title: varchar("title", { length: 160 }).notNull(),
    message: varchar("message", { length: 1_000 }).notNull(),
    sourceRef: varchar("source_ref", { length: 160 }).notNull().unique(),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    shownAt: timestamp("shown_at", { withTimezone: true }),
    readAt: timestamp("read_at", { withTimezone: true }),
    closedAt: timestamp("closed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (table) => [
    index("player_notifications_user_created_idx").on(
      table.userId,
      table.createdAt,
    ),
  ],
);

export const adminLoginIpControls = pgTable(
  "admin_login_ip_controls",
  {
    ipAddress: varchar("ip_address", { length: 45 }).primaryKey(),
    failedAttempts: integer("failed_attempts").notNull().default(0),
    lockedUntil: timestamp("locked_until", { withTimezone: true }),
    bannedAt: timestamp("banned_at", { withTimezone: true }),
    lastFailedAt: timestamp("last_failed_at", { withTimezone: true }),
    lastAttemptedEmail: varchar("last_attempted_email", { length: 320 }),
    lastUserAgent: varchar("last_user_agent", { length: 300 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    check("admin_login_ip_controls_failed_attempts_nonnegative", sql`${table.failedAttempts} >= 0`),
    index("admin_login_ip_controls_locked_until_idx").on(table.lockedUntil),
    index("admin_login_ip_controls_banned_at_idx").on(table.bannedAt),
  ],
);
