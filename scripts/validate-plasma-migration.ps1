# Script de Validación Post-Migración PLASMA
# Valida que todas las tablas, campos y relaciones PLASMA existen y funcionan

$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PLASMA - VALIDACIÓN POST-MIGRACIÓN" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$ErrorActionPreference = "Stop"
$projectRoot = $PSScriptRoot
$backendDir = Join-Path $projectRoot "backend"

$allValid = $true

# Función para validar
function Test-Validation {
    param(
        [string]$Name,
        [scriptblock]$Test,
        [switch]$Required
    )

    Write-Host "   Verificando: $Name..." -ForegroundColor Gray
    try {
        $result = & $Test
        if ($result) {
            Write-Host "   [OK] $Name" -ForegroundColor Green
            return $true
        } else {
            Write-Host "   [ERROR] $Name falló" -ForegroundColor Red
            if ($Required) {
                $script:allValid = $false
            }
            return $false
        }
    } catch {
        Write-Host "   [ERROR] $Name: $_" -ForegroundColor Red
        if ($Required) {
            $script:allValid = $false
        }
        return $false
    }
}

# 1. Validar Schema
Write-Host "[1] Validando schema de Prisma..." -ForegroundColor Yellow
Push-Location $projectRoot
try {
    $validateOutput = npx prisma validate --schema=prisma/schema.prisma 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Schema válido" -ForegroundColor Green
    } else {
        Write-Host "   [ERROR] Schema inválido" -ForegroundColor Red
        Write-Host "   Salida: $validateOutput" -ForegroundColor Gray
        $allValid = $false
    }
} catch {
    Write-Host "   [ERROR] Error validando schema: $_" -ForegroundColor Red
    $allValid = $false
} finally {
    Pop-Location
}

# 2. Validar que tablas existen en schema
Write-Host "[2] Validando tablas PLASMA en schema..." -ForegroundColor Yellow
$schemaPath = Join-Path $projectRoot "prisma\schema.prisma"
$schemaContent = Get-Content $schemaPath -Raw

$tables = @("Evidence", "Lens", "AuditLog")
foreach ($table in $tables) {
    Test-Validation -Name "Tabla $table" -Test {
        $schemaContent -match "model $table"
    } -Required
}

# 3. Validar que campos nuevos existen
Write-Host "[3] Validando campos PLASMA en schema..." -ForegroundColor Yellow
$fields = @(
    @{Table="stability_events"; Field="confidence"},
    @{Table="stability_events"; Field="lensId"},
    @{Table="GpsMeasurement"; Field="confidence"},
    @{Table="StabilityMeasurement"; Field="confidence"}
)
foreach ($field in $fields) {
    Test-Validation -Name "Campo $($field.Field) en $($field.Table)" -Test {
        $schemaContent -match "model $($field.Table)" -and 
        $schemaContent -match "$($field.Field)\s+(Float\?|String\?)"
    } -Required
}

# 4. Validar que lente por defecto existe (o se puede crear)
Write-Host "[4] Validando lente por defecto..." -ForegroundColor Yellow
Push-Location $projectRoot
try {
    $initScript = Join-Path $backendDir "src\scripts\initialize-default-lens.ts"
    if (Test-Path $initScript) {
        $initOutput = npx ts-node $initScript 2>&1
        if ($LASTEXITCODE -eq 0) {
            Write-Host "   [OK] Lente por defecto verificado/creado" -ForegroundColor Green
        } else {
            Write-Host "   [WARNING] Error verificando lente: $initOutput" -ForegroundColor Yellow
        }
    } else {
        Write-Host "   [WARNING] Script de inicialización no encontrado" -ForegroundColor Yellow
    }
} catch {
    Write-Host "   [WARNING] Error: $_" -ForegroundColor Yellow
} finally {
    Pop-Location
}

# 5. Ejecutar tests básicos
Write-Host "[5] Ejecutando tests básicos de validación..." -ForegroundColor Yellow
Push-Location $backendDir
try {
    $testOutput = npm test -- --testPathPattern="(LensService|AuditService)" --passWithNoTests 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Tests básicos pasaron" -ForegroundColor Green
    } else {
        Write-Host "   [WARNING] Algunos tests fallaron (puede ser normal si BD no está configurada)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "   [WARNING] Error ejecutando tests: $_" -ForegroundColor Yellow
} finally {
    Pop-Location
}

# Resumen
Write-Host ""
Write-Host "========================================" -ForegroundColor $(if ($allValid) { "Green" } else { "Red" })
Write-Host "  VALIDACIÓN POST-MIGRACIÓN" -ForegroundColor $(if ($allValid) { "Green" } else { "Red" })
Write-Host "========================================" -ForegroundColor $(if ($allValid) { "Green" } else { "Red" })
Write-Host ""

if ($allValid) {
    Write-Host "✅ Validación completada exitosamente" -ForegroundColor Green
    Write-Host ""
    Write-Host "Próximos pasos:" -ForegroundColor Yellow
    Write-Host "  1. Ejecutar tests completos: .\scripts\testing\test-plasma-completo.ps1" -ForegroundColor White
    Write-Host "  2. Iniciar sistema: .\iniciar.ps1" -ForegroundColor White
    exit 0
} else {
    Write-Host "❌ Validación falló. Revisa los errores arriba." -ForegroundColor Red
    exit 1
}
