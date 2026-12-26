BEGIN;

-- Stable, human-friendly clan numbers are additive. Keep the UUID primary key
-- intact so existing foreign keys and old profile links remain valid.
CREATE SEQUENCE IF NOT EXISTS public.clans_clan_number_seq;
ALTER TABLE public.clans
  ADD COLUMN IF NOT EXISTS clan_number bigint,
  ADD COLUMN IF NOT EXISTS image_url varchar(2048);

WITH numbered_clans AS (
  SELECT id, nextval('public.clans_clan_number_seq') AS clan_number
  FROM public.clans
  WHERE clan_number IS NULL
  ORDER BY created_at, id
)
UPDATE public.clans AS clans
SET clan_number = numbered_clans.clan_number
FROM numbered_clans
WHERE clans.id = numbered_clans.id;

SELECT setval(
  'public.clans_clan_number_seq',
  GREATEST(COALESCE((SELECT MAX(clan_number) FROM public.clans), 0), 1),
  COALESCE((SELECT MAX(clan_number) FROM public.clans), 0) > 0
);

ALTER TABLE public.clans
  ALTER COLUMN clan_number SET DEFAULT nextval('public.clans_clan_number_seq'),
  ALTER COLUMN clan_number SET NOT NULL;

ALTER SEQUENCE public.clans_clan_number_seq OWNED BY public.clans.clan_number;
CREATE UNIQUE INDEX IF NOT EXISTS clans_clan_number_uidx
  ON public.clans (clan_number);

-- Temporary accounts are ordinary accounts with an explicit expiry marker.
-- Existing users remain permanent because both defaults are safe.
ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_temporary boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS temporary_expires_at timestamptz;

ALTER TABLE public.users
  ADD CONSTRAINT users_temporary_expiry_check
  CHECK (
    (is_temporary = false AND temporary_expires_at IS NULL)
    OR (is_temporary = true AND temporary_expires_at IS NOT NULL)
  );

CREATE INDEX IF NOT EXISTS users_temporary_expiry_idx
  ON public.users (temporary_expires_at)
  WHERE is_temporary = true;

-- Append-only account activity trail. User and admin visibility is enforced by
-- application authorization; direct client Data API access is revoked.
CREATE TABLE IF NOT EXISTS public.account_activity_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  subject_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  action varchar(100) NOT NULL,
  target_type varchar(64),
  target_id varchar(120),
  outcome varchar(20) NOT NULL DEFAULT 'success',
  source varchar(80),
  before_state jsonb,
  after_state jsonb,
  metadata jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT account_activity_log_outcome_check
    CHECK (outcome IN ('success', 'failed'))
);

CREATE INDEX IF NOT EXISTS account_activity_subject_created_idx
  ON public.account_activity_log (subject_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS account_activity_actor_created_idx
  ON public.account_activity_log (actor_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS account_activity_target_idx
  ON public.account_activity_log (target_type, target_id, created_at DESC);

ALTER TABLE public.account_activity_log ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.account_activity_log FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.account_activity_log FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.account_activity_log FROM authenticated';
  END IF;
END
$roles$;

-- Preserve audit evidence even from privileged application code that only
-- needs INSERT/SELECT. No user or admin API should edit or remove these rows.
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA private FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON SCHEMA private FROM authenticated';
  END IF;
END
$roles$;

CREATE OR REPLACE FUNCTION private.prevent_account_activity_log_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $function$
BEGIN
  RAISE EXCEPTION 'account_activity_log is append-only';
END;
$function$;

REVOKE ALL ON FUNCTION private.prevent_account_activity_log_mutation()
  FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION private.prevent_account_activity_log_mutation() FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON FUNCTION private.prevent_account_activity_log_mutation() FROM authenticated';
  END IF;
END
$roles$;

DROP TRIGGER IF EXISTS account_activity_log_append_only
  ON public.account_activity_log;
CREATE TRIGGER account_activity_log_append_only
  BEFORE UPDATE OR DELETE ON public.account_activity_log
  FOR EACH ROW
  EXECUTE FUNCTION private.prevent_account_activity_log_mutation();

-- Private uploads are mediated by authenticated server routes which check
-- application ownership before using the server-only Supabase secret key.
-- Never make this bucket public and do not grant broad client policies.
DO $storage$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    EXECUTE $insert$
      INSERT INTO storage.buckets (
        id, name, public, file_size_limit, allowed_mime_types
      )
      VALUES (
        'clan-media',
        'clan-media',
        false,
        5242880,
        ARRAY['image/jpeg', 'image/png', 'image/webp']
      )
      ON CONFLICT (id) DO UPDATE SET
        public = false,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types
    $insert$;
  END IF;
END
$storage$;

COMMIT;
