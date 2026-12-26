BEGIN;

ALTER TABLE public.player_records
  ADD COLUMN IF NOT EXISTS record_title varchar(48) NOT NULL DEFAULT 'Rekor';

-- Preserve every existing record's legacy title while making future titles
-- independent per player_records row.
UPDATE public.player_records AS records
SET record_title = COALESCE(
  NULLIF(BTRIM(profiles.record_display_name), ''),
  'Rekor'
)
FROM public.player_profiles AS profiles
WHERE records.user_id = profiles.user_id
  AND records.record_title = 'Rekor';

ALTER TABLE public.skins
  ADD COLUMN IF NOT EXISTS source varchar(24) NOT NULL DEFAULT 'user_upload';

DO $constraints$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.skins'::regclass
      AND conname = 'skins_source_valid'
  ) THEN
    ALTER TABLE public.skins
      ADD CONSTRAINT skins_source_valid
      CHECK (source IN ('user_upload', 'admin_catalog'));
  END IF;
END
$constraints$;

CREATE INDEX IF NOT EXISTS skins_source_status_visibility_idx
  ON public.skins (source, moderation_status, visibility);

COMMIT;
