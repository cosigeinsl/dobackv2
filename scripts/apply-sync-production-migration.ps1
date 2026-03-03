# Aplica la migración de sincronización producción (20260303160000_sync_production_schema)
# Uso: .\scripts\apply-sync-production-migration.ps1 [-Target dobacksoft_prod_1|prod]
#
# -Target dobacksoft_prod_1: aplica en la BBDD de test (backup de producción)
# -Target prod: aplica en producción real (requiere DATABASE_URL_PROD en .env)
# Sin -Target: usa DATABASE_URL del .env

param(
    [ValidateSet("", "dobacksoft_prod_1", "prod")]
    [string]$Target = ""
)

$ErrorActionPreference = "Stop"

# Cargar .env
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

$baseUrl = $env:DATABASE_URL
if (-not $baseUrl) {
    Write-Error "DATABASE_URL no configurada. Añádela a .env o backend/.env"
}

switch ($Target) {
    "dobacksoft_prod_1" {
        $dbUrl = $baseUrl -replace '/[^/?#]+(\?|#|$)', '/dobacksoft_prod_1$1'
        Write-Host "Objetivo: dobacksoft_prod_1 (test)" -ForegroundColor Cyan
    }
    "prod" {
        $dbUrl = $env:DATABASE_URL_PROD
        if (-not $dbUrl) {
            Write-Error "Para -Target prod necesitas DATABASE_URL_PROD en .env"
        }
        Write-Host "Objetivo: PRODUCCIÓN REAL" -ForegroundColor Yellow
    }
    default {
        $dbUrl = $baseUrl
        Write-Host "Objetivo: DATABASE_URL actual" -ForegroundColor Cyan
    }
}

$migrationPath = Join-Path $rootDir "prisma\migrations\20260303160000_sync_production_schema\migration.sql"
$schemaPath = Join-Path $rootDir "prisma\schema.prisma"

if (-not (Test-Path $migrationPath)) {
    Write-Error "No se encuentra la migración: $migrationPath"
}

Write-Host "Aplicando migración..." -ForegroundColor Green
$env:DATABASE_URL = $dbUrl
npx prisma db execute --file $migrationPath --schema $schemaPath

Write-Host "Migración aplicada correctamente." -ForegroundColor Green
