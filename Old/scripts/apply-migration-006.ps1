# Script para aplicar migration 006 - Casos de Estudio
# Fecha: 2026-01-13

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  APLICAR MIGRATION 006: Case Studies" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
Write-Host ""

$migrationFile = "database\migrations\006_create_case_studies.sql"

# Verificar que el archivo existe
if (-not (Test-Path $migrationFile)) {
    Write-Host "ERROR: No se encontro el archivo de migracion" -ForegroundColor Red
    Write-Host "   Ruta esperada: $migrationFile" -ForegroundColor Yellow
    exit 1
}

Write-Host "Archivo de migracion: $migrationFile" -ForegroundColor Green
Write-Host ""

# Pedir credenciales
Write-Host "Ingresa las credenciales de PostgreSQL:" -ForegroundColor Yellow
$dbUser = Read-Host "Usuario PostgreSQL (default: postgres)"
if ([string]::IsNullOrWhiteSpace($dbUser)) {
    $dbUser = "postgres"
}

$dbName = Read-Host "Nombre de la base de datos (default: dobacksoft)"
if ([string]::IsNullOrWhiteSpace($dbName)) {
    $dbName = "dobacksoft"
}

Write-Host ""
Write-Host "ADVERTENCIA: Esta migracion creara la tabla 'case_studies'" -ForegroundColor Yellow
Write-Host "    Si la tabla ya existe, se omitira (IF NOT EXISTS)" -ForegroundColor Yellow
Write-Host ""

$confirm = Read-Host "Continuar? (S/N)"
if ($confirm -ne "S" -and $confirm -ne "s") {
    Write-Host "Operacion cancelada" -ForegroundColor Red
    exit 0
}

Write-Host ""
Write-Host "Aplicando migracion..." -ForegroundColor Cyan

# Ejecutar psql
try {
    $env:PGPASSWORD = Read-Host -AsSecureString "Password de PostgreSQL"
    $BSTR = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($env:PGPASSWORD)
    $env:PGPASSWORD = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($BSTR)
    
    $result = psql -U $dbUser -d $dbName -f $migrationFile 2>&1
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "MIGRACION APLICADA CORRECTAMENTE" -ForegroundColor Green
        Write-Host ""
        Write-Host "Tabla creada: case_studies" -ForegroundColor Green
        Write-Host "Indices creados: 7" -ForegroundColor Green
        Write-Host "Triggers creados: 1" -ForegroundColor Green
        Write-Host ""
        Write-Host "Puedes verificar con:" -ForegroundColor Cyan
        Write-Host "   psql -U $dbUser -d $dbName -c ""\dt case_studies""" -ForegroundColor Gray
        Write-Host ""
    } else {
        Write-Host ""
        Write-Host "ERROR al aplicar la migracion" -ForegroundColor Red
        Write-Host ""
        Write-Host "Salida del comando:" -ForegroundColor Yellow
        Write-Host $result -ForegroundColor Gray
        Write-Host ""
        Write-Host "Posibles soluciones:" -ForegroundColor Cyan
        Write-Host "   1. Verifica que PostgreSQL este corriendo" -ForegroundColor Gray
        Write-Host "   2. Verifica usuario y password" -ForegroundColor Gray
        Write-Host "   3. Verifica que la base de datos '$dbName' existe" -ForegroundColor Gray
        Write-Host ""
        exit 1
    }
} catch {
    Write-Host ""
    Write-Host "ERROR CRITICO:" -ForegroundColor Red
    Write-Host $_.Exception.Message -ForegroundColor Yellow
    Write-Host ""
    exit 1
}

Write-Host "==========================================" -ForegroundColor Cyan
Write-Host "  MIGRACION COMPLETADA" -ForegroundColor Cyan
Write-Host "==========================================" -ForegroundColor Cyan
