# Script de Test Completo PLASMA
# Ejecuta todos los tests PLASMA: unitarios, integración y E2E

$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

param(
    [switch]$Unit,
    [switch]$Integration,
    [switch]$E2E,
    [switch]$Coverage,
    [switch]$Verbose
)

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PLASMA - TESTS COMPLETOS" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$ErrorActionPreference = "Stop"
# Obtener raíz del proyecto (subir dos niveles desde scripts/testing)
$projectRoot = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
$backendDir = Join-Path $projectRoot "backend"

# Si no se especifica nada, ejecutar todo
if (-not $Unit -and -not $Integration -and -not $E2E) {
    $Unit = $true
    $Integration = $true
    $E2E = $true
}

$totalTests = 0
$passedTests = 0
$failedTests = 0

# Función para ejecutar tests
function Run-TestSuite {
    param(
        [string]$Name,
        [string]$Command,
        [string]$WorkingDirectory = $backendDir,
        [switch]$Required
    )

    Write-Host "`n[$Name] Ejecutando tests..." -ForegroundColor Yellow
    
    Push-Location $WorkingDirectory
    try {
        if ($Verbose) {
            Write-Host "[$Name] Comando: $Command" -ForegroundColor Gray
        }

        $result = Invoke-Expression $Command
        $exitCode = $LASTEXITCODE

        if ($exitCode -eq 0) {
            Write-Host "[$Name] ✅ Tests pasaron" -ForegroundColor Green
            $script:passedTests++
            return $true
        } else {
            Write-Host "[$Name] ❌ Tests fallaron (código: $exitCode)" -ForegroundColor Red
            $script:failedTests++
            if ($Required) {
                exit $exitCode
            }
            return $false
        }
    } catch {
        Write-Host "[$Name] ❌ Error: $_" -ForegroundColor Red
        $script:failedTests++
        if ($Required) {
            exit 1
        }
        return $false
    } finally {
        Pop-Location
    }
}

# Verificar que estamos en la raíz
if (-not (Test-Path "backend") -or -not (Test-Path "prisma")) {
    Write-Host "ERROR: Este script debe ejecutarse desde la raíz del proyecto" -ForegroundColor Red
    exit 1
}

# Verificar que BD de pruebas está configurada
Write-Host "[0] Verificando configuración..." -ForegroundColor Yellow
$testEnvFile = Join-Path $backendDir ".env.test"
if (-not (Test-Path $backendDir)) {
    Write-Host "   [ERROR] Directorio backend no encontrado: $backendDir" -ForegroundColor Red
    exit 1
}
if (-not (Test-Path $testEnvFile)) {
    Write-Host "   [WARNING] .env.test no encontrado, creando..." -ForegroundColor Yellow
    $testEnvContent = @"
NODE_ENV=test
DATABASE_URL="postgresql://postgres:cosigein@localhost:5432/dobacksoft_test"
JWT_SECRET="test-jwt-secret-key-for-testing-only"
JWT_REFRESH_SECRET="test-refresh-secret-key-for-testing-only"
REDIS_URL="redis://localhost:6379/1"
PORT=9998
"@
    $testEnvContent | Out-File -FilePath $testEnvFile -Encoding UTF8
    Write-Host "   [OK] .env.test creado" -ForegroundColor Green
} else {
    Write-Host "   [OK] .env.test existe" -ForegroundColor Green
}

# Unit Tests
if ($Unit) {
    Write-Host "`n[UNIT TESTS] Ejecutando tests unitarios PLASMA..." -ForegroundColor Cyan
    
    $unitCommand = "npm test -- --testPathPattern='(LensService|AuditService|ConfidenceCalculation|EvidencePersistence)'"
    if ($Coverage) {
        $unitCommand += " -- --coverage --collectCoverageFrom='src/services/**/*.ts' --collectCoverageFrom='src/utils/confidenceCalculators.ts'"
    }
    if ($Verbose) {
        $unitCommand += " -- --verbose"
    }
    
    Run-TestSuite -Name "UNIT TESTS" -Command $unitCommand
    $totalTests++
}

# Integration Tests
if ($Integration) {
    Write-Host "`n[INTEGRATION TESTS] Ejecutando tests de integración PLASMA..." -ForegroundColor Cyan
    
    $integrationCommand = "npm test -- --testPathPattern='integration.*plasma'"
    if ($Coverage) {
        $integrationCommand += " -- --coverage"
    }
    if ($Verbose) {
        $integrationCommand += " -- --verbose"
    }
    
    Run-TestSuite -Name "INTEGRATION TESTS" -Command $integrationCommand
    $totalTests++
}

# E2E Tests
if ($E2E) {
    Write-Host "`n[E2E TESTS] Ejecutando tests E2E PLASMA..." -ForegroundColor Cyan
    
    Push-Location (Join-Path $projectRoot "tests")
    try {
        $e2eCommand = "npx playwright test e2e/plasma-*.spec.ts"
        if ($Verbose) {
            $e2eCommand += " --reporter=list"
        }
        
        Run-TestSuite -Name "E2E TESTS" -Command $e2eCommand -WorkingDirectory (Join-Path $projectRoot "tests")
        $totalTests++
    } finally {
        Pop-Location
    }
}

# Resumen
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  RESUMEN DE TESTS PLASMA" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Total de suites: $totalTests" -ForegroundColor White
Write-Host "✅ Pasaron: $passedTests" -ForegroundColor Green
Write-Host "❌ Fallaron: $failedTests" -ForegroundColor Red
Write-Host ""

if ($failedTests -eq 0) {
    Write-Host "🎉 ¡Todos los tests PLASMA pasaron!" -ForegroundColor Green
    exit 0
} else {
    Write-Host "⚠️  Algunos tests fallaron. Revisa los logs arriba." -ForegroundColor Yellow
    exit 1
}
