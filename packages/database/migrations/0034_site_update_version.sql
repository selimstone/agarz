BEGIN;

ALTER TABLE public.site_updates
  ADD COLUMN IF NOT EXISTS version varchar(32);

COMMIT;
