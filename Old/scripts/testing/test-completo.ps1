# Script de Testing Completo - DobackSoft
# Ejecuta todos los tests: unitarios, integración y E2E

param(
    [switch]$Backend,
    [switch]$Frontend,
    [switch]$E2E,
    [switch]$Coverage,
    [switch]$Watch,
    [switch]$Verbose
)

$ErrorActionPreference = "Stop"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DOBACKSOFT - TESTING COMPLETO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Si no se especifica nada, ejecutar todo
if (-not $Backend -and -not $Frontend -and -not $E2E) {
    $Backend = $true
    $Frontend = $true
    $E2E = $true
}

$totalTests = 0
$passedTests = 0
$failedTests = 0

# Función para ejecutar tests
function Run-Tests {
    param(
        [string]$Name,
        [string]$Path,
        [string]$Command,
        [switch]$Required
    )

    Write-Host "`n[$Name] Ejecutando tests..." -ForegroundColor Yellow
    
    if (-not (Test-Path $Path)) {
        Write-Host "[$Name] ERROR: Directorio no encontrado: $Path" -ForegroundColor Red
        if ($Required) {
            exit 1
        }
        return $false
    }

    Push-Location $Path

    try {
        if ($Verbose) {
            Write-Host "[$Name] Comando: $Command" -ForegroundColor Gray
        }

        $result = Invoke-Expression $Command
        $exitCode = $LASTEXITCODE

        if ($exitCode -eq 0) {
            Write-Host "[$Name] ✅ Tests pasaron correctamente" -ForegroundColor Green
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
        Write-Host "[$Name] ❌ Error ejecutando tests: $_" -ForegroundColor Red
        $script:failedTests++
        if ($Required) {
            exit 1
        }
        return $false
    } finally {
        Pop-Location
    }
}

# Verificar que estamos en la raíz del proyecto
if (-not (Test-Path "backend") -or -not (Test-Path "frontend")) {
    Write-Host "ERROR: Este script debe ejecutarse desde la raíz del proyecto" -ForegroundColor Red
    exit 1
}

# Backend Tests
if ($Backend) {
    $backendCommand = "npm test"
    if ($Coverage) {
        $backendCommand += " -- --coverage"
    }
    if ($Watch) {
        $backendCommand = "npm run test:watch"
    }
    if ($Verbose) {
        $backendCommand += " -- --verbose"
    }

    Run-Tests -Name "BACKEND" -Path "backend" -Command $backendCommand -Required
    $totalTests++
}

# Frontend Tests
if ($Frontend) {
    $frontendCommand = "npm test"
    if ($Coverage) {
        $frontendCommand += " -- --coverage"
    }
    if ($Watch) {
        $frontendCommand = "npm test -- --watch"
    }
    if ($Verbose) {
        $frontendCommand += " -- --verbose"
    }

    Run-Tests -Name "FRONTEND" -Path "frontend" -Command $frontendCommand -Required
    $totalTests++
}

# E2E Tests
if ($E2E) {
    Write-Host "`n[E2E] Verificando Playwright..." -ForegroundColor Yellow
    
    Push-Location "frontend"
    try {
        # Verificar si Playwright está instalado
        $playwrightInstalled = Test-Path "node_modules/@playwright/test"
        if (-not $playwrightInstalled) {
            Write-Host "[E2E] Instalando Playwright..." -ForegroundColor Yellow
            npm run test:install
        }

        $e2eCommand = "npx playwright test"
        if ($Verbose) {
            $e2eCommand += " --reporter=list"
        }

        Run-Tests -Name "E2E" -Path "frontend" -Command $e2eCommand
        $totalTests++
    } finally {
        Pop-Location
    }
}

# Resumen
Write-Host "`n========================================" -ForegroundColor Cyan
Write-Host "  RESUMEN DE TESTS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "Total de suites: $totalTests" -ForegroundColor White
Write-Host "✅ Pasaron: $passedTests" -ForegroundColor Green
Write-Host "❌ Fallaron: $failedTests" -ForegroundColor Red
Write-Host ""

if ($failedTests -eq 0) {
    Write-Host "🎉 ¡Todos los tests pasaron!" -ForegroundColor Green
    exit 0
} else {
    Write-Host "⚠️  Algunos tests fallaron. Revisa los logs arriba." -ForegroundColor Yellow
    exit 1
}
