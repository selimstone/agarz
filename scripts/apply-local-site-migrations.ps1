param(
  [string]$DatabaseUrl = "postgresql://agarz:agarz_dev@localhost:5432/agarz"
)

$ErrorActionPreference = "Stop"

try {
  $connection = [Uri]$DatabaseUrl
} catch {
  throw "Geçerli bir PostgreSQL bağlantı URL'si girilmedi."
}

$databaseName = $connection.AbsolutePath.TrimStart("/")
if (($connection.Host -ne "localhost" -and $connection.Host -ne "127.0.0.1") -or $databaseName -ne "agarz") {
  throw "Güvenlik durdurması: bu araç yalnızca localhost üzerindeki agarz veritabanında çalışabilir."
}

$hasLocalPsql = [bool](Get-Command psql -ErrorAction SilentlyContinue)
$useDocker = -not $hasLocalPsql

if ($useDocker) {
  if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw "psql veya Docker bulunamadı. PostgreSQL araçlarını kur ya da Docker Desktop'ı başlat."
  }
  Write-Host "Yerel PostgreSQL Docker servisi başlatılıyor..." -ForegroundColor Cyan
  & docker compose up -d postgres
  if ($LASTEXITCODE -ne 0) {
    throw "Docker PostgreSQL başlatılamadı."
  }
}

function Invoke-DatabaseQuery {
  param(
    [Parameter(Mandatory = $true)][string]$Query,
    [switch]$TuplesOnly
  )

  if ($useDocker) {
    $arguments = @("compose","exec","-T","postgres","psql","-U","agarz","-d","agarz","-X","-v","ON_ERROR_STOP=1")
    if ($TuplesOnly) { $arguments += @("-tA") }
    $arguments += @("-c",$Query)
    & docker @arguments
  } else {
    $arguments = @("-X","-v","ON_ERROR_STOP=1","-d",$DatabaseUrl)
    if ($TuplesOnly) { $arguments += @("-tA") }
    $arguments += @("-c",$Query)
    & psql @arguments
  }
  if ($LASTEXITCODE -ne 0) {
    throw "PostgreSQL sorgusu başarısız oldu."
  }
}

function Invoke-DatabaseMigration {
  param([Parameter(Mandatory = $true)][string]$Path)

  if ($useDocker) {
    $sql = [System.IO.File]::ReadAllText($Path)
    $sql | docker compose exec -T postgres psql -U agarz -d agarz -X -v ON_ERROR_STOP=1 -f -
  } else {
    & psql -X -v ON_ERROR_STOP=1 --single-transaction -d $DatabaseUrl --file $Path
  }
  if ($LASTEXITCODE -ne 0) {
    throw "Migration başarısız oldu: $(Split-Path -Leaf $Path)"
  }
}

$repositoryRoot = Split-Path -Parent $PSScriptRoot
$migrationDirectory = Join-Path $repositoryRoot "packages/database/migrations"

$databaseCheck = (Invoke-DatabaseQuery -TuplesOnly -Query "SELECT current_database();").Trim()
if ($databaseCheck -ne "agarz") {
  throw "Yerel agarz veritabanına bağlanılamadı."
}

$profilesExist = (Invoke-DatabaseQuery -TuplesOnly -Query "SELECT to_regclass('public.player_profiles') IS NOT NULL;").Trim()
if ($profilesExist -ne "t") {
  throw "player_profiles tablosu yok. Önce AGARZ'ın 0001-0012 temel migration'ları uygulanmalı."
}

$membershipReadySql = "SELECT (COUNT(*) = 3 AND to_regclass('public.player_membership_number_seq') IS NOT NULL AND to_regclass('public.player_profile_code_seq') IS NOT NULL) FROM information_schema.columns WHERE table_schema='public' AND table_name='player_profiles' AND column_name IN ('membership_number','profile_code','is_public');"
$membershipReady = (Invoke-DatabaseQuery -TuplesOnly -Query $membershipReadySql).Trim()

if ($membershipReady -ne "t") {
  $migration = Join-Path $migrationDirectory "0013_member_numbers_and_profile_codes.sql"
  Write-Host "Üyelik numarası ve profil kodu migration'ı uygulanıyor..." -ForegroundColor Yellow
  Invoke-DatabaseMigration -Path $migration
} else {
  Write-Host "0013 zaten uygulanmış; tekrar çalıştırılmadı." -ForegroundColor DarkGray
}

$demoTableExists = (Invoke-DatabaseQuery -TuplesOnly -Query "SELECT to_regclass('public.site_demo_content') IS NOT NULL;").Trim()
$demoCount = 0
if ($demoTableExists -eq "t") {
  $demoCountText = (Invoke-DatabaseQuery -TuplesOnly -Query "SELECT COUNT(*) FROM public.site_demo_content WHERE is_test_data = true;").Trim()
  $demoCount = [int]$demoCountText
}

if ($demoCount -lt 39) {
  $migration = Join-Path $migrationDirectory "0014_site_demo_content.sql"
  Write-Host "Ayrı test içerikleri ekleniyor..." -ForegroundColor Yellow
  Invoke-DatabaseMigration -Path $migration
} else {
  Write-Host "0014 demo içerikleri zaten mevcut." -ForegroundColor DarkGray
}

$migration = Join-Path $migrationDirectory "0015_supabase_rls_hardening.sql"
Write-Host "RLS ve Data API izinleri güvenli hâle getiriliyor..." -ForegroundColor Yellow
Invoke-DatabaseMigration -Path $migration

Write-Host "Doğrulama: ilk üyeler ve test verileri" -ForegroundColor Green
Invoke-DatabaseQuery -Query "SELECT membership_number, public_name, profile_code FROM player_profiles ORDER BY created_at, user_id LIMIT 4;"
Invoke-DatabaseQuery -Query "SELECT page_key, COUNT(*) AS test_record_count FROM site_demo_content WHERE is_test_data = true GROUP BY page_key ORDER BY page_key;"

Write-Host "Yerel AGARZ migration işlemleri tamamlandı." -ForegroundColor Green
