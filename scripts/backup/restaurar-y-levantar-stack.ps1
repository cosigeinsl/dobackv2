# Flujo completo: BD limpia + restaurar backup + levantar stack
# Uso: .\scripts\backup\restaurar-y-levantar-stack.ps1 "C:\Users\Cosigein SL\Desktop\febrero.sql"
# El restore puede tardar 20-40 minutos en backups grandes. No cierres la ventana.

param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile
)

$ErrorActionPreference = "Stop"
$projectRoot = (Get-Item $PSScriptRoot).Parent.Parent.FullName

if (-not (Test-Path $BackupFile)) {
    Write-Host "ERROR: Archivo no encontrado: $BackupFile" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  RESTAURAR BACKUP Y LEVANTAR STACK" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Backup: $BackupFile" -ForegroundColor Gray
Write-Host ""

Push-Location $projectRoot
try {
    Write-Host "[1/4] Bajando todo y eliminando volúmenes..." -ForegroundColor Yellow
    $null = cmd /c "docker compose -f docker-compose.yml down -v 2>&1"
    Write-Host "      OK" -ForegroundColor Green

    Write-Host "[2/4] Levantando solo db y redis..." -ForegroundColor Yellow
    $out = cmd /c "docker compose -f docker-compose.yml up -d db redis 2>&1"
    $out | Write-Host
    if ($LASTEXITCODE -ne 0) {
        Write-Host "      [ERROR] docker compose up falló" -ForegroundColor Red
        exit 1
    }
    Write-Host "      Esperando a que Postgres esté listo (hasta 60 s)..." -ForegroundColor Gray
    $waited = 0
    while ($waited -lt 60) {
        Start-Sleep -Seconds 5
        $waited += 5
        $ready = docker exec dobacksoft-db pg_isready -U postgres -d dobacksoft 2>$null
        if ($LASTEXITCODE -eq 0) { break }
    }
    if ($waited -ge 60) {
        Write-Host "      WARNING: Postgres puede no estar listo. Continuando igual." -ForegroundColor Yellow
    } else {
        Write-Host "      OK" -ForegroundColor Green
    }

    Write-Host "[3/4] Restaurando backup (puede tardar 20-40 min, no cierres esta ventana)..." -ForegroundColor Yellow
    & (Join-Path $PSScriptRoot "restore-backup-en-docker.ps1") $BackupFile
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: El restore falló. No se levantará el stack." -ForegroundColor Red
        exit 1
    }

    Write-Host "[3b/4] Resolviendo migración Prisma marcada como fallida (backup restaurado)..." -ForegroundColor Yellow
    $null = cmd /c "docker compose -f docker-compose.yml run --rm backend npx prisma migrate resolve --applied ""20260128000000_add_alert_and_alert_rule"" --schema=prisma/schema.prisma 2>&1"
    Write-Host "      OK (si el backup ya tenía la migración aplicada, Prisma no bloqueará al arrancar)" -ForegroundColor Green

    Write-Host "[4/4] Construyendo imágenes con el código actual y levantando backend y frontend..." -ForegroundColor Yellow
    $out = cmd /c "docker compose -f docker-compose.yml up -d --build 2>&1"
    $out | Write-Host
    if ($LASTEXITCODE -ne 0) {
        Write-Host "      [ERROR] docker compose up falló" -ForegroundColor Red
        exit 1
    }
    Write-Host ""
    Write-Host "  Listo. Backend: http://localhost:9998  Frontend: http://localhost:5174" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Cyan
} finally {
    Pop-Location
}
