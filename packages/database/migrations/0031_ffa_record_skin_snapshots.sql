BEGIN;

ALTER TABLE public.player_records
  ADD COLUMN IF NOT EXISTS skin_image_url varchar(2048),
  ADD COLUMN IF NOT EXISTS skin_is_public boolean NOT NULL DEFAULT false;

COMMIT;
