# Local manual Postgres backup script for CS Path (requires pg_dump in PATH).
# Usage (PowerShell):
#   $env:SUPABASE_DB_URL = "postgresql://postgres.<ref>:<password>@aws-0-eu-west-1.pooler.supabase.com:5432/postgres"
#   .\scripts\backup-db.ps1
#
# Never commit backup files or your database password to git.

$ErrorActionPreference = "Stop"

if (-not $env:SUPABASE_DB_URL) {
  Write-Error "Set `$env:SUPABASE_DB_URL first (use Supabase Dashboard -> Connect -> Session pooler URI)."
  exit 1
}

if (-not (Get-Command pg_dump -ErrorAction SilentlyContinue)) {
  Write-Error "pg_dump not found in PATH. Install PostgreSQL client tools, or run the GitHub Actions backup workflow instead."
  exit 1
}

$backupDir = Join-Path (Get-Location) "backups"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null

$stamp = (Get-Date).ToUniversalTime().ToString("yyyyMMdd_HHmmss")
$outFile = Join-Path $backupDir "cspath_db_$stamp.sql"

pg_dump $env:SUPABASE_DB_URL --no-owner --no-privileges --clean --if-exists --schema=public --schema=private --file=$outFile

if (-not (Test-Path $outFile) -or (Get-Item $outFile).Length -lt 1000) {
  Write-Error "Backup failed or file is unexpectedly small."
  exit 1
}

Write-Host "Backup saved to: $outFile ($([math]::Round((Get-Item $outFile).Length / 1KB, 1)) KB)"
Write-Host "Tip: Keep a copy offline and never commit /backups/ to git."
