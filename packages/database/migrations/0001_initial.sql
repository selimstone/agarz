BEGIN;

CREATE TYPE user_status AS ENUM ('active', 'suspended', 'deleted');
CREATE TYPE wallet_currency AS ENUM ('gold', 'bonus_gold');
CREATE TYPE wallet_entry_type AS ENUM ('credit', 'debit', 'transfer', 'adjustment');
CREATE TYPE skin_visibility AS ENUM ('private', 'public');
CREATE TYPE moderation_status AS ENUM ('pending', 'approved', 'rejected');
CREATE TYPE clan_role AS ENUM ('leader', 'officer', 'member');
CREATE TYPE report_status AS ENUM ('open', 'reviewing', 'resolved', 'dismissed');
CREATE TYPE admin_role AS ENUM ('owner', 'administrator', 'moderator', 'support', 'auditor');

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email varchar(320),
  password_hash varchar(255),
  status user_status NOT NULL DEFAULT 'active',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT users_email_unique UNIQUE (email)
);

CREATE TABLE player_profiles (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  public_name varchar(24) NOT NULL,
  bio varchar(500),
  avatar_url varchar(2048),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT player_profiles_public_name_unique UNIQUE (public_name)
);

CREATE TABLE wallet_balances (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  gold bigint NOT NULL DEFAULT 0,
  bonus_gold bigint NOT NULL DEFAULT 0,
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_gold_nonnegative CHECK (gold >= 0),
  CONSTRAINT wallet_bonus_gold_nonnegative CHECK (bonus_gold >= 0)
);

CREATE TABLE wallet_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  currency wallet_currency NOT NULL,
  entry_type wallet_entry_type NOT NULL,
  amount bigint NOT NULL,
  balance_after bigint NOT NULL,
  reason varchar(240) NOT NULL,
  reference_id varchar(120),
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT wallet_ledger_amount_positive CHECK (amount > 0),
  CONSTRAINT wallet_ledger_balance_nonnegative CHECK (balance_after >= 0)
);
CREATE INDEX wallet_ledger_user_created_idx ON wallet_ledger(user_id, created_at);

CREATE TABLE skins (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name varchar(48) NOT NULL,
  image_url varchar(2048) NOT NULL,
  visibility skin_visibility NOT NULL DEFAULT 'private',
  moderation_status moderation_status NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX skins_owner_created_idx ON skins(owner_user_id, created_at);

CREATE TABLE clans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(48) NOT NULL,
  tag varchar(12) NOT NULL,
  owner_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT clans_tag_unique UNIQUE (tag)
);

CREATE TABLE clan_members (
  clan_id uuid NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role clan_role NOT NULL DEFAULT 'member',
  joined_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT clan_members_pk PRIMARY KEY (clan_id, user_id)
);
CREATE INDEX clan_members_user_idx ON clan_members(user_id);

CREATE TABLE matches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  room_id varchar(32) NOT NULL,
  started_at timestamptz NOT NULL,
  ended_at timestamptz,
  winner_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  result jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE INDEX matches_room_started_idx ON matches(room_id, started_at);

CREATE TABLE player_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES matches(id) ON DELETE CASCADE,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  player_name varchar(24) NOT NULL,
  room_id varchar(32) NOT NULL,
  score bigint NOT NULL,
  rank integer NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX player_records_user_score_idx ON player_records(user_id, score);
CREATE INDEX player_records_room_created_idx ON player_records(room_id, created_at);

CREATE TABLE bans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reason varchar(500) NOT NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX bans_user_active_idx ON bans(user_id, revoked_at, expires_at);

CREATE TABLE reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  target_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  category varchar(48) NOT NULL,
  details varchar(2000) NOT NULL,
  status report_status NOT NULL DEFAULT 'open',
  resolved_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX reports_status_created_idx ON reports(status, created_at);

CREATE TABLE admin_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role admin_role NOT NULL,
  granted_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  granted_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT admin_roles_pk PRIMARY KEY (user_id, role)
);

CREATE TABLE admin_audit_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  action varchar(100) NOT NULL,
  target_type varchar(64) NOT NULL,
  target_id varchar(120),
  reason varchar(500),
  before_state jsonb,
  after_state jsonb,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX admin_audit_actor_created_idx ON admin_audit_log(actor_user_id, created_at);
CREATE INDEX admin_audit_target_idx ON admin_audit_log(target_type, target_id);

CREATE TABLE user_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash varchar(64) NOT NULL,
  expires_at timestamptz NOT NULL,
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  user_agent varchar(512),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_sessions_token_hash_unique UNIQUE (token_hash)
);
CREATE INDEX user_sessions_user_idx ON user_sessions(user_id);
CREATE INDEX user_sessions_expiry_idx ON user_sessions(expires_at);

CREATE TABLE api_rate_limits (
  key_hash varchar(64) PRIMARY KEY,
  request_count integer NOT NULL DEFAULT 0,
  window_started_at timestamptz NOT NULL,
  expires_at timestamptz NOT NULL
);
CREATE INDEX api_rate_limits_expiry_idx ON api_rate_limits(expires_at);

COMMIT;
