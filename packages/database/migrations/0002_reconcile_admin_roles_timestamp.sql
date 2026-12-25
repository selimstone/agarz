-- Reconcile legacy admin_roles timestamp naming without deleting any data.
-- Fresh databases already have granted_at from 0001_initial.sql; this is a no-op there.
DO $$
BEGIN
  IF to_regclass('public.admin_roles') IS NULL THEN
    RAISE EXCEPTION 'admin_roles table is missing; apply 0001_initial.sql first';
  END IF;

  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'admin_roles' AND column_name = 'created_at'
  ) AND NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'admin_roles' AND column_name = 'granted_at'
  ) THEN
    ALTER TABLE public.admin_roles RENAME COLUMN created_at TO granted_at;
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public' AND table_name = 'admin_roles' AND column_name = 'granted_at'
  ) THEN
    ALTER TABLE public.admin_roles
      ADD COLUMN granted_at timestamptz NOT NULL DEFAULT now();
  ELSE
    ALTER TABLE public.admin_roles
      ALTER COLUMN granted_at SET DEFAULT now();
    UPDATE public.admin_roles SET granted_at = now() WHERE granted_at IS NULL;
    ALTER TABLE public.admin_roles ALTER COLUMN granted_at SET NOT NULL;
  END IF;
END $$;
