BEGIN;

-- Clan tags accept 1–12 uppercase ASCII letters or digits. The previous
-- numeric-only length check rejected valid mixed/alphanumeric tags such as 3123.
ALTER TABLE public.clans
  DROP CONSTRAINT IF EXISTS clans_tag_numeric_length_check;

ALTER TABLE public.clans
  ADD CONSTRAINT clans_tag_numeric_length_check
  CHECK (
    char_length(tag) BETWEEN 1 AND 12
    AND tag ~ '^[A-Z0-9]+$'
  );

COMMIT;
