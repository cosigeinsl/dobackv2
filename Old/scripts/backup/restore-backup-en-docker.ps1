# Restaurar backup de PostgreSQL en el contenedor db (docker-compose)
# Uso: .\restore-backup-en-docker.ps1 .\backups\dobacksoft_backup_20260130.sql.gz
# O desde la raíz del proyecto: .\scripts\backup\restore-backup-en-docker.ps1 .\backups\archivo.sql

param(
    [Parameter(Mandatory = $true)]
    [string]$BackupFile
)

$ErrorActionPreference = "Stop"

# Raíz del proyecto (donde está docker-compose)
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.Parent.FullName

$backupPath = $BackupFile
if (-not [System.IO.Path]::IsPathRooted($backupPath)) {
    $backupPath = Join-Path (Get-Location) $BackupFile
}
if (-not (Test-Path $backupPath)) {
    Write-Host "ERROR: Archivo de backup no encontrado: $backupPath" -ForegroundColor Red
    exit 1
}

$fileName = [System.IO.Path]::GetFileName($backupPath)
$isGz = $fileName -match '\.gz$'

# Detectar qué compose tiene el servicio db corriendo (prod primero, luego dev)
$composeFiles = @("docker-compose.yml", "docker-compose.dev.yml")
$composeFile = $null
Push-Location $projectRoot
try {
    foreach ($f in $composeFiles) {
        if (Test-Path $f) {
            $q = docker compose -f $f ps -q db 2>$null
            if ($q) {
                $composeFile = $f
                break
            }
        }
    }
} finally {
    Pop-Location
}
if (-not $composeFile) {
    Write-Host "ERROR: Contenedor 'db' no está corriendo. Levanta primero: docker compose -f docker-compose.dev.yml up -d (o docker-compose.yml)" -ForegroundColor Red
    exit 1
}

# Usuario y BD desde .env o valores por defecto
$envPath = Join-Path $projectRoot ".env"
$pgUser = "postgres"
$pgDb = "dobacksoft"
if (Test-Path $envPath) {
    $envContent = Get-Content $envPath -Raw
    if ($envContent -match 'POSTGRES_USER\s*=\s*["'']?([^"''\s#]+)') { $pgUser = $Matches[1].Trim() }
    if ($envContent -match 'POSTGRES_DB\s*=\s*["'']?([^"''\s#]+)') { $pgDb = $Matches[1].Trim() }
}

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  RESTAURAR BACKUP EN DOCKER" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Archivo: $backupPath" -ForegroundColor Gray
Write-Host "  Compose: $composeFile" -ForegroundColor Gray
Write-Host "  BD: $pgDb | Usuario: $pgUser" -ForegroundColor Gray
Write-Host ""

# Crear BD si no existe (ejecutar desde raíz del proyecto)
# Restaurar copiando el archivo al contenedor y ejecutando psql -f (evita truncado/orden con backups grandes)
Push-Location $projectRoot
try {
    $exists = docker compose -f $composeFile exec -T db psql -U $pgUser -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$pgDb'" 2>$null
    if ($exists -notmatch "1") {
        Write-Host "Creando base de datos '$pgDb' si no existe..." -ForegroundColor Yellow
        docker compose -f $composeFile exec -T db psql -U $pgUser -d postgres -c "CREATE DATABASE $pgDb;" 2>&1 | Out-Null
    }

    $containerPath = if ($isCustomFormat) { "/tmp/restore_dobacksoft.dump" } else { "/tmp/restore_dobacksoft.sql" }
    $fileToCopy = $backupPath

    if ($isGz) {
        Write-Host "Descomprimiendo..." -ForegroundColor Yellow
        $tempDir = [System.IO.Path]::GetTempPath()
        $tempSql = Join-Path $tempDir "dobacksoft_restore_$([Guid]::NewGuid().ToString('N').Substring(0,8)).sql"
        try {
            $inStream = [System.IO.File]::OpenRead($backupPath)
            $outStream = [System.IO.File]::Create($tempSql)
            $gzipStream = New-Object System.IO.Compression.GZipStream($inStream, [System.IO.Compression.CompressionMode]::Decompress)
            $gzipStream.CopyTo($outStream)
            $gzipStream.Close()
            $outStream.Close()
            $inStream.Close()
            $fileToCopy = $tempSql
        } catch {
            Write-Host "ERROR al descomprimir: $_" -ForegroundColor Red
            throw
        }
    }

    # Detectar formato del archivo a restaurar (PGDMP = custom → pg_restore)
    $header = [System.IO.File]::ReadAllBytes($fileToCopy) | Select-Object -First 5
    $magic = [System.Text.Encoding]::ASCII.GetString($header)
    $isCustomFormat = ($magic -eq "PGDMP")
    $containerPath = if ($isCustomFormat) { "/tmp/restore_dobacksoft.dump" } else { "/tmp/restore_dobacksoft.sql" }

    try {
        $containerName = (docker compose -f $composeFile ps -q db 2>$null)
        if (-not $containerName) { throw "No se pudo obtener el nombre del contenedor db" }
        $containerName = $containerName.Trim()

        Write-Host "Copiando archivo al contenedor..." -ForegroundColor Yellow
        $null = cmd /c "docker cp ""$fileToCopy"" ""${containerName}:${containerPath}"" 2>&1"
        if ($LASTEXITCODE -ne 0) { throw "docker cp falló" }

        if ($isCustomFormat) {
            Write-Host "Restaurando (pg_restore - formato custom): primero esquema, luego datos..." -ForegroundColor Yellow
            Write-Host "  [1/2] Esquema (tablas, índices, etc.)..." -ForegroundColor Gray
            $out1 = cmd /c "docker compose -f $composeFile exec -T db pg_restore -U $pgUser -d $pgDb --no-owner --no-privileges --section=pre-data $containerPath 2>&1"
            $out1 | Write-Host
            Write-Host "  [2/2] Datos..." -ForegroundColor Gray
            $out2 = cmd /c "docker compose -f $composeFile exec -T db pg_restore -U $pgUser -d $pgDb --no-owner --no-privileges --section=data $containerPath 2>&1"
            $out2 | Write-Host
        } else {
            Write-Host "Restaurando (psql -f - SQL plano)..." -ForegroundColor Yellow
            $outSql = cmd /c "docker compose -f $composeFile exec -T db psql -U $pgUser -d $pgDb -f $containerPath -v ON_ERROR_STOP=1 2>&1"
            $outSql | Write-Host
        }

        docker compose -f $composeFile exec -T db rm -f $containerPath 2>$null
    } finally {
        if ($isGz -and (Test-Path $tempSql)) { Remove-Item $tempSql -Force -ErrorAction SilentlyContinue }
    }
} finally {
    Pop-Location
}

if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR durante la restauración" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "  Restauración completada." -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
