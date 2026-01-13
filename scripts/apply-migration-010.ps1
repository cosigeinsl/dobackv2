# Script para aplicar migración 010: training_metadata
# Fecha: 2026-01-13
# Fase 6: Training Metadata

Write-Host "=== APLICAR MIGRACIÓN 010: training_metadata ===" -ForegroundColor Cyan
Write-Host ""

# Verificar archivo de migración
$migrationFile = "database\migrations\010_add_training_metadata_to_sessions.sql"
if (-not (Test-Path $migrationFile)) {
    Write-Host "❌ Error: Archivo de migración no encontrado: $migrationFile" -ForegroundColor Red
    exit 1
}

Write-Host "✅ Archivo de migración encontrado" -ForegroundColor Green
Write-Host ""

# Leer DATABASE_URL
$envFile = "backend\.env"
if (-not (Test-Path $envFile)) {
    Write-Host "❌ Error: Archivo .env no encontrado: $envFile" -ForegroundColor Red
    exit 1
}

Write-Host "📝 Leyendo configuración de base de datos..." -ForegroundColor Yellow
$envContent = Get-Content $envFile
$databaseUrl = ($envContent | Select-String -Pattern "DATABASE_URL=(.+)").Matches.Groups[1].Value

if (-not $databaseUrl) {
    Write-Host "❌ Error: DATABASE_URL no encontrada en .env" -ForegroundColor Red
    exit 1
}

Write-Host "✅ DATABASE_URL encontrada" -ForegroundColor Green
Write-Host ""

# Confirmar aplicación
Write-Host "⚠️  Esta migración añadirá el campo trainingMetadata a la tabla Session" -ForegroundColor Yellow
Write-Host ""
$confirmation = Read-Host "¿Deseas continuar? (s/n)"
if ($confirmation -ne "s" -and $confirmation -ne "S") {
    Write-Host "❌ Operación cancelada" -ForegroundColor Red
    exit 0
}

Write-Host ""
Write-Host "📊 Aplicando migración..." -ForegroundColor Cyan

# Aplicar migración usando psql (si está disponible)
if (Get-Command psql -ErrorAction SilentlyContinue) {
    Write-Host "Usando psql..." -ForegroundColor Yellow
    $migrationContent = Get-Content $migrationFile -Raw
    $migrationContent | psql $databaseUrl
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "✅ Migración aplicada exitosamente con psql" -ForegroundColor Green
    } else {
        Write-Host ""
        Write-Host "❌ Error al aplicar migración con psql" -ForegroundColor Red
        exit 1
    }
} else {
    # Si no hay psql, usar Prisma
    Write-Host "psql no encontrado. Usando Prisma..." -ForegroundColor Yellow
    Set-Location backend
    
    # Generar cliente de Prisma actualizado
    Write-Host "Generando cliente Prisma..." -ForegroundColor Yellow
    npx prisma generate
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host "✅ Cliente Prisma generado" -ForegroundColor Green
    } else {
        Write-Host "❌ Error al generar cliente Prisma" -ForegroundColor Red
        Set-Location ..
        exit 1
    }
    
    Set-Location ..
    
    Write-Host ""
    Write-Host "⚠️  IMPORTANTE: Aplica manualmente la migración SQL:" -ForegroundColor Yellow
    Write-Host "   1. Conecta a la base de datos"
    Write-Host "   2. Ejecuta el contenido de: $migrationFile"
    Write-Host ""
}

Write-Host ""
Write-Host "=== MIGRACIÓN COMPLETADA ===" -ForegroundColor Green
Write-Host ""
Write-Host "Próximos pasos:" -ForegroundColor Cyan
Write-Host "  1. Verificar que la columna trainingMetadata existe en Session"
Write-Host "  2. Usar tipos de backend/src/types/trainingMetadata.ts"
Write-Host "  3. Actualizar frontend con selector de perfiles"
Write-Host ""
