BEGIN;

ALTER TABLE player_profiles
  ADD COLUMN IF NOT EXISTS equipped_skin_id uuid;

COMMIT;
