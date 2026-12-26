# AGARZ Supabase database

AGARZ's website API and game server share one PostgreSQL schema through the
`@agarz/database` package. Do not create game-server copies of account,
profile, wallet, match, or player-record tables.

## Runtime connection

- `DATABASE_URL` is the server-only PostgreSQL connection string used by the
  web server and the long-running game server.
- For an IPv4-only host, use the Supabase **Session Pooler** connection (port
  `5432`). A direct connection is also suitable when the runtime supports
  IPv6.
- Include `sslmode=require` in the connection string.
- `DATABASE_POOL_SIZE` defaults to `5` per process and can be adjusted
  conservatively for the project's connection budget.
- The game server uses `postgres` + Drizzle with prepared statements disabled.
  Never expose `DATABASE_URL` through a `NEXT_PUBLIC_*` variable or commit
  actual credentials.

## Migrations

- `DIRECT_URL` is preferred by Drizzle Kit for schema migration operations.
  Use the direct Supabase connection where available; otherwise use the
  Session Pooler connection.
- The checked-in SQL migration chain `0001`–`0013` defines the shared
  account, player profile, Gold wallet/ledger, skins, teams, clans, match,
  player record, replay frame, and tournament schema.
- The FFA server reads/writes these shared tables; it does not own duplicate
  copies of them.
- Website-only migrations `0014_site_demo_content.sql` and
  `0015_supabase_rls_hardening.sql` are maintained on the website branch.
  Coordinate their integration with the website developer before applying
  them or changing their contents.

## Supabase security boundary

The game server and web API use a trusted server-side PostgreSQL connection.
Browser clients must not receive this connection string. Public Data API access
must be restricted with RLS and least-privilege grants. Do not enable RLS on
application tables without confirming that every required server-side access
path uses a privileged server role and that intended client policies are
defined.

## Current integration contract

- `public.users` is the AGARZ application account table used by the existing
  AGARZ account/session code. It is distinct from Supabase's `auth.users`.
- `player_profiles.user_id`, `wallet_balances.user_id`, and
  `wallet_ledger.user_id` reference `public.users.id`.
- `matches` is the parent record for `player_records` and `match_frames`.
- Gold balance changes must remain transactional and create a matching
  `wallet_ledger` entry.
