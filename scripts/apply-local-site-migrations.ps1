param(
  [string]$DatabaseUrl = "postgresql://agarz:agarz_dev@localhost:5432/agarz"
)

$ErrorActionPreference = "Stop"

if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
  throw "psql bulunamadı. Önce PostgreSQL command-line tools kur."
}

try {
  $connection = [Uri]$DatabaseUrl
} catch {
  throw "Geçerli bir PostgreSQL bağlantı URL'si girilmedi."
}

$databaseName = $connection.AbsolutePath.TrimStart("/")
if (($connection.Host -ne "localhost" -and $connection.Host -ne "127.0.0.1") -or $databaseName -ne "agarz") {
  throw "Güvenlik durdurması: bu araç yalnızca localhost üzerindeki agarz veritabanında çalışabilir."
}

$repositoryRoot = Split-Path -Parent $PSScriptRoot
$migrationDirectory = Join-Path $repositoryRoot "packages/database/migrations"

$databaseCheck = (& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -tA -c "SELECT current_database();").Trim()
if ($LASTEXITCODE -ne 0 -or $databaseCheck -ne "agarz") {
  throw "Yerel agarz veritabanına bağlanılamadı."
}

$profilesExist = (& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -tA -c "SELECT to_regclass('public.player_profiles') IS NOT NULL;").Trim()
if ($LASTEXITCODE -ne 0 -or $profilesExist -ne "t") {
  throw "player_profiles tablosu yok. Önce AGARZ'ın 0001-0012 temel migration'ları uygulanmalı."
}

$membershipReadySql = "SELECT (COUNT(*) = 3 AND to_regclass('public.player_membership_number_seq') IS NOT NULL AND to_regclass('public.player_profile_code_seq') IS NOT NULL) FROM information_schema.columns WHERE table_schema='public' AND table_name='player_profiles' AND column_name IN ('membership_number','profile_code','is_public');"
$membershipReady = (& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -tA -c $membershipReadySql).Trim()
if ($LASTEXITCODE -ne 0) {
  throw "Üyelik migration durumu kontrol edilemedi."
}

if ($membershipReady -ne "t") {
  $migration = Join-Path $migrationDirectory "0013_member_numbers_and_profile_codes.sql"
  Write-Host "Üyelik numarası ve profil kodu migration'ı uygulanıyor..." -ForegroundColor Yellow
  & psql -X -v ON_ERROR_STOP=1 --single-transaction -d $DatabaseUrl --file $migration
  if ($LASTEXITCODE -ne 0) {
    throw "0013 migration başarısız."
  }
} else {
  Write-Host "0013 zaten uygulanmış; tekrar çalıştırılmadı." -ForegroundColor DarkGray
}

$demoTableExists = (& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -tA -c "SELECT to_regclass('public.site_demo_content') IS NOT NULL;").Trim()
if ($LASTEXITCODE -ne 0) {
  throw "Demo içerik tablosu kontrol edilemedi."
}

$demoCount = 0
if ($demoTableExists -eq "t") {
  $demoCountText = (& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -tA -c "SELECT COUNT(*) FROM public.site_demo_content WHERE is_test_data = true;").Trim()
  if ($LASTEXITCODE -ne 0) {
    throw "Demo içerik sayısı okunamadı."
  }
  $demoCount = [int]$demoCountText
}

if ($demoCount -lt 39) {
  $migration = Join-Path $migrationDirectory "0014_site_demo_content.sql"
  Write-Host "Ayrı test içerikleri ekleniyor..." -ForegroundColor Yellow
  & psql -X -v ON_ERROR_STOP=1 --single-transaction -d $DatabaseUrl --file $migration
  if ($LASTEXITCODE -ne 0) {
    throw "0014 migration başarısız."
  }
} else {
  Write-Host "0014 demo içerikleri zaten mevcut." -ForegroundColor DarkGray
}

$migration = Join-Path $migrationDirectory "0015_supabase_rls_hardening.sql"
Write-Host "RLS ve Data API izinleri güvenli hâle getiriliyor..." -ForegroundColor Yellow
& psql -X -v ON_ERROR_STOP=1 --single-transaction -d $DatabaseUrl --file $migration
if ($LASTEXITCODE -ne 0) {
  throw "0015 migration başarısız."
}

Write-Host "Doğrulama: ilk üyeler ve test verileri" -ForegroundColor Green
& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -c "SELECT membership_number, public_name, profile_code FROM player_profiles ORDER BY created_at, user_id LIMIT 4;"
if ($LASTEXITCODE -ne 0) {
  throw "Üyelik numaraları doğrulanamadı."
}

& psql -X -v ON_ERROR_STOP=1 -d $DatabaseUrl -c "SELECT page_key, COUNT(*) AS test_record_count FROM site_demo_content WHERE is_test_data = true GROUP BY page_key ORDER BY page_key;"
if ($LASTEXITCODE -ne 0) {
  throw "Test içerikleri doğrulanamadı."
}

Write-Host "Yerel AGARZ migration işlemleri tamamlandı." -ForegroundColor Green
