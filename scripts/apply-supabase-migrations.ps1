param(
  [Parameter(Mandatory = $true)]
  [string]$DatabaseUrl,

  [Parameter(Mandatory = $true)]
  [ValidatePattern("^[a-z0-9]{20}$")]
  [string]$ProjectRef
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
  throw "psql bulunamadı. PostgreSQL command-line tools kurulu olmalı."
}

try {
  $connection = [Uri]$DatabaseUrl
} catch {
  throw "Geçerli bir PostgreSQL bağlantı URL'si girilmedi."
}

$decodedUser = [Uri]::UnescapeDataString($connection.UserInfo).Split(":")[0]
$directHostMatches = $connection.Host -eq "db.$ProjectRef.supabase.co"
$poolerUserMatches = $decodedUser -eq "postgres.$ProjectRef"
if (-not $directHostMatches -and -not $poolerUserMatches) {
  throw "Güvenlik durdurması: bağlantı URL'si Project Ref ile eşleşmiyor. Hiçbir migration çalıştırılmadı."
}

$repositoryRoot = Split-Path -Parent $PSScriptRoot
$migrationDirectory = Join-Path $repositoryRoot "packages/database/migrations"
$migrations = Get-ChildItem -Path $migrationDirectory -Filter "*.sql" | Sort-Object Name
if (-not $migrations) {
  throw "Migration dosyası bulunamadı: $migrationDirectory"
}

Write-Host "Hedef Supabase project ref: $ProjectRef" -ForegroundColor Cyan
Write-Host "Veritabanı hostu: $($connection.Host)" -ForegroundColor Cyan
Write-Host "Migration sayısı: $($migrations.Count)" -ForegroundColor Cyan

$historySql = @"
CREATE SCHEMA IF NOT EXISTS agarz_private;
REVOKE ALL ON SCHEMA agarz_private FROM PUBLIC, anon, authenticated;
CREATE TABLE IF NOT EXISTS agarz_private.migration_history (
  version text PRIMARY KEY,
  applied_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE agarz_private.migration_history ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE agarz_private.migration_history FROM anon, authenticated;
"@
& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -c $historySql
if ($LASTEXITCODE -ne 0) {
  throw "Özel migration geçmişi hazırlanamadı."
}

$appliedRows = & psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -tA -c "SELECT version FROM agarz_private.migration_history;"
if ($LASTEXITCODE -ne 0) {
  throw "Migration geçmişi okunamadı."
}
$appliedVersions = @($appliedRows | Where-Object { $_ -and $_.Trim() } | ForEach-Object { $_.Trim() })

if ($appliedVersions.Count -eq 0) {
  $existingObjectsSql = @"
SELECT 'table:' || tablename
FROM pg_tables
WHERE schemaname = 'public'
  AND tablename = ANY (ARRAY[
    'users','player_profiles','wallet_balances','wallet_ledger','gold_payments',
    'skins','skin_purchases','teams','team_members','clans','clan_members',
    'matches','match_frames','player_records','tournaments','tournament_entrants',
    'tournament_games','bans','reports','admin_roles','admin_audit_log',
    'auth_tokens','user_sessions','app_settings','api_rate_limits','site_demo_content'
  ])
UNION ALL
SELECT 'type:' || typname
FROM pg_type
WHERE typnamespace = 'public'::regnamespace
  AND typname = ANY (ARRAY[
    'user_status','wallet_currency','wallet_entry_type','skin_visibility',
    'moderation_status','clan_role','report_status','admin_role',
    'tournament_status','tournament_game_status'
  ]);
"@
  $existingObjects = & psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -tA -c $existingObjectsSql
  if ($LASTEXITCODE -ne 0) {
    throw "Mevcut şema kontrol edilemedi."
  }
  $existingObjects = @($existingObjects | Where-Object { $_ -and $_.Trim() })
  if ($existingObjects.Count -gt 0) {
    $found = $existingObjects -join ", "
    throw "Güvenlik durdurması: migration geçmişi boş fakat AGARZ nesneleri zaten var ($found). Mevcut şema ayrıca incelenmeli; kurulum başlatılmadı."
  }
}

foreach ($migration in $migrations) {
  $version = $migration.Name
  if ($appliedVersions -contains $version) {
    Write-Host "ATLANDI (önceden uygulanmış): $version" -ForegroundColor DarkGray
    continue
  }

  Write-Host "Uygulanıyor: $version" -ForegroundColor Yellow
  $escapedVersion = $version.Replace("'", "''")
  $migrationSql = [System.IO.File]::ReadAllText($migration.FullName)
  $recordSql = [Environment]::NewLine + "INSERT INTO agarz_private.migration_history(version) VALUES ('$escapedVersion') ON CONFLICT (version) DO NOTHING;" + [Environment]::NewLine
  $temporaryMigration = Join-Path $env:TEMP ("agarz-" + [Guid]::NewGuid().ToString("N") + ".sql")

  try {
    [System.IO.File]::WriteAllText($temporaryMigration, $migrationSql + $recordSql, [System.Text.UTF8Encoding]::new($false))
    & psql -X -v ON_ERROR_STOP=1 --single-transaction -d $DatabaseUrl --file $temporaryMigration
    if ($LASTEXITCODE -ne 0) {
      throw "Migration başarısız oldu: $version. Sonraki migration'lar çalıştırılmadı."
    }
  } finally {
    if (Test-Path $temporaryMigration) {
      Remove-Item -LiteralPath $temporaryMigration -Force
    }
  }

  $appliedVersions += $version
}

Write-Host "AGARZ migrations tamamlandı. Son doğrulama:" -ForegroundColor Green
& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -c "SELECT version, applied_at FROM agarz_private.migration_history ORDER BY version;"
if ($LASTEXITCODE -ne 0) {
  throw "Son doğrulama sorgusu başarısız oldu."
}
