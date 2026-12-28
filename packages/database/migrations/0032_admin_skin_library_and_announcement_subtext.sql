BEGIN;

ALTER TABLE public.skins
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true;

ALTER TABLE public.game_announcements
  ADD COLUMN IF NOT EXISTS sub_text varchar(1000);

CREATE INDEX IF NOT EXISTS skins_active_public_idx
  ON public.skins (is_active, visibility, moderation_status);

COMMIT;
