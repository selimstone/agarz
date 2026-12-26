BEGIN;

ALTER TABLE public.clan_join_requests
  ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.clan_join_requests
  FROM anon, authenticated;

COMMIT;
