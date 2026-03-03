# Diagnóstico Docker Dev - Redis + Valhalla
# Ejecutar en PowerShell: .\scripts\diagnostico-docker-dev.ps1

$ErrorActionPreference = "Continue"
$projectRoot = Split-Path -Parent $PSScriptRoot
Set-Location $projectRoot

Write-Host "=== DIAGNOSTICO DOCKER DEV ===" -ForegroundColor Cyan
Write-Host ""

# 1. Docker (timeout 5 s)
Write-Host "1. Docker:" -ForegroundColor Yellow
$job = Start-Job { docker version 2>&1 }
$done = Wait-Job $job -Timeout 5
if (-not $done) {
    Stop-Job $job; Remove-Job $job
    Write-Host "   ERROR: Docker no responde en 5 s." -ForegroundColor Red
    Write-Host "   - Abre Docker Desktop y espera al icono verde." -ForegroundColor Yellow
    Write-Host "   - Si usa WSL2: reinicia WSL (wsl --shutdown en CMD como admin)." -ForegroundColor Yellow
    exit 1
}
$out = Receive-Job $job; Remove-Job $job
$out | Out-Host
Write-Host ""

# 2. Puertos en uso
Write-Host "2. Puertos 6379 y 8002:" -ForegroundColor Yellow
$port6379 = Get-NetTCPConnection -LocalPort 6379 -ErrorAction SilentlyContinue
$port8002 = Get-NetTCPConnection -LocalPort 8002 -ErrorAction SilentlyContinue
if ($port6379) {
    Write-Host "   6379 EN USO (PID: $($port6379.OwningProcess))" -ForegroundColor Red
    Write-Host "   Si es otro Redis: docker stop dobacksoft-redis 2>$null; docker rm dobacksoft-redis 2>$null" -ForegroundColor Gray
} else { Write-Host "   6379 libre" -ForegroundColor Green }
if ($port8002) { Write-Host "   8002 EN USO (PID: $($port8002.OwningProcess))" -ForegroundColor Red } else { Write-Host "   8002 libre" -ForegroundColor Green }
Write-Host ""

# 3. Contenedores existentes
Write-Host "3. Contenedores dobacksoft:" -ForegroundColor Yellow
docker ps -a --filter "name=dobacksoft" --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}" 2>&1
Write-Host ""

# 4. Levantar
Write-Host "4. Levantando Redis..." -ForegroundColor Yellow
docker compose -f docker-compose.dev.yml up -d redis 2>&1
Write-Host ""
Write-Host "5. Estado:" -ForegroundColor Yellow
docker compose -f docker-compose.dev.yml ps -a 2>&1
Write-Host ""
Write-Host "Si Redis no arranca: puerto 6379 puede estar en uso." -ForegroundColor Gray
Write-Host "Para Valhalla: docker compose -f docker-compose.dev.yml --profile valhalla up -d" -ForegroundColor Gray
