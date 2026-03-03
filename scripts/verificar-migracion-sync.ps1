# Verifica que la migración 20260303160000_sync_production_schema se aplicó correctamente.
# Comprueba la existencia de la columna confirmationStatus en speed_violations.
#
# Uso: .\scripts\verificar-migracion-sync.ps1 [-Target prod]
# Sin -Target: usa DATABASE_URL. Con -Target prod: usa DATABASE_URL_PROD.

param(
    [ValidateSet("", "prod")]
    [string]$Target = ""
)

$ErrorActionPreference = "Stop"

$rootDir = Split-Path $PSScriptRoot -Parent
$envPaths = @(
    (Join-Path $rootDir "backend\.env"),
    (Join-Path $rootDir ".env")
)
foreach ($p in $envPaths) {
    if (Test-Path $p) {
        Get-Content $p | ForEach-Object {
            if ($_ -match '^([^#=]+)=(.*)$') {
                $key = $matches[1].Trim()
                $val = $matches[2].Trim() -replace '^["'']|["'']$', ''
                if (-not [Environment]::GetEnvironmentVariable($key, "Process")) {
                    [Environment]::SetEnvironmentVariable($key, $val, "Process")
                }
            }
        }
    }
}

$dbUrl = if ($Target -eq "prod") { $env:DATABASE_URL_PROD } else { $env:DATABASE_URL }
if (-not $dbUrl) {
    Write-Error "DATABASE_URL (o DATABASE_URL_PROD para -Target prod) no configurada"
}

$env:DATABASE_URL = $dbUrl
$out = & node (Join-Path $rootDir "backend\scripts\verificar-migracion-sync.js") 2>&1

if ($LASTEXITCODE -eq 0 -and $out -match "OK") {
    Write-Host "OK: La migración sync_production_schema está aplicada (columna confirmationStatus existe en speed_violations)." -ForegroundColor Green
    exit 0
} elseif ($LASTEXITCODE -eq 2) {
    Write-Host "ERROR: No se pudo conectar a la BBDD." -ForegroundColor Red
    exit 2
} else {
    Write-Host "FAIL: La columna confirmationStatus NO existe en speed_violations. Ejecutar: .\scripts\apply-sync-production-migration.ps1 -Target $Target" -ForegroundColor Red
    exit 1
}
