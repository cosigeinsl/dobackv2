# Backup de base de datos PostgreSQL desde Windows
# Lee DATABASE_URL del .env en la raíz del proyecto.
# La BD puede ser local (localhost) o remota (servidor por VPN).
# Opción A: usa contenedor Docker con pg_dump (recomendado si no tienes PostgreSQL instalado).
# Opción B: usa pg_dump del PATH si está instalado.

param(
    [switch]$Comprimir
)

$ErrorActionPreference = "Stop"

# Buscar raíz del proyecto (donde está .env)
$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.Parent.FullName
$envPath = Join-Path $projectRoot ".env"
if (-not (Test-Path $envPath)) {
    Write-Host "ERROR: No se encontró .env en la raíz del proyecto: $projectRoot" -ForegroundColor Red
    exit 1
}

# Cargar DATABASE_URL del .env
$envContent = Get-Content $envPath -Raw
$match = [regex]::Match($envContent, 'DATABASE_URL\s*=\s*["'']?([^"''\s#]+)["'']?')
if (-not $match.Success) {
    Write-Host "ERROR: DATABASE_URL no encontrado en .env" -ForegroundColor Red
    exit 1
}
$databaseUrl = $match.Groups[1].Value.Trim()

# Parsear URL: postgresql://user:pass@host:port/dbname
if ($databaseUrl -notmatch '^postgres(?:ql)?://([^:]+):([^@]+)@([^:]+):(\d+)/(.+)$') {
    Write-Host "ERROR: DATABASE_URL con formato no reconocido" -ForegroundColor Red
    exit 1
}
$dbUser = $Matches[1]
$dbPass = $Matches[2]
$dbHost = $Matches[3]
$dbPort = $Matches[4]
$dbName = $Matches[5]

# Si la BD está en localhost, desde un contenedor Docker usamos host.docker.internal
$pgHost = $dbHost
if ($dbHost -eq 'localhost' -or $dbHost -eq '127.0.0.1') {
    $pgHost = "host.docker.internal"
}

$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupsDir = Join-Path $projectRoot "backups"
$backupFile = "dobacksoft_backup_$timestamp.sql"
$backupPath = Join-Path $backupsDir $backupFile

if (-not (Test-Path $backupsDir)) {
    New-Item -ItemType Directory -Path $backupsDir -Force | Out-Null
    Write-Host "Carpeta backups creada: $backupsDir" -ForegroundColor Gray
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  BACKUP BD DESDE WINDOWS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  Host: $dbHost | Puerto: $dbPort | BD: $dbName" -ForegroundColor Gray
Write-Host ""

# Opción: usar pg_dump nativo si está en PATH
$pgDumpPath = Get-Command pg_dump -ErrorAction SilentlyContinue
if ($pgDumpPath) {
    Write-Host "Usando pg_dump del sistema..." -ForegroundColor Yellow
    $env:PGPASSWORD = $dbPass
    try {
        & pg_dump -h $dbHost -p $dbPort -U $dbUser -d $dbName --no-owner --no-privileges --format=plain -f $backupPath 2>&1 | Out-Host
        if ($LASTEXITCODE -ne 0) { throw "pg_dump falló" }
    }
    finally {
        Remove-Item Env:PGPASSWORD -ErrorAction SilentlyContinue
    }
}
else {
    Write-Host "Usando contenedor Docker (postgres:17-alpine)..." -ForegroundColor Yellow
    $connectionUrl = "postgresql://${dbUser}:${dbPass}@${pgHost}:${dbPort}/${dbName}"
    $backupsDirAbs = (Resolve-Path $backupsDir).Path
    docker run --rm `
        -e PGPASSWORD=$dbPass `
        -v "${backupsDirAbs}:/backups" `
        postgres:17-alpine `
        pg_dump -h $pgHost -p $dbPort -U $dbUser -d $dbName --no-owner --no-privileges --format=plain -f "/backups/$backupFile" 2>&1 | Out-Host
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Fallo al ejecutar pg_dump en Docker" -ForegroundColor Red
        exit 1
    }
}

if (-not (Test-Path $backupPath)) {
    Write-Host "ERROR: No se generó el archivo de backup" -ForegroundColor Red
    exit 1
}
$size = (Get-Item $backupPath).Length
if ($size -eq 0) {
    Write-Host "ERROR: El archivo de backup está vacío" -ForegroundColor Red
    Remove-Item $backupPath -Force
    exit 1
}

if ($Comprimir) {
    $gzPath = "$backupPath.gz"
    $inputStream = [System.IO.File]::OpenRead($backupPath)
    $outputStream = [System.IO.File]::Create($gzPath)
    $gzipStream = New-Object System.IO.Compression.GZipStream($outputStream, [System.IO.Compression.CompressionMode]::Compress)
    $inputStream.CopyTo($gzipStream)
    $gzipStream.Close()
    $outputStream.Close()
    $inputStream.Close()
    Remove-Item $backupPath -Force
    $backupPath = $gzPath
    $backupFile = [System.IO.Path]::GetFileName($gzPath)
    $size = (Get-Item $backupPath).Length
}

$sizeMb = [math]::Round($size / 1MB, 2)
Write-Host ""
Write-Host "  Backup creado: $backupPath" -ForegroundColor Green
Write-Host "  Tamaño: $sizeMb MB" -ForegroundColor Green
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
