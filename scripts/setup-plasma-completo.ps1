# Script de Setup Automático Completo PLASMA
# Configura todo el entorno desde cero: dependencias, BD, migraciones, lente, datos de prueba

# Configurar UTF-8
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PLASMA - SETUP AUTOMÁTICO COMPLETO" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$ErrorActionPreference = "Stop"
$projectRoot = $PSScriptRoot
$backendDir = Join-Path $projectRoot "backend"
$frontendDir = Join-Path $projectRoot "frontend"

# Función para verificar comando
function Test-Command {
    param([string]$Command)
    try {
        $null = Get-Command $Command -ErrorAction Stop
        return $true
    } catch {
        return $false
    }
}

# Función para ejecutar comando con manejo de errores
function Invoke-SafeCommand {
    param(
        [string]$Name,
        [string]$Command,
        [string]$WorkingDirectory = $projectRoot,
        [switch]$Required
    )
    
    Write-Host "   Ejecutando: $Name..." -ForegroundColor Gray
    Push-Location $WorkingDirectory
    try {
        $output = Invoke-Expression $Command 2>&1
        if ($LASTEXITCODE -eq 0 -or $LASTEXITCODE -eq $null) {
            Write-Host "   [OK] $Name completado" -ForegroundColor Green
            return $true
        } else {
            Write-Host "   [ERROR] $Name falló (código: $LASTEXITCODE)" -ForegroundColor Red
            if ($Required) {
                Write-Host "   Salida: $output" -ForegroundColor Gray
                exit 1
            }
            return $false
        }
    } catch {
        Write-Host "   [ERROR] $Name falló: $_" -ForegroundColor Red
        if ($Required) {
            exit 1
        }
        return $false
    } finally {
        Pop-Location
    }
}

# ============================================
# FASE 1: Verificar Prerrequisitos
# ============================================
Write-Host "[FASE 1] Verificando prerrequisitos..." -ForegroundColor Yellow

# Node.js
Write-Host "   Verificando Node.js..." -ForegroundColor Gray
if (Test-Command "node") {
    $nodeVersion = node --version
    Write-Host "   [OK] Node.js $nodeVersion" -ForegroundColor Green
} else {
    Write-Host "   [ERROR] Node.js no está instalado" -ForegroundColor Red
    Write-Host "   Instala desde: https://nodejs.org/" -ForegroundColor Yellow
    exit 1
}

# npm
Write-Host "   Verificando npm..." -ForegroundColor Gray
if (Test-Command "npm") {
    $npmVersion = npm --version
    Write-Host "   [OK] npm $npmVersion" -ForegroundColor Green
} else {
    Write-Host "   [ERROR] npm no está instalado" -ForegroundColor Red
    exit 1
}

# PostgreSQL (verificar conexión)
Write-Host "   Verificando PostgreSQL..." -ForegroundColor Gray
$pgTest = Test-Path (Get-Command psql -ErrorAction SilentlyContinue)
if ($pgTest) {
    Write-Host "   [OK] PostgreSQL CLI disponible" -ForegroundColor Green
} else {
    Write-Host "   [WARNING] PostgreSQL CLI no encontrado (puede estar instalado pero no en PATH)" -ForegroundColor Yellow
}

# Verificar que podemos conectar a BD
$envFile = Join-Path $backendDir ".env"
if (Test-Path $envFile) {
    $envContent = Get-Content $envFile -Raw
    if ($envContent -match 'DATABASE_URL="([^"]+)"') {
        $dbUrl = $matches[1]
        Write-Host "   [INFO] DATABASE_URL encontrado en .env" -ForegroundColor Gray
    }
}

Write-Host ""

# ============================================
# FASE 2: Instalar Dependencias
# ============================================
Write-Host "[FASE 2] Instalando dependencias..." -ForegroundColor Yellow

# Backend
Write-Host "   Instalando dependencias del backend..." -ForegroundColor Gray
if (-not (Test-Path (Join-Path $backendDir "node_modules"))) {
    Invoke-SafeCommand -Name "Backend npm install" -Command "npm install" -WorkingDirectory $backendDir -Required
} else {
    Write-Host "   [OK] Dependencias del backend ya instaladas" -ForegroundColor Green
}

# Frontend
Write-Host "   Instalando dependencias del frontend..." -ForegroundColor Gray
if (-not (Test-Path (Join-Path $frontendDir "node_modules"))) {
    Invoke-SafeCommand -Name "Frontend npm install" -Command "npm install --legacy-peer-deps" -WorkingDirectory $frontendDir -Required
} else {
    Write-Host "   [OK] Dependencias del frontend ya instaladas" -ForegroundColor Green
}

Write-Host ""

# ============================================
# FASE 3: Configurar Base de Datos de Pruebas
# ============================================
Write-Host "[FASE 3] Configurando base de datos de pruebas..." -ForegroundColor Yellow

# Verificar .env.test existe o crearlo
$testEnvFile = Join-Path $backendDir ".env.test"
if (-not (Test-Path $testEnvFile)) {
    Write-Host "   Creando .env.test..." -ForegroundColor Gray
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
    Write-Host "   [OK] .env.test ya existe" -ForegroundColor Green
}

Write-Host ""

# ============================================
# FASE 4: Ejecutar Migraciones
# ============================================
Write-Host "[FASE 4] Ejecutando migraciones..." -ForegroundColor Yellow

# Validar schema
Write-Host "   Validando schema de Prisma..." -ForegroundColor Gray
Invoke-SafeCommand -Name "Prisma validate" -Command "npx prisma validate --schema=prisma/schema.prisma" -Required

# Generar Prisma Client
Write-Host "   Generando Prisma Client..." -ForegroundColor Gray
Invoke-SafeCommand -Name "Prisma generate" -Command "npx prisma generate --schema=prisma/schema.prisma" -Required

# Ejecutar migraciones (usar BD de desarrollo, no de pruebas para setup inicial)
Write-Host "   Ejecutando migraciones en BD de desarrollo..." -ForegroundColor Gray
$migrationResult = Invoke-SafeCommand -Name "Prisma migrate" -Command "npx prisma migrate dev --name add_plasma_improvements --schema=prisma/schema.prisma" -Required:$false
if (-not $migrationResult) {
    Write-Host "   [WARNING] Migración puede que ya esté aplicada o haya errores" -ForegroundColor Yellow
    Write-Host "   Verificando estado de migraciones..." -ForegroundColor Gray
    Invoke-SafeCommand -Name "Prisma migrate status" -Command "npx prisma migrate status --schema=prisma/schema.prisma" -Required:$false
}

Write-Host ""

# ============================================
# FASE 5: Inicializar Lente por Defecto
# ============================================
Write-Host "[FASE 5] Inicializando lente por defecto..." -ForegroundColor Yellow

Write-Host "   Ejecutando script de inicialización..." -ForegroundColor Gray
$initScript = Join-Path $backendDir "src\scripts\initialize-default-lens.ts"
if (Test-Path $initScript) {
    Invoke-SafeCommand -Name "Initialize default lens" -Command "npx ts-node $initScript" -WorkingDirectory $projectRoot -Required:$false
} else {
    Write-Host "   [WARNING] Script de inicialización no encontrado: $initScript" -ForegroundColor Yellow
    Write-Host "   Se creará automáticamente al ejecutar el sistema" -ForegroundColor Gray
}

Write-Host ""

# ============================================
# FASE 6: Crear Datos de Prueba (Opcional)
# ============================================
Write-Host "[FASE 6] Creando datos de prueba..." -ForegroundColor Yellow

Write-Host "   [INFO] Los datos de prueba se crearán automáticamente en los tests" -ForegroundColor Gray
Write-Host "   [INFO] Usa testDatabase.ts para crear datos de prueba en tests" -ForegroundColor Gray

Write-Host ""

# ============================================
# FASE 7: Verificación Final
# ============================================
Write-Host "[FASE 7] Verificando instalación..." -ForegroundColor Yellow

# Verificar que Prisma Client se generó
$prismaClientPath = Join-Path $backendDir "node_modules\@prisma\client"
if (Test-Path $prismaClientPath) {
    Write-Host "   [OK] Prisma Client generado" -ForegroundColor Green
} else {
    Write-Host "   [WARNING] Prisma Client no encontrado" -ForegroundColor Yellow
}

# Verificar que tablas nuevas existen (consultando schema)
Write-Host "   Verificando tablas PLASMA en schema..." -ForegroundColor Gray
$schemaPath = Join-Path $projectRoot "prisma\schema.prisma"
$schemaContent = Get-Content $schemaPath -Raw
$tables = @("Evidence", "Lens", "AuditLog")
foreach ($table in $tables) {
    if ($schemaContent -match "model $table") {
        Write-Host "   [OK] Tabla $table definida en schema" -ForegroundColor Green
    } else {
        Write-Host "   [ERROR] Tabla $table no encontrada en schema" -ForegroundColor Red
    }
}

# Verificar campos nuevos
$fields = @(
    @{Table="stability_events"; Field="confidence"},
    @{Table="stability_events"; Field="lensId"},
    @{Table="GpsMeasurement"; Field="confidence"},
    @{Table="StabilityMeasurement"; Field="confidence"}
)
foreach ($field in $fields) {
    if ($schemaContent -match "model $($field.Table)" -and $schemaContent -match "$($field.Field)\s+Float\?") {
        Write-Host "   [OK] Campo $($field.Field) en $($field.Table)" -ForegroundColor Green
    } else {
        Write-Host "   [WARNING] Campo $($field.Field) en $($field.Table) no verificado" -ForegroundColor Yellow
    }
}

Write-Host ""

# ============================================
# RESUMEN FINAL
# ============================================
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  SETUP PLASMA COMPLETADO" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "Próximos pasos:" -ForegroundColor Yellow
Write-Host "  1. Ejecutar tests: .\scripts\testing\test-plasma-completo.ps1" -ForegroundColor White
Write-Host "  2. Validar migración: .\scripts\validate-plasma-migration.ps1" -ForegroundColor White
Write-Host "  3. Iniciar sistema: .\iniciar.ps1" -ForegroundColor White
Write-Host ""
Write-Host "Documentación:" -ForegroundColor Yellow
Write-Host "  - docs/AUDITORIA_PLASMA/GUIA_MIGRACION.md" -ForegroundColor Gray
Write-Host "  - docs/AUDITORIA_PLASMA/README_IMPLEMENTACION.md" -ForegroundColor Gray
Write-Host ""
