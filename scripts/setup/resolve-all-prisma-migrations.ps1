# Resolver migraciones FALLIDAS de Prisma (solo las que la BD tiene como fallidas).
# Por defecto las marca como "rolled back" para que Prisma intente reaplicarlas (no asumimos que ya están).
# Uso: .\scripts\setup\resolve-all-prisma-migrations.ps1
#      .\scripts\setup\resolve-all-prisma-migrations.ps1 -MarkAsApplied   (solo si estás seguro: p. ej. BD restaurada de backup)

param(
    [switch]$MarkAsApplied,
    [switch]$SkipRestart
)

$ErrorActionPreference = "Stop"
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.Parent.FullName

Push-Location $projectRoot
try {
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  Resolver migraciones fallidas Prisma   " -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    # Obtener solo las migraciones que están FALLIDAS en la BD (finished_at IS NULL)
    Write-Host "Consultando migraciones fallidas en la BD..." -ForegroundColor Yellow
    $query = "SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NULL;"
    $errPrev = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    $out = docker compose exec -T db psql -U postgres -d dobacksoft -t -A -c $query 2>&1
    $ErrorActionPreference = $errPrev

    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: No se pudo conectar a la BD (¿db está levantado? docker compose up -d db redis)" -ForegroundColor Red
        Write-Host $out -ForegroundColor Gray
        exit 1
    }

    $failedMigrations = $out -split "`n" | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne "" } | Select-Object -Unique
    if ($failedMigrations.Count -eq 0) {
        Write-Host "No hay migraciones en estado fallido en la BD. Nada que resolver." -ForegroundColor Green
        exit 0
    }

    Write-Host "  Encontradas $($failedMigrations.Count) migración(es) fallida(s):" -ForegroundColor Yellow
    foreach ($m in $failedMigrations) { Write-Host "    - $m" -ForegroundColor Gray }
    Write-Host ""

    if ($MarkAsApplied) {
        Write-Host "Modo: marcar como APLICADAS (Prisma no las reaplicará). Usa solo si el esquema ya está (p. ej. backup)." -ForegroundColor Yellow
        $resolveArg = "applied"
    } else {
        Write-Host "Modo: marcar como ROLLED BACK (Prisma intentará reaplicarlas al arrancar el backend)." -ForegroundColor Yellow
        $resolveArg = "rolled-back"
    }
    Write-Host ""

    foreach ($name in $failedMigrations) {
        Write-Host "  Resolviendo: $name ($resolveArg)..." -ForegroundColor Yellow
        $ErrorActionPreference = "SilentlyContinue"
        docker compose run --rm backend npx prisma migrate resolve --$resolveArg $name --schema=prisma/schema.prisma 2>&1 | Out-Null
        $ErrorActionPreference = $errPrev
        if ($LASTEXITCODE -ne 0) {
            Write-Host "    Fallo (revisa que el nombre coincida con prisma/migrations/)" -ForegroundColor Red
        } else {
            Write-Host "    OK" -ForegroundColor Green
        }
    }

    Write-Host ""
    Write-Host "Hecho. Las migraciones fallidas han sido marcadas como $resolveArg." -ForegroundColor Green
    if (-not $MarkAsApplied) {
        Write-Host "Al arrancar el backend, Prisma intentará reaplicarlas. Si alguna falla (p. ej. tabla ya existe), márcala a mano como aplicada." -ForegroundColor Gray
    }

    if (-not $SkipRestart) {
        Write-Host "Reiniciando backend..." -ForegroundColor Yellow
        $null = docker compose up -d backend 2>&1
        Write-Host "Comprueba: docker compose logs -f backend" -ForegroundColor Green
    }
} finally {
    Pop-Location
}
