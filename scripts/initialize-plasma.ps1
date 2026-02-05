# Script de Inicialización PLASMA
# Ejecuta migraciones PLASMA e inicializa lente por defecto

$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PLASMA - INICIALIZACIÓN" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$projectRoot = $PSScriptRoot
$backendDir = Join-Path $projectRoot "backend"

# 1. Validar schema
Write-Host "[1] Validando schema de Prisma..." -ForegroundColor Yellow
Push-Location $projectRoot
try {
    npx prisma validate --schema=prisma/schema.prisma
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Schema válido" -ForegroundColor Green
    } else {
        Write-Host "   [ERROR] Schema inválido" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "   [ERROR] Error validando schema: $_" -ForegroundColor Red
    exit 1
} finally {
    Pop-Location
}

# 2. Ejecutar migraciones PLASMA
Write-Host "[2] Ejecutando migraciones PLASMA..." -ForegroundColor Yellow
Push-Location $projectRoot
try {
    $migrationOutput = npx prisma migrate dev --name add_plasma_improvements --schema=prisma/schema.prisma 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Migraciones aplicadas" -ForegroundColor Green
    } else {
        # Puede que ya estén aplicadas
        if ($migrationOutput -match "already applied" -or $migrationOutput -match "No migration") {
            Write-Host "   [OK] Migraciones ya aplicadas" -ForegroundColor Green
        } else {
            Write-Host "   [WARNING] Migración puede tener problemas" -ForegroundColor Yellow
            Write-Host "   Salida: $migrationOutput" -ForegroundColor Gray
        }
    }
} catch {
    Write-Host "   [ERROR] Error en migraciones: $_" -ForegroundColor Red
    exit 1
} finally {
    Pop-Location
}

# 3. Regenerar Prisma Client
Write-Host "[3] Regenerando Prisma Client..." -ForegroundColor Yellow
Push-Location $projectRoot
try {
    npx prisma generate --schema=prisma/schema.prisma
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Prisma Client regenerado" -ForegroundColor Green
    } else {
        Write-Host "   [ERROR] Error regenerando Prisma Client" -ForegroundColor Red
        exit 1
    }
} catch {
    Write-Host "   [ERROR] Error: $_" -ForegroundColor Red
    exit 1
} finally {
    Pop-Location
}

# 4. Inicializar lente por defecto
Write-Host "[4] Inicializando lente por defecto..." -ForegroundColor Yellow
$initScript = Join-Path $backendDir "src\scripts\initialize-default-lens.ts"
if (Test-Path $initScript) {
    Push-Location $projectRoot
    try {
        npx ts-node $initScript
        if ($LASTEXITCODE -eq 0) {
            Write-Host "   [OK] Lente por defecto inicializado" -ForegroundColor Green
        } else {
            Write-Host "   [WARNING] Error inicializando lente (puede que ya exista)" -ForegroundColor Yellow
        }
    } catch {
        Write-Host "   [WARNING] Error: $_" -ForegroundColor Yellow
    } finally {
        Pop-Location
    }
} else {
    Write-Host "   [WARNING] Script de inicialización no encontrado" -ForegroundColor Yellow
}

# 5. Verificar tablas
Write-Host "[5] Verificando tablas PLASMA..." -ForegroundColor Yellow
$schemaPath = Join-Path $projectRoot "prisma\schema.prisma"
$schemaContent = Get-Content $schemaPath -Raw
$tables = @("Evidence", "Lens", "AuditLog")
$allOk = $true
foreach ($table in $tables) {
    if ($schemaContent -match "model $table") {
        Write-Host "   [OK] Tabla $table definida" -ForegroundColor Green
    } else {
        Write-Host "   [ERROR] Tabla $table no encontrada" -ForegroundColor Red
        $allOk = $false
    }
}

if ($allOk) {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Green
    Write-Host "  INICIALIZACIÓN PLASMA COMPLETADA" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Green
} else {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Red
    Write-Host "  ERRORES EN INICIALIZACIÓN" -ForegroundColor Red
    Write-Host "========================================" -ForegroundColor Red
    exit 1
}

Write-Host ""
