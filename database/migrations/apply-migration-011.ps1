# ============================================
# Script de Aplicacion: Migracion 011
# ============================================
# Sistema de Ejercicios de Estudiantes
# Autor: Sistema DobackSoft
# Fecha: 2026-01-13

Write-Host "================================================" -ForegroundColor Cyan
Write-Host "  MIGRACION 011: Sistema de Ejercicios" -ForegroundColor Cyan
Write-Host "================================================" -ForegroundColor Cyan
Write-Host ""

# ============================================
# CONFIGURACION
# ============================================

$MIGRATION_FILE = Join-Path $PSScriptRoot "011_add_student_exercises.sql"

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
# APLICAR MIGRACION
# ============================================

Write-Host "[RUNNING] Aplicando migracion 011..." -ForegroundColor Cyan
Write-Host ""

# Ejecutar migracion
$result = psql -f $MIGRATION_FILE 2>&1

if ($LASTEXITCODE -ne 0) {
    Write-Host "[ERROR] La migracion fallo" -ForegroundColor Red
    Write-Host ""
    Write-Host "Detalles del error:" -ForegroundColor Yellow
    Write-Host $result -ForegroundColor Red
    Write-Host ""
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

# Verificar que la tabla student_exercises existe
$checkTable = "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_name = 'student_exercises');"
$tableExists = psql -t -c $checkTable 2>&1 | ForEach-Object { $_.Trim() }
Write-Host "   Tabla student_exercises existe: $tableExists" -ForegroundColor Cyan

# Verificar campo correct_answers
$checkField = "SELECT EXISTS (SELECT FROM information_schema.columns WHERE table_name = 'case_studies' AND column_name = 'correct_answers');"
$fieldExists = psql -t -c $checkField 2>&1 | ForEach-Object { $_.Trim() }
Write-Host "   Campo correct_answers existe: $fieldExists" -ForegroundColor Cyan

# Verificar campo exercise_id
$checkExerciseId = "SELECT EXISTS (SELECT FROM information_schema.columns WHERE table_name = 'evaluations' AND column_name = 'exercise_id');"
$exerciseIdExists = psql -t -c $checkExerciseId 2>&1 | ForEach-Object { $_.Trim() }
Write-Host "   Campo exercise_id existe: $exerciseIdExists" -ForegroundColor Cyan
Write-Host ""

# ============================================
# RESULTADO FINAL
# ============================================

if ($tableExists -eq "t" -and $fieldExists -eq "t" -and $exerciseIdExists -eq "t") {
    Write-Host "================================================" -ForegroundColor Green
    Write-Host "  [SUCCESS] MIGRACION 011 APLICADA EXITOSAMENTE" -ForegroundColor Green
    Write-Host "================================================" -ForegroundColor Green
    Write-Host ""
    Write-Host "[OK] Campo correct_answers agregado a case_studies" -ForegroundColor Green
    Write-Host "[OK] Tabla student_exercises creada" -ForegroundColor Green
    Write-Host "[OK] Campo exercise_id agregado a evaluations" -ForegroundColor Green
    Write-Host "[OK] Indices y triggers creados" -ForegroundColor Green
    Write-Host ""
    Write-Host "[NEXT] Proximos pasos:" -ForegroundColor Yellow
    Write-Host "   1. Reiniciar el backend si esta ejecutandose" -ForegroundColor Gray
    Write-Host "   2. Probar crear un caso de estudio con ejercicio" -ForegroundColor Gray
    Write-Host "   3. Probar hacer un ejercicio como estudiante" -ForegroundColor Gray
    Write-Host ""
    
    exit 0
} else {
    Write-Host "================================================" -ForegroundColor Red
    Write-Host "  [WARN] MIGRACION APLICADA PERO CON ADVERTENCIAS" -ForegroundColor Red
    Write-Host "================================================" -ForegroundColor Red
    Write-Host ""
    Write-Host "[WARN] Tabla student_exercises: $tableExists (esperado: t)" -ForegroundColor Yellow
    Write-Host "[WARN] Campo correct_answers: $fieldExists (esperado: t)" -ForegroundColor Yellow
    Write-Host "[WARN] Campo exercise_id: $exerciseIdExists (esperado: t)" -ForegroundColor Yellow
    Write-Host ""
    
    exit 1
}
