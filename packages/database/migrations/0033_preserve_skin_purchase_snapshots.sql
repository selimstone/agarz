BEGIN;

ALTER TABLE public.skin_purchases
  ADD COLUMN IF NOT EXISTS skin_name_snapshot varchar(48),
  ADD COLUMN IF NOT EXISTS image_url_snapshot varchar(2048);

UPDATE public.skin_purchases AS purchase
SET
  skin_name_snapshot = COALESCE(purchase.skin_name_snapshot, skin.name),
  image_url_snapshot = COALESCE(purchase.image_url_snapshot, skin.image_url)
FROM public.skins AS skin
WHERE purchase.skin_id = skin.id;

ALTER TABLE public.skin_purchases
  ALTER COLUMN skin_id DROP NOT NULL;

DO $skin_purchase_fk$
DECLARE
  fk_name text;
BEGIN
  FOR fk_name IN
    SELECT constraint_row.conname
    FROM pg_constraint AS constraint_row
    WHERE constraint_row.conrelid = 'public.skin_purchases'::regclass
      AND constraint_row.contype = 'f'
      AND constraint_row.confrelid = 'public.skins'::regclass
  LOOP
    EXECUTE format(
      'ALTER TABLE public.skin_purchases DROP CONSTRAINT %I',
      fk_name
    );
  END LOOP;

  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conrelid = 'public.skin_purchases'::regclass
      AND conname = 'skin_purchases_skin_id_skins_id_fk'
  ) THEN
    ALTER TABLE public.skin_purchases
      ADD CONSTRAINT skin_purchases_skin_id_skins_id_fk
      FOREIGN KEY (skin_id)
      REFERENCES public.skins(id)
      ON DELETE SET NULL;
  END IF;
END
$skin_purchase_fk$;

COMMIT;
