# Automated PostgreSQL Backup Script (Windows PowerShell)
param(
  [string]$BackupDir = ".\backups",
  [int]$RetentionDays = 14
)

$ErrorActionPreference = "Stop"

if (-not (Test-Path $BackupDir)) {
  New-Item -ItemType Directory -Path $BackupDir | Out-Null
}

$databaseUrl = $env:DATABASE_URL
if (-not $databaseUrl) {
  Write-Error "DATABASE_URL environment variable is not set."
  exit 1
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupFile = Join-Path $BackupDir "leadfinder_$timestamp.sql"

Write-Host "Creating PostgreSQL backup -> $backupFile"
& pg_dump $databaseUrl --format=plain --no-owner --no-acl --file=$backupFile

$zipFile = "$backupFile.zip"
Compress-Archive -Path $backupFile -DestinationPath $zipFile -Force
Remove-Item $backupFile -Force

$hash = (Get-FileHash $zipFile -Algorithm SHA256).Hash
Set-Content -Path "$zipFile.sha256" -Value "$hash  $(Split-Path $zipFile -Leaf)"

# Prune old backups
Get-ChildItem -Path $BackupDir -Filter "leadfinder_*.zip*" |
  Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$RetentionDays) } |
  Remove-Item -Force

Write-Host "Backup complete: $zipFile (SHA256: $hash)"
