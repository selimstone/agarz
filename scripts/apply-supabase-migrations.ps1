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

$connection = [Uri]$DatabaseUrl
$decodedUser = [Uri]::UnescapeDataString($connection.UserInfo)
$directHostMatches = $connection.Host -eq "db.$ProjectRef.supabase.co"
$poolerUserMatches = $decodedUser -match ("(^|:)postgres\." + [Regex]::Escape($ProjectRef) + "($|:)")
if (-not $directHostMatches -and -not $poolerUserMatches) {
  throw "Güvenlik durdurması: bağlantı adresi verilen Supabase Project Ref ile eşleşmiyor. Hiçbir migration çalıştırılmadı."
}

$repositoryRoot = Split-Path -Parent $PSScriptRoot
$migrationDirectory = Join-Path $repositoryRoot "packages/database/migrations"
$migrations = Get-ChildItem -Path $migrationDirectory -Filter "*.sql" | Sort-Object Name
if (-not $migrations) {
  throw "Migration dosyası bulunamadı: $migrationDirectory"
}

Write-Host "Hedef Supabase project ref: $ProjectRef" -ForegroundColor Cyan
Write-Host "Veritabanı: $($connection.Host)" -ForegroundColor Cyan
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
& psql $DatabaseUrl -v ON_ERROR_STOP=1 -c $historySql
if ($LASTEXITCODE -ne 0) { throw "Migration geçmişi tablosu hazırlanamadı." }

foreach ($migration in $migrations) {
  $version = $migration.Name
  $escapedVersion = $version.Replace("'", "''")
  $alreadyApplied = & psql $DatabaseUrl -v ON_ERROR_STOP=1 -tA -c "SELECT 1 FROM agarz_private.migration_history WHERE version = '$escapedVersion' LIMIT 1;"
  if ($LASTEXITCODE -ne 0) { throw "Migration geçmişi okunamadı: $version" }
  if ($alreadyApplied -match "1") {
    Write-Host "ATLANDI (önceden uygulanmış): $version" -ForegroundColor DarkGray
    continue
  }

  Write-Host "Uygulanıyor: $version" -ForegroundColor Yellow
  & psql $DatabaseUrl -v ON_ERROR_STOP=1 --single-transaction --file $migration.FullName
  if ($LASTEXITCODE -ne 0) {
    throw "Migration başarısız oldu: $version. Sonraki migration'lar çalıştırılmadı."
  }

  & psql $DatabaseUrl -v ON_ERROR_STOP=1 -c "INSERT INTO public.agarz_migration_history(version) VALUES ('$escapedVersion') ON CONFLICT (version) DO NOTHING;"
  if ($LASTEXITCODE -ne 0) { throw "Migration geçmişi kaydedilemedi: $version" }
}

Write-Host "AGARZ migrations tamamlandı. Son doğrulama:" -ForegroundColor Green
& psql $DatabaseUrl -v ON_ERROR_STOP=1 -c "SELECT version, applied_at FROM public.agarz_migration_history ORDER BY version;"
if ($LASTEXITCODE -ne 0) { throw "Son doğrulama sorgusu başarısız oldu." }
