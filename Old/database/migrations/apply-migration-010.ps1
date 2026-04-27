# ============================================
# Script de Aplicacion: Migracion 010
# ============================================
# Hace el campo notes obligatorio en evaluations
# Autor: Sistema DobackSoft
# Fecha: 2026-01-13

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  MIGRACION 010: notes NOT NULL" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# ============================================
# CONFIGURACION
# ============================================

$MIGRATION_FILE = Join-Path $PSScriptRoot "010_fix_evaluations_notes_not_null.sql"
$BACKUP_DIR = Join-Path $PSScriptRoot "..\backups"
$TIMESTAMP = Get-Date -Format "yyyyMMdd_HHmmss"

# Variables de base de datos (leer de .env si existe)
$ENV_FILE = Join-Path $PSScriptRoot "..\..\backend\.env"

if (Test-Path $ENV_FILE) {
    Write-Host "[INFO] Leyendo configuracion desde .env..." -ForegroundColor Yellow
    Get-Content $ENV_FILE | ForEach-Object {
        if ($_ -match '^DATABASE_URL=postgresql://([^:]+):([^@]+)@([^:]+):(\d+)/(.+)$') {
            $env:PGUSER = $matches[1]
            $env:PGPASSWORD = $matches[2]
            $env:PGHOST = $matches[3]
            $env:PGPORT = $matches[4]
            $env:PGDATABASE = $matches[5]
        }
    }
}

# Valores por defecto si no se encontraron en .env
if (-not $env:PGHOST) { $env:PGHOST = "localhost" }
if (-not $env:PGPORT) { $env:PGPORT = "5432" }
if (-not $env:PGDATABASE) { $env:PGDATABASE = "doback_db" }
if (-not $env:PGUSER) { $env:PGUSER = "doback_user" }

Write-Host "[INFO] Configuracion de conexion:" -ForegroundColor Cyan
Write-Host "   Host: $env:PGHOST" -ForegroundColor Gray
Write-Host "   Port: $env:PGPORT" -ForegroundColor Gray
Write-Host "   Database: $env:PGDATABASE" -ForegroundColor Gray
Write-Host "   User: $env:PGUSER" -ForegroundColor Gray
Write-Host ""

# ============================================
# VERIFICACIONES PREVIAS
# ============================================

Write-Host "[CHECK] Verificaciones previas..." -ForegroundColor Yellow
Write-Host ""

# Verificar que existe psql
if (-not (Get-Command psql -ErrorAction SilentlyContinue)) {
    Write-Host "[ERROR] psql no esta instalado o no esta en PATH" -ForegroundColor Red
    Write-Host "   Instala PostgreSQL client y asegurate de que esta en PATH" -ForegroundColor Red
    exit 1
}

Write-Host "[OK] psql encontrado" -ForegroundColor Green

# Verificar que existe el archivo de migracion
if (-not (Test-Path $MIGRATION_FILE)) {
    Write-Host "[ERROR] No se encuentra el archivo de migracion" -ForegroundColor Red
    Write-Host "   Ruta esperada: $MIGRATION_FILE" -ForegroundColor Red
    exit 1
}

Write-Host "[OK] Archivo de migracion encontrado" -ForegroundColor Green

# Verificar conexion a base de datos
Write-Host "[CHECK] Probando conexion a base de datos..." -ForegroundColor Yellow
$testQuery = "SELECT 1;"
$testResult = psql -t -c $testQuery 2>&1

if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] No se pudo conectar a la base de datos" -ForegroundColor Red
    Write-Host "   Detalles: $testResult" -ForegroundColor Red
    Write-Host ""
    Write-Host "[TIP] Soluciones posibles:" -ForegroundColor Yellow
    Write-Host "   1. Verifica que PostgreSQL este ejecutandose" -ForegroundColor Gray
    Write-Host "   2. Verifica las credenciales en backend/.env" -ForegroundColor Gray
    Write-Host "   3. Verifica que el usuario tiene permisos" -ForegroundColor Gray
    exit 1
}

Write-Host "[OK] Conexion exitosa" -ForegroundColor Green
Write-Host ""

# ============================================
# ESTADO ACTUAL
# ============================================

Write-Host "[INFO] Consultando estado actual..." -ForegroundColor Yellow
Write-Host ""

# Contar evaluaciones totales
$countQuery = "SELECT COUNT(*) FROM evaluations;"
$totalCount = psql -t -c $countQuery 2>&1 | ForEach-Object { $_.Trim() }

if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] No se pudo consultar la tabla evaluations" -ForegroundColor Red
    Write-Host "   La tabla existe?" -ForegroundColor Red
    exit 1
}

Write-Host "   Total de evaluaciones: $totalCount" -ForegroundColor Cyan

# Contar evaluaciones con notes NULL
$nullQuery = "SELECT COUNT(*) FROM evaluations WHERE notes IS NULL;"
$nullCount = psql -t -c $nullQuery 2>&1 | ForEach-Object { $_.Trim() }

Write-Host "   Evaluaciones con notes NULL: $nullCount" -ForegroundColor Cyan

# Verificar si ya se aplico (is_nullable = NO)
$checkQuery = "SELECT is_nullable FROM information_schema.columns WHERE table_name = 'evaluations' AND column_name = 'notes';"
$isNullable = psql -t -c $checkQuery 2>&1 | ForEach-Object { $_.Trim() }

Write-Host "   Campo notes permite NULL: $isNullable" -ForegroundColor Cyan
Write-Host ""

if ($isNullable -eq "NO") {
    Write-Host "[WARN] La migracion ya parece estar aplicada (notes = NOT NULL)" -ForegroundColor Yellow
    Write-Host ""
    $confirm = Read-Host "Deseas continuar de todas formas? (s/N)"
    if ($confirm -ne "s" -and $confirm -ne "S") {
        Write-Host "[CANCELLED] Operacion cancelada por el usuario" -ForegroundColor Red
        exit 0
    }
}

# ============================================
# BACKUP (OPCIONAL)
# ============================================

Write-Host "[BACKUP] Deseas crear un backup antes de aplicar la migracion?" -ForegroundColor Yellow
$createBackup = Read-Host "   (S/n)"

if ($createBackup -ne "n" -and $createBackup -ne "N") {
    Write-Host "   Creando backup de la tabla evaluations..." -ForegroundColor Yellow
    
    # Crear directorio de backups si no existe
    if (-not (Test-Path $BACKUP_DIR)) {
        New-Item -ItemType Directory -Path $BACKUP_DIR | Out-Null
    }
    
    $BACKUP_FILE = Join-Path $BACKUP_DIR "evaluations_backup_$TIMESTAMP.sql"
    
    # Exportar tabla evaluations
    pg_dump -t evaluations -f $BACKUP_FILE 2>&1 | Out-Null
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Backup creado: $BACKUP_FILE" -ForegroundColor Green
    } else {
        Write-Host "   [WARN] No se pudo crear el backup, pero continuaremos..." -ForegroundColor Yellow
    }
    Write-Host ""
}

# ============================================
# CONFIRMACION FINAL
# ============================================

Write-Host "[CONFIRM] CONFIRMACION FINAL" -ForegroundColor Yellow
Write-Host "   Esta migracion hara lo siguiente:" -ForegroundColor Gray
Write-Host "   1. Actualizara $nullCount registros con notes NULL" -ForegroundColor Gray
Write-Host "   2. Hara el campo 'notes' obligatorio (NOT NULL)" -ForegroundColor Gray
Write-Host "   3. Bloqueara la tabla por algunos milisegundos" -ForegroundColor Gray
Write-Host ""
$finalConfirm = Read-Host "Proceder con la migracion? (s/N)"

if ($finalConfirm -ne "s" -and $finalConfirm -ne "S") {
    Write-Host "[CANCELLED] Migracion cancelada por el usuario" -ForegroundColor Red
    exit 0
}

Write-Host ""

# ============================================
# APLICAR MIGRACION
# ============================================

Write-Host "[RUNNING] Aplicando migracion 010..." -ForegroundColor Cyan
Write-Host ""

# Ejecutar migracion
$result = psql -f $MIGRATION_FILE 2>&1

if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] La migracion fallo" -ForegroundColor Red
    Write-Host ""
    Write-Host "Detalles del error:" -ForegroundColor Yellow
    Write-Host $result -ForegroundColor Red
    Write-Host ""
    
    if (Test-Path $BACKUP_FILE) {
        Write-Host "[TIP] Puedes restaurar el backup con:" -ForegroundColor Yellow
        Write-Host "   psql -f $BACKUP_FILE" -ForegroundColor Gray
    }
    
    exit 1
}

# Mostrar resultado (incluye los NOTICE de la migracion)
Write-Host $result
Write-Host ""

# ============================================
# VERIFICACION POST-MIGRACION
# ============================================

Write-Host "[CHECK] Verificacion post-migracion..." -ForegroundColor Yellow
Write-Host ""

# Verificar is_nullable
$isNullableAfter = psql -t -c $checkQuery 2>&1 | ForEach-Object { $_.Trim() }
Write-Host "   Campo notes permite NULL: $isNullableAfter" -ForegroundColor Cyan

# Verificar count NULL
$nullCountAfter = psql -t -c $nullQuery 2>&1 | ForEach-Object { $_.Trim() }
Write-Host "   Evaluaciones con notes NULL: $nullCountAfter" -ForegroundColor Cyan
Write-Host ""

# ============================================
# RESULTADO FINAL
# ============================================

if ($isNullableAfter -eq "NO" -and $nullCountAfter -eq "0") {
    Write-Host "================================================" -ForegroundColor Green
    Write-Host "  [SUCCESS] MIGRACION 010 APLICADA EXITOSAMENTE" -ForegroundColor Green
    Write-Host "================================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "[OK] El campo 'notes' ahora es obligatorio (NOT NULL)" -ForegroundColor Green
    Write-Host "[OK] Todos los registros tienen notas validas" -ForegroundColor Green
    Write-Host "[OK] Backend y base de datos estan alineados" -ForegroundColor Green
    Write-Host ""
    
    if (Test-Path $BACKUP_FILE) {
        Write-Host "[INFO] Backup disponible en: $BACKUP_FILE" -ForegroundColor Cyan
    }
    
    Write-Host ""
    Write-Host "[NEXT] Proximos pasos:" -ForegroundColor Yellow
    Write-Host "   1. Reiniciar el backend si esta ejecutandose" -ForegroundColor Gray
    Write-Host "   2. Probar crear una evaluacion desde el frontend" -ForegroundColor Gray
    Write-Host "   3. Verificar que la validacion funciona correctamente" -ForegroundColor Gray
    Write-Host ""
    
    exit 0
} else {
    Write-Host "================================================" -ForegroundColor Red
    Write-Host "  [WARN] MIGRACION APLICADA PERO CON ADVERTENCIAS" -ForegroundColor Red
    Write-Host "================================================" -ForegroundColor Red
    Write-Host ""
    Write-Host "[WARN] is_nullable: $isNullableAfter (esperado: NO)" -ForegroundColor Yellow
    Write-Host "[WARN] Registros NULL: $nullCountAfter (esperado: 0)" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "[TIP] Ejecuta manualmente las queries de verificacion del README_010.md" -ForegroundColor Yellow
    Write-Host ""
    
    exit 1
}
