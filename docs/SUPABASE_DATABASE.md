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
- The checked-in SQL migrations `0001`–`0013` and `0016`–`0031`
  define the account, player profile, Gold wallet/ledger, skins, teams, clans,
  match, player record, replay frame, tournament, Storage, activity and FFA
  management schema. Migration sequence numbers are unique and applied in
  filename order.
- `0029_friends_and_notifications.sql` adds persistent friend requests and
  per-user notifications, including ownership indexes and RLS/revoked direct
  browser-role grants. Apply this migration to the target database before
  enabling the new /friends and /notifications routes there.
- `0030_user_preferences.sql` adds per-account game and appearance preferences.
  The API merges only validated fields and does not expose direct browser table
  access. Apply this migration before enabling persistent preferences there.
- `0031_direct_messages.sql` adds persistent friend-to-friend private messages,
  unread indexes and a restricted server-only access boundary. The API permits
  conversations only between accepted friends; apply this migration before
  enabling /messages on the target database.
- The FFA server reads/writes these shared tables; it does not own duplicate
  copies of them.
- `0014_site_demo_content.sql` and `0015_supabase_rls_hardening.sql` from
  the website development branch were applied to the shared Supabase project
  `tpjihpbygaflrpopuesd` on 2026-12-26, after migrations `0001`–`0013`.
- Migration `0014` created the isolated `site_demo_content` feed with 39
  synthetic rows; it did not insert records into real users, clans, matches,
  wallets, or player records.
- Migration `0015` enabled RLS on all 25 private AGARZ tables and revoked
  direct `anon` / `authenticated` table grants. The demo feed remains
  read-only for those roles.

## Supabase security boundary

The game server and web API use a trusted server-side PostgreSQL connection.
Browser clients must not receive this connection string. Public Data API access is restricted with RLS and least-privilege grants.
The verified Supabase `postgres` role has `BYPASSRLS`; the web API and game
server must use the trusted server-side `DATABASE_URL` connection. The 25
private application tables have no direct `anon` / `authenticated` table
permissions. The only intentionally public table is `site_demo_content`,
which grants read-only access under an RLS policy.

## Current integration contract

- `public.users` is the AGARZ application account table used by the existing
  AGARZ account/session code. It is distinct from Supabase's `auth.users`.
- `player_profiles.user_id`, `wallet_balances.user_id`, and
  `wallet_ledger.user_id` reference `public.users.id`.
- `matches` is the parent record for `player_records` and `match_frames`.
- Gold balance changes must remain transactional and create a matching
  `wallet_ledger` entry.
