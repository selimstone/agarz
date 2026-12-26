-- Private AGARZ application tables are accessed only through the trusted
-- Next.js server using DATABASE_URL. Supabase Data API roles receive no grants.
-- The only intentionally public table is site_demo_content (see migration 0014).
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    CREATE ROLE anon NOLOGIN;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    CREATE ROLE authenticated NOLOGIN;
  END IF;
END
$$;

DO $$
DECLARE
  table_name text;
  protected_tables text[] := ARRAY[
    'users',
    'player_profiles',
    'wallet_balances',
    'wallet_ledger',
    'gold_payments',
    'skins',
    'skin_purchases',
    'teams',
    'team_members',
    'clans',
    'clan_members',
    'matches',
    'match_frames',
    'player_records',
    'tournaments',
    'tournament_entrants',
    'tournament_games',
    'bans',
    'reports',
    'admin_roles',
    'admin_audit_log',
    'auth_tokens',
    'user_sessions',
    'app_settings',
    'api_rate_limits'
  ];
BEGIN
  FOREACH table_name IN ARRAY protected_tables LOOP
    IF to_regclass(format('public.%I', table_name)) IS NOT NULL THEN
      EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', table_name);
      EXECUTE format('REVOKE ALL PRIVILEGES ON TABLE public.%I FROM anon, authenticated', table_name);
    END IF;
  END LOOP;
END
$$;

-- The public demo feed remains read-only and isolated from production records.
REVOKE INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER
  ON TABLE public.site_demo_content FROM anon, authenticated;
GRANT SELECT ON TABLE public.site_demo_content TO anon, authenticated;
