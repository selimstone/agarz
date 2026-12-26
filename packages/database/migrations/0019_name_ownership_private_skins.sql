BEGIN;

CREATE TABLE IF NOT EXISTS public.name_ownerships (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name varchar(24) NOT NULL,
  name_key varchar(24) NOT NULL,
  owner_user_id uuid REFERENCES public.users(id) ON DELETE CASCADE,
  reserved boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT name_ownerships_owner_reserved_check
    CHECK ((reserved = true AND owner_user_id IS NULL) OR (reserved = false AND owner_user_id IS NOT NULL))
);

CREATE UNIQUE INDEX IF NOT EXISTS name_ownerships_name_key_uidx ON public.name_ownerships(name_key);
CREATE INDEX IF NOT EXISTS name_ownerships_owner_idx ON public.name_ownerships(owner_user_id);

INSERT INTO public.name_ownerships (name, name_key, owner_user_id, reserved)
SELECT public_name, lower(public_name), user_id, false
FROM public.player_profiles
ON CONFLICT (name_key) DO NOTHING;

INSERT INTO public.name_ownerships (name, name_key, owner_user_id, reserved)
VALUES ('Guest', 'guest', NULL, true)
ON CONFLICT (name_key) DO UPDATE SET name='Guest', owner_user_id=NULL, reserved=true;

ALTER TABLE public.name_ownerships ENABLE ROW LEVEL SECURITY;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.name_ownerships FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.name_ownerships FROM authenticated';
  END IF;
END
$roles$;

DO $storage$
BEGIN
  IF to_regclass('storage.buckets') IS NOT NULL THEN
    EXECUTE $insert$
      INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
      VALUES ('private-skins', 'private-skins', false, 5242880, ARRAY['image/jpeg','image/png','image/webp'])
      ON CONFLICT (id) DO UPDATE SET
        public = false,
        file_size_limit = EXCLUDED.file_size_limit,
        allowed_mime_types = EXCLUDED.allowed_mime_types
    $insert$;
  END IF;
END
$storage$;

COMMIT;
