BEGIN;

ALTER TABLE public.player_profiles
  ADD COLUMN IF NOT EXISTS record_display_name_customized boolean NOT NULL DEFAULT false;

-- Existing values that differ from the account's public name were explicitly customized.
UPDATE public.player_profiles
SET record_display_name_customized = (record_display_name <> public_name);

COMMIT;
