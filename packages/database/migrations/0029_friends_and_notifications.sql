BEGIN;

CREATE TABLE IF NOT EXISTS public.friend_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  recipient_user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status varchar(16) NOT NULL DEFAULT 'pending',
  created_at timestamptz NOT NULL DEFAULT now(),
  responded_at timestamptz,
  CONSTRAINT friend_requests_not_self CHECK (requester_user_id <> recipient_user_id),
  CONSTRAINT friend_requests_status_valid CHECK (status IN ('pending', 'accepted', 'rejected'))
);

-- Only one relationship row can exist for an unordered pair, regardless of
-- which person initiated the request. Rejected rows can be re-opened safely.
CREATE UNIQUE INDEX IF NOT EXISTS friend_requests_pair_uidx
  ON public.friend_requests (
    LEAST(requester_user_id, recipient_user_id),
    GREATEST(requester_user_id, recipient_user_id)
  );
CREATE INDEX IF NOT EXISTS friend_requests_recipient_status_created_idx
  ON public.friend_requests (recipient_user_id, status, created_at DESC);
CREATE INDEX IF NOT EXISTS friend_requests_requester_status_created_idx
  ON public.friend_requests (requester_user_id, status, created_at DESC);

CREATE TABLE IF NOT EXISTS public.user_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  kind varchar(32) NOT NULL,
  title varchar(120) NOT NULL,
  body varchar(500) NOT NULL,
  href varchar(512),
  data jsonb NOT NULL DEFAULT '{}'::jsonb,
  read_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_notifications_kind_valid CHECK (
    kind IN (
      'friend_request',
      'friend_accepted',
      'friend_removed',
      'clan_invitation',
      'clan_invitation_accepted',
      'system',
      'event'
    )
  )
);
CREATE INDEX IF NOT EXISTS user_notifications_user_created_idx
  ON public.user_notifications (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS user_notifications_user_unread_idx
  ON public.user_notifications (user_id, read_at, created_at DESC);

ALTER TABLE public.friend_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_notifications ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.friend_requests FROM PUBLIC;
REVOKE ALL ON TABLE public.user_notifications FROM PUBLIC;

DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.friend_requests FROM anon';
    EXECUTE 'REVOKE ALL ON TABLE public.user_notifications FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.friend_requests FROM authenticated';
    EXECUTE 'REVOKE ALL ON TABLE public.user_notifications FROM authenticated';
  END IF;
END
$roles$;

COMMIT;
