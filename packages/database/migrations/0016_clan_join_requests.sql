BEGIN;

ALTER TABLE clans
  ADD CONSTRAINT clans_tag_numeric_length_check
  CHECK (tag ~ '^[0-9]{1,3}$') NOT VALID;

CREATE TABLE IF NOT EXISTS clan_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id uuid NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status varchar(16) NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CONSTRAINT clan_join_requests_status_check
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled'))
);

CREATE UNIQUE INDEX IF NOT EXISTS clan_join_requests_pending_unique_idx
  ON clan_join_requests(clan_id, user_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS clan_join_requests_user_idx
  ON clan_join_requests(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS clan_join_requests_clan_status_idx
  ON clan_join_requests(clan_id, status, created_at DESC);

COMMIT;
