# Script de Reset Completo PLASMA
# Limpia BD de pruebas, re-ejecuta migraciones, re-inicializa lente, re-ejecuta tests

$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PLASMA - RESET COMPLETO" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "⚠️  ADVERTENCIA: Esto limpiará la BD de pruebas" -ForegroundColor Yellow
Write-Host ""

$ErrorActionPreference = "Stop"
$projectRoot = $PSScriptRoot
$backendDir = Join-Path $projectRoot "backend"

# Confirmación
$confirmation = Read-Host "¿Continuar? (S/N)"
if ($confirmation -ne "S" -and $confirmation -ne "s") {
    Write-Host "Operación cancelada" -ForegroundColor Yellow
    exit 0
}

# 1. Limpiar BD de pruebas
Write-Host "[1] Limpiando BD de pruebas..." -ForegroundColor Yellow
Push-Location $backendDir
try {
    $cleanScript = Join-Path $backendDir "src\scripts\setup-test-database.ts"
    if (Test-Path $cleanScript) {
        npx ts-node $cleanScript
        Write-Host "   [OK] BD de pruebas limpiada" -ForegroundColor Green
    } else {
        Write-Host "   [WARNING] Script de limpieza no encontrado" -ForegroundColor Yellow
    }
} catch {
    Write-Host "   [WARNING] Error limpiando BD: $_" -ForegroundColor Yellow
} finally {
    Pop-Location
}

# 2. Re-ejecutar migraciones
Write-Host "[2] Re-ejecutando migraciones..." -ForegroundColor Yellow
Push-Location $projectRoot
try {
    # Resetear migraciones (solo en BD de pruebas)
    $testDbUrl = "postgresql://postgres:cosigein@localhost:5432/dobacksoft_test"
    $env:DATABASE_URL = $testDbUrl
    
    npx prisma migrate reset --force --schema=prisma/schema.prisma
    npx prisma migrate dev --name reset_plasma --schema=prisma/schema.prisma
    
    Write-Host "   [OK] Migraciones re-ejecutadas" -ForegroundColor Green
} catch {
    Write-Host "   [WARNING] Error en migraciones: $_" -ForegroundColor Yellow
} finally {
    Pop-Location
}

# 3. Re-inicializar lente por defecto
Write-Host "[3] Re-inicializando lente por defecto..." -ForegroundColor Yellow
Push-Location $projectRoot
try {
    $initScript = Join-Path $backendDir "src\scripts\initialize-default-lens.ts"
    if (Test-Path $initScript) {
        npx ts-node $initScript
        Write-Host "   [OK] Lente por defecto re-inicializado" -ForegroundColor Green
    }
} catch {
    Write-Host "   [WARNING] Error: $_" -ForegroundColor Yellow
} finally {
    Pop-Location
}

# 4. Re-ejecutar tests
Write-Host "[4] Re-ejecutando tests..." -ForegroundColor Yellow
& (Join-Path $projectRoot "scripts\testing\test-plasma-completo.ps1")

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  RESET PLASMA COMPLETADO" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
