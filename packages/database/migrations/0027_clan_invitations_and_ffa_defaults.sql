BEGIN;

CREATE TABLE IF NOT EXISTS public.clan_invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clan_id uuid NOT NULL REFERENCES public.clans(id) ON DELETE CASCADE,
  invited_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  invited_by_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  status varchar(16) NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT clan_invitations_status_valid
    CHECK (status IN ('pending', 'accepted', 'rejected', 'cancelled'))
);

CREATE UNIQUE INDEX IF NOT EXISTS clan_invitations_pending_unique_idx
  ON public.clan_invitations (clan_id, invited_user_id)
  WHERE status = 'pending';
CREATE INDEX IF NOT EXISTS clan_invitations_user_status_idx
  ON public.clan_invitations (invited_user_id, status, created_at);
CREATE INDEX IF NOT EXISTS clan_invitations_clan_status_idx
  ON public.clan_invitations (clan_id, status, created_at);

ALTER TABLE public.clan_invitations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.clan_invitations FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.clan_invitations FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.clan_invitations FROM authenticated';
  END IF;
END
$roles$;

-- Seed durable room configuration exactly once. An admin can subsequently
-- change any field from /admin/system without these defaults overwriting it.
INSERT INTO public.app_settings (key, value)
VALUES (
  'game_system',
  jsonb_build_object(
    'rooms',
    jsonb_build_object(
      'ffa-1', jsonb_build_object(
        'enabled', true, 'durationMinutes', 30, 'maxPlayers', 100,
        'startingMass', 30, 'foodTargetCount', 1450, 'virusTargetCount', 42,
        'goldBoostSmallCost', 10, 'goldBoostSmallMass', 50,
        'goldBoostLargeCost', 100, 'goldBoostLargeMass', 250
      ),
      'ffa-2', jsonb_build_object(
        'enabled', true, 'durationMinutes', 30, 'maxPlayers', 100,
        'startingMass', 30, 'foodTargetCount', 1450, 'virusTargetCount', 42,
        'goldBoostSmallCost', 10, 'goldBoostSmallMass', 50,
        'goldBoostLargeCost', 100, 'goldBoostLargeMass', 250
      ),
      'ffa-3', jsonb_build_object(
        'enabled', true, 'durationMinutes', 10, 'maxPlayers', 100,
        'startingMass', 30, 'foodTargetCount', 1450, 'virusTargetCount', 42,
        'goldBoostSmallCost', 10, 'goldBoostSmallMass', 50,
        'goldBoostLargeCost', 100, 'goldBoostLargeMass', 250
      ),
      'ffa-4', jsonb_build_object(
        'enabled', true, 'durationMinutes', 10, 'maxPlayers', 100,
        'startingMass', 30, 'foodTargetCount', 1450, 'virusTargetCount', 42,
        'goldBoostSmallCost', 10, 'goldBoostSmallMass', 50,
        'goldBoostLargeCost', 100, 'goldBoostLargeMass', 250
      ),
      'ffa-5', jsonb_build_object(
        'enabled', true, 'durationMinutes', 10, 'maxPlayers', 100,
        'startingMass', 30, 'foodTargetCount', 1450, 'virusTargetCount', 42,
        'goldBoostSmallCost', 10, 'goldBoostSmallMass', 50,
        'goldBoostLargeCost', 100, 'goldBoostLargeMass', 250
      )
    )
  )
)
ON CONFLICT (key) DO NOTHING;

COMMIT;
