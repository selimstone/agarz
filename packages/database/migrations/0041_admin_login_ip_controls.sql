BEGIN;

CREATE TABLE IF NOT EXISTS public.admin_login_ip_controls (
  ip_address varchar(45) PRIMARY KEY,
  failed_attempts integer NOT NULL DEFAULT 0
    CHECK (failed_attempts >= 0),
  locked_until timestamptz,
  banned_at timestamptz,
  last_failed_at timestamptz,
  last_attempted_email varchar(320),
  last_user_agent varchar(300),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS admin_login_ip_controls_locked_until_idx
  ON public.admin_login_ip_controls (locked_until)
  WHERE locked_until IS NOT NULL;
CREATE INDEX IF NOT EXISTS admin_login_ip_controls_banned_at_idx
  ON public.admin_login_ip_controls (banned_at)
  WHERE banned_at IS NOT NULL;

ALTER TABLE public.admin_login_ip_controls ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE public.admin_login_ip_controls FROM PUBLIC;
DO $roles$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.admin_login_ip_controls FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON TABLE public.admin_login_ip_controls FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'GRANT ALL ON TABLE public.admin_login_ip_controls TO service_role';
  END IF;
END
$roles$;

COMMIT;
