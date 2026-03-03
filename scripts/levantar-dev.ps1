# Levantar Redis + Valhalla (dev)
# Requiere: Docker Desktop en ejecución (icono verde en la bandeja)

$ErrorActionPreference = "Stop"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

Write-Host "Levantando Redis + Valhalla..." -ForegroundColor Cyan
docker compose -f docker-compose.dev.yml --profile valhalla up -d

Write-Host "`nEstado:" -ForegroundColor Green
docker compose -f docker-compose.dev.yml ps -a
