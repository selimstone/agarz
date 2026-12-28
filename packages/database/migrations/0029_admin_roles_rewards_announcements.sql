BEGIN;

-- Remove legacy Auditor grants while retaining all other administrator assignments.
DELETE FROM public.admin_roles WHERE role::text = 'auditor';

-- Replace the enum rather than leaving an unused Auditor label behind.
ALTER TYPE public.admin_role RENAME TO admin_role_with_auditor;
CREATE TYPE public.admin_role AS ENUM (
  'owner',
  'administrator',
  'moderator',
  'support'
);
ALTER TABLE public.admin_roles
  ALTER COLUMN role TYPE public.admin_role
  USING role::text::public.admin_role;
DROP TYPE public.admin_role_with_auditor;

-- A unique match_id makes the Gold payout idempotent under retries/races.
CREATE TABLE IF NOT EXISTS public.match_rewards (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL UNIQUE
    REFERENCES public.matches(id) ON DELETE CASCADE,
  winner_user_id uuid NOT NULL
    REFERENCES public.users(id) ON DELETE RESTRICT,
  amount_gold bigint NOT NULL CHECK (amount_gold > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS match_rewards_winner_created_idx
  ON public.match_rewards (winner_user_id, created_at DESC);
ALTER TABLE public.match_rewards ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.match_rewards FROM PUBLIC;

CREATE TABLE IF NOT EXISTS public.game_announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title varchar(120) NOT NULL CHECK (length(trim(title)) > 0),
  message varchar(2000) NOT NULL CHECK (length(trim(message)) > 0),
  is_published boolean NOT NULL DEFAULT false,
  starts_at timestamptz,
  ends_at timestamptz,
  created_by_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT game_announcements_valid_window CHECK (
    ends_at IS NULL OR starts_at IS NULL OR ends_at > starts_at
  )
);
CREATE INDEX IF NOT EXISTS game_announcements_published_window_idx
  ON public.game_announcements (is_published, starts_at, ends_at);
ALTER TABLE public.game_announcements ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.game_announcements FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.match_rewards FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE public.game_announcements FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.match_rewards FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.game_announcements FROM authenticated';
  END IF;
END
$roles$;

-- Seed the reward shown in the FFA HUD without overwriting the existing room configuration.
UPDATE public.app_settings AS setting
SET value = jsonb_set(
  setting.value,
  '{rooms}',
  (
    SELECT jsonb_object_agg(
      room_key,
      CASE
        WHEN jsonb_typeof(room_value) = 'object'
          THEN room_value || jsonb_build_object('winnerRewardGold', 50000)
        ELSE room_value
      END
    )
    FROM jsonb_each(COALESCE(setting.value->'rooms', '{}'::jsonb))
      AS rooms(room_key, room_value)
  ),
  true
),
updated_at = now()
WHERE setting.key = 'game_system'
  AND jsonb_typeof(setting.value->'rooms') = 'object';

COMMIT;
