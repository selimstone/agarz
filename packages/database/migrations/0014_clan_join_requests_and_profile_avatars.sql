-- Private profile avatars and clan join workflow.
CREATE TABLE IF NOT EXISTS clan_join_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id uuid NOT NULL REFERENCES clans(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status varchar(16) NOT NULL DEFAULT 'pending'
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled')),
  requested_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  decided_by_user_id uuid REFERENCES users(id) ON DELETE SET NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS clan_join_requests_pending_unique
  ON clan_join_requests(clan_id, user_id) WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS clan_join_requests_clan_status_idx
  ON clan_join_requests(clan_id, status, requested_at);
CREATE INDEX IF NOT EXISTS clan_join_requests_user_status_idx
  ON clan_join_requests(user_id, status, requested_at);

ALTER TABLE clan_join_requests ENABLE ROW LEVEL SECURITY;

-- Supabase roles are present in hosted projects. The guards also let the
-- migration validate in a vanilla PostgreSQL CI container.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.clan_join_requests FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.clan_join_requests FROM authenticated';
  END IF;
END $$;

-- Preserve legacy tags, but validate all newly created or updated tags.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'clans_numeric_tag_1_3_check'
      AND conrelid = 'public.clans'::regclass
  ) THEN
    ALTER TABLE public.clans
      ADD CONSTRAINT clans_numeric_tag_1_3_check
      CHECK (tag ~ '^[0-9]{1,3}$') NOT VALID;
  END IF;
END $$;

-- Supabase Storage exists in hosted Supabase. Keep this migration compatible
-- with the isolated vanilla PostgreSQL service used by CI.
DO $$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    VALUES (
      'player-avatars',
      'player-avatars',
      false,
      5242880,
      ARRAY['image/jpeg', 'image/png', 'image/webp']
    )
    ON CONFLICT (id) DO UPDATE
    SET public = false,
        file_size_limit = 5242880,
        allowed_mime_types = ARRAY['image/jpeg', 'image/png', 'image/webp'];
  END IF;
END $$;
