BEGIN;

CREATE TABLE IF NOT EXISTS public.game_score_adjustments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_id uuid NOT NULL REFERENCES public.matches(id) ON DELETE CASCADE,
  room_id varchar(32) NOT NULL,
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  score_delta bigint NOT NULL CHECK (score_delta > 0),
  reason varchar(240) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS game_score_adjustments_match_user_idx
  ON public.game_score_adjustments (match_id, user_id);
CREATE INDEX IF NOT EXISTS game_score_adjustments_room_created_idx
  ON public.game_score_adjustments (room_id, created_at DESC);

ALTER TABLE public.game_score_adjustments ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.game_score_adjustments FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.game_score_adjustments FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.game_score_adjustments FROM authenticated';
  END IF;
END
$roles$;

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
