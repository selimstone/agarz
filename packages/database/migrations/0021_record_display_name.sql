BEGIN;

ALTER TABLE public.player_profiles
  ADD COLUMN IF NOT EXISTS record_display_name varchar(24);

UPDATE public.player_profiles
SET record_display_name = public_name
WHERE record_display_name IS NULL;

ALTER TABLE public.player_profiles
  ALTER COLUMN record_display_name SET DEFAULT 'Oyuncu',
  ALTER COLUMN record_display_name SET NOT NULL;

COMMIT;
