# AGARZ – Supabase PostgreSQL setup

## Connection model

The current AGARZ web server uses its existing server-side account/session implementation and connects to PostgreSQL through Drizzle. This change does **not** switch login to Supabase Auth. Supabase is intended to host the PostgreSQL database; account passwords and session tokens remain in the AGARZ tables.

Set the Supabase PostgreSQL connection string as the server-only `DATABASE_URL` in the deployment environment. Do not use a `NEXT_PUBLIC_` variable for database credentials, and do not put a Supabase `service_role` key in browser code.

For local Windows development, the existing Docker PostgreSQL connection remains the default.

## Important project-reference check

The Supabase account connection currently lists one project with:

- Project ref: `tpjihpbygaflrpopuesd`
- Display name returned by Supabase: `selim1337's Project`
- Organization ID: `mxokprwkrfzipyhdwzza`
- Existing table seen during inspection: `public.selected_repositories` (RLS enabled)

The explicitly supplied value `mxokprwkrfzipyhdwzza` is returned as the **organization ID**, not as the project ref. A direct project lookup using it was denied. No table, setting, migration, or row was changed in Supabase. The old `selected_repositories` table has deliberately been preserved.

Before applying anything to Supabase, confirm the project ref from the dashboard URL:
`https://supabase.com/dashboard/project/<PROJECT_REF>`

Do not infer the project ref from the organization ID. The migration runner below refuses to run when the supplied connection URL does not match the project ref.

## Migration contents

The AGARZ database migration set is in `packages/database/migrations` and is applied in filename order:

- `0001`–`0012`: current AGARZ account, player, wallet, skin, team, clan, match, replay, tournament, moderation, and administration schema.
- `0013_member_numbers_and_profile_codes.sql`: persistent sequential membership number, separate editable profile code, and profile visibility. Existing player profiles are numbered by account/profile creation order. The PostgreSQL sequence allocates later numbers atomically.
- `0014_site_demo_content.sql`: separate test-only website list content and read-only public RLS policy.
- `0015_supabase_rls_hardening.sql`: enables RLS and removes direct Data API grants from private AGARZ tables. Only the explicitly synthetic demo-content feed is publicly readable.

No migration drops `selected_repositories`, deletes users, or modifies any existing RepoLens records.

## Applying the new migrations to local Docker PostgreSQL

For the local database only, from PowerShell in the repository root:

```powershell
cd C:\Projeler\agarz
.\scripts\apply-local-site-migrations.ps1
```

This helper starts the Docker PostgreSQL service if needed (so a separate `psql` installation is not required), refuses non-local hosts and databases other than `agarz`, checks whether migration 0013 is already present before applying it, seeds the isolated demo rows through 0014, applies the idempotent RLS hardening in 0015, and prints the first four membership numbers. It does not run migrations 0001–0012 again.

## Applying to the verified Supabase project (PowerShell)

Install PostgreSQL command-line tools so `psql` is available. Then set the connection string in a PowerShell variable without sending it in chat:

```powershell
$env:AGARZ_SUPABASE_DATABASE_URL = Read-Host "Supabase PostgreSQL connection string"
```

Use the actual project ref shown in the Supabase dashboard URL. Do not use the organization ID:

```powershell
.\scripts\apply-supabase-migrations.ps1 -DatabaseUrl $env:AGARZ_SUPABASE_DATABASE_URL -ProjectRef "<PROJECT_REF>"
```

The script validates that the supplied host or pooler username matches the project ref, creates a dedicated `agarz_private.migration_history` ledger, refuses to initialize if the ledger is empty but AGARZ tables/types already exist, applies each SQL file and its ledger entry in one transaction, skips versions already recorded, and stops immediately on an error.

After the database connection is confirmed, set the same connection string as the private server-side `DATABASE_URL` in the AGARZ deployment environment. Keep local Docker credentials for local-only development when desired.

## Test content separation

The UI demo lists are stored in `public.site_demo_content`, not in real player, clan, or match tables. Every row is forced to `is_test_data = true`; IDs begin with `demo-`; public access is SELECT-only under RLS. The application shows a TEST VERİSİ label on these pages.

Once real data is available, the page APIs can switch to production statistics tables while the isolated demo rows remain clearly separate. Do not copy demo records into production account or match tables.
