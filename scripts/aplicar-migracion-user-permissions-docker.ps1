# Aplica la migración User.permissions (y columnas relacionadas) en la BD del contenedor Docker.
# Soluciona: "The column User.permissions does not exist" y login 500.
# Uso: desde la raíz del proyecto: .\scripts\aplicar-migracion-user-permissions-docker.ps1

$ErrorActionPreference = "Stop"
$projectRoot = (Get-Item $PSScriptRoot).Parent.FullName
$migrationPath = Join-Path $projectRoot "backend\prisma\migrations\20260202100000_add_user_permissions_and_related\migration.sql"

if (-not (Test-Path $migrationPath)) {
    Write-Host "ERROR: No encontrado $migrationPath" -ForegroundColor Red
    exit 1
}

Write-Host "Aplicando migración User.permissions en BD Docker..." -ForegroundColor Yellow
Push-Location $projectRoot
try {
    Get-Content $migrationPath -Raw | docker compose -f docker-compose.yml exec -T db psql -U postgres -d dobacksoft
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR al aplicar migración" -ForegroundColor Red
        exit 1
    }
    Write-Host "OK. Migración aplicada. Reinicia el backend para que el login funcione:" -ForegroundColor Green
    Write-Host "  docker compose -f docker-compose.yml restart backend" -ForegroundColor Gray
    Write-Host ""
    Write-Host "Para quitar también los 401 de web-vitals, reconstruye el backend:" -ForegroundColor Yellow
    Write-Host "  docker compose -f docker-compose.yml up -d --build backend" -ForegroundColor Gray
} finally {
    Pop-Location
}
