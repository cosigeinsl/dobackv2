# Marcar migración fallida de Prisma como "rolled back" para que se reaplique al arrancar el backend.
# Uso: desde la raíz del proyecto: .\scripts\setup\fix-prisma-failed-migration.ps1
# Opcional: .\scripts\setup\fix-prisma-failed-migration.ps1 -MigrationName "20250115000000_add_missing_indexes_p1"

param(
    [string]$MigrationName = "20250115000000_add_missing_indexes_p1"
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.Parent.FullName

Push-Location $projectRoot
try {
    Write-Host "Resolviendo migración fallida: $MigrationName" -ForegroundColor Cyan
    Write-Host "  (marcando como rolled-back para que se reaplique al arrancar el backend)" -ForegroundColor Gray
    $errPrev = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    docker compose run --rm backend npx prisma migrate resolve --rolled-back $MigrationName --schema=prisma/schema.prisma 2>&1 | ForEach-Object { Write-Host $_ }
    $ErrorActionPreference = $errPrev
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Fallo al ejecutar prisma migrate resolve." -ForegroundColor Red
        exit 1
    }
    Write-Host "OK. Reiniciando backend..." -ForegroundColor Green
    $null = docker compose up -d backend 2>&1
    if ($LASTEXITCODE -ne 0) { exit 1 }
    Write-Host "Backend reiniciado. Comprueba los logs: docker compose logs -f backend" -ForegroundColor Green
} finally {
    Pop-Location
}
