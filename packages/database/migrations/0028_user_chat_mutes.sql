BEGIN;

CREATE TABLE IF NOT EXISTS public.chat_mutes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  actor_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE RESTRICT,
  reason varchar(500) NOT NULL,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT chat_mutes_reason_check CHECK (length(trim(reason)) >= 5),
  CONSTRAINT chat_mutes_expiry_check CHECK (
    expires_at IS NULL OR expires_at > created_at
  )
);

CREATE INDEX IF NOT EXISTS chat_mutes_user_active_idx
  ON public.chat_mutes (user_id, revoked_at, expires_at);
CREATE INDEX IF NOT EXISTS chat_mutes_actor_created_idx
  ON public.chat_mutes (actor_user_id, created_at DESC);

ALTER TABLE public.chat_mutes ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.chat_mutes FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.chat_mutes FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.chat_mutes FROM authenticated';
  END IF;
END
$roles$;

COMMIT;
