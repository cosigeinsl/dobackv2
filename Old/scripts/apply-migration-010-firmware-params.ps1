# Script para aplicar migracion 010: Parametros fisicos del firmware
# Fecha: 2026-01-15
# Descripcion: Anade campos para almacenar parametros fisicos del firmware a VehicleConfiguration

Write-Host "=== APLICAR MIGRACION 010: Parametros Fisicos del Firmware ===" -ForegroundColor Cyan
Write-Host ""

# Verificar archivo de migracion
$migrationFile = "database\migrations\010_add_firmware_physical_params.sql"
if (-not (Test-Path $migrationFile)) {
    Write-Host "ERROR: Archivo de migracion no encontrado: $migrationFile" -ForegroundColor Red
    exit 1
}

Write-Host "OK: Archivo de migracion encontrado: $migrationFile" -ForegroundColor Green
Write-Host ""

# Leer DATABASE_URL desde backend/.env
$envFile = "backend\.env"
if (-not (Test-Path $envFile)) {
    Write-Host "ERROR: Archivo .env no encontrado: $envFile" -ForegroundColor Red
    Write-Host "Sugerencia: Asegurate de tener un archivo .env en backend/ con DATABASE_URL" -ForegroundColor Yellow
    exit 1
}

Write-Host "Leyendo configuracion de base de datos..." -ForegroundColor Yellow
$envContent = Get-Content $envFile
$databaseUrl = ($envContent | Select-String -Pattern "DATABASE_URL=(.+)").Matches.Groups[1].Value

if (-not $databaseUrl) {
    Write-Host "ERROR: DATABASE_URL no encontrada en .env" -ForegroundColor Red
    exit 1
}

Write-Host "OK: DATABASE_URL encontrada" -ForegroundColor Green
Write-Host ""

# Mostrar informacion de la migracion
Write-Host "Esta migracion anadira los siguientes campos a VehicleConfiguration:" -ForegroundColor Yellow
Write-Host "   - cgHeight, trackWidth, wheelbase, wheelbaseFrontal, mass" -ForegroundColor White
Write-Host "   - coeff, alpha, alphav" -ForegroundColor White
Write-Host "   - k1, k2, k3, k4" -ForegroundColor White
Write-Host "   - firmwareVersion, calibrationDate" -ForegroundColor White
Write-Host ""
Write-Host "NOTA: La migracion usa 'IF NOT EXISTS', por lo que es segura de ejecutar multiples veces" -ForegroundColor Yellow
Write-Host ""

# Confirmar aplicacion
$confirmation = Read-Host "Deseas continuar? (s/n)"
if ($confirmation -ne "s" -and $confirmation -ne "S") {
    Write-Host "Operacion cancelada" -ForegroundColor Red
    exit 0
}

Write-Host ""
Write-Host "Aplicando migracion..." -ForegroundColor Cyan

# Intentar usar psql si esta disponible
if (Get-Command psql -ErrorAction SilentlyContinue) {
    Write-Host "Usando psql..." -ForegroundColor Yellow
    
    $migrationContent = Get-Content $migrationFile -Raw -Encoding UTF8
    
    # Guardar contenido temporalmente
    $tempFile = "temp_migration_010.sql"
    $migrationContent | Out-File -FilePath $tempFile -Encoding UTF8 -NoNewline
    
    # Extraer password de DATABASE_URL si existe
    if ($databaseUrl -match "password=([^;@]+)") {
        $env:PGPASSWORD = $matches[1]
    } else {
        $securePassword = Read-Host "Ingrese la contrasena de PostgreSQL" -AsSecureString
        $BSTR = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($securePassword)
        $env:PGPASSWORD = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($BSTR)
    }
    
    psql $databaseUrl -f $tempFile
    
    # Limpiar archivo temporal
    Remove-Item $tempFile -ErrorAction SilentlyContinue
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host ""
        Write-Host "OK: Migracion aplicada exitosamente con psql" -ForegroundColor Green
    } else {
        Write-Host ""
        Write-Host "ERROR: Error al aplicar migracion con psql" -ForegroundColor Red
        Write-Host "Intenta ejecutar manualmente el SQL desde: $migrationFile" -ForegroundColor Yellow
        exit 1
    }
} else {
    # Si no hay psql, mostrar instrucciones manuales
    Write-Host "ADVERTENCIA: psql no encontrado en el PATH" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "Para aplicar la migracion manualmente:" -ForegroundColor Cyan
    Write-Host "   1. Conecta a tu base de datos PostgreSQL" -ForegroundColor White
    Write-Host "   2. Ejecuta el contenido del archivo: $migrationFile" -ForegroundColor White
    Write-Host "   3. O usa Prisma Studio: npx prisma studio" -ForegroundColor White
    Write-Host ""
    Write-Host "Alternativamente, puedes usar:" -ForegroundColor Yellow
    Write-Host "   - pgAdmin" -ForegroundColor White
    Write-Host "   - DBeaver" -ForegroundColor White
    Write-Host "   - Cualquier cliente PostgreSQL" -ForegroundColor White
    Write-Host ""
    
    # Mostrar contenido del SQL para copiar/pegar
    Write-Host "Contenido de la migracion (para copiar/pegar):" -ForegroundColor Cyan
    Write-Host "---" -ForegroundColor Gray
    Get-Content $migrationFile -Raw
    Write-Host "---" -ForegroundColor Gray
    Write-Host ""
}

# Regenerar cliente Prisma
Write-Host "Regenerando cliente Prisma..." -ForegroundColor Cyan
Set-Location backend
npx prisma generate --schema=../prisma/schema.prisma
Set-Location ..

if ($LASTEXITCODE -eq 0) {
    Write-Host "OK: Cliente Prisma regenerado" -ForegroundColor Green
} else {
    Write-Host "ADVERTENCIA: Error al regenerar Prisma (puede continuar)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=== MIGRACION COMPLETADA ===" -ForegroundColor Green
Write-Host ""
Write-Host "Proximos pasos:" -ForegroundColor Cyan
Write-Host "   1. Verificar que las columnas existen en VehicleConfiguration" -ForegroundColor White
Write-Host "   2. Los valores por defecto ya estan aplicados" -ForegroundColor White
Write-Host "   3. Reiniciar el backend si esta corriendo" -ForegroundColor White
Write-Host ""
