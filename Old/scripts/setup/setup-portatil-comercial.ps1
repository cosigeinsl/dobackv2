# Setup DobackSoft en portátil comercial (Windows)
# Modo Prod: todo el stack en Docker (db, redis, backend, frontend).
# Uso: .\scripts\setup\setup-portatil-comercial.ps1 [-BackupPath ".\backups\archivo.sql.gz"] [-SkipBrowser]

param(
    [string]$BackupPath = "",
    [switch]$SkipBrowser
)

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.Parent.FullName

Push-Location $projectRoot
try {
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  DobackSoft - Setup portátil comercial  " -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""

    # 1. Comprobar Docker
    Write-Host "[1/5] Comprobando Docker..." -ForegroundColor Yellow
    try {
        $dockerVersion = docker version 2>&1
        if ($LASTEXITCODE -ne 0) { throw "Docker no responde" }
    } catch {
        Write-Host "ERROR: Docker no está instalado o no está en ejecución." -ForegroundColor Red
        Write-Host "  Instala Docker Desktop desde: https://www.docker.com/products/docker-desktop/" -ForegroundColor Gray
        Write-Host "  Asegúrate de que Docker Desktop está abierto y en estado 'Running'." -ForegroundColor Gray
        exit 1
    }
    Write-Host "  Docker OK." -ForegroundColor Green
    Write-Host ""

    # 2. Configurar .env
    Write-Host "[2/5] Configurando .env..." -ForegroundColor Yellow
    $envPath = Join-Path $projectRoot ".env"
    $envExample = Join-Path $projectRoot ".env.docker.example"
    if (-not (Test-Path $envPath)) {
        if (-not (Test-Path $envExample)) {
            Write-Host "ERROR: No existe .env.docker.example en la raíz del proyecto." -ForegroundColor Red
            exit 1
        }
        Copy-Item $envExample $envPath
        Write-Host "  Creado .env desde .env.docker.example." -ForegroundColor Green
        Write-Host "  IMPORTANTE: Edita .env y cambia al menos:" -ForegroundColor Yellow
        Write-Host "    - POSTGRES_PASSWORD" -ForegroundColor Gray
        Write-Host "    - JWT_SECRET" -ForegroundColor Gray
        $confirm = Read-Host "  ¿Has editado .env con una contraseña y JWT_SECRET? (S/n)"
        if ($confirm -eq 'n' -or $confirm -eq 'N') {
            Write-Host "  Edita .env y vuelve a ejecutar este script." -ForegroundColor Yellow
            exit 0
        }
    } else {
        Write-Host "  .env ya existe." -ForegroundColor Green
    }
    Write-Host ""

    # 3. Levantar solo db y redis primero (para restaurar backup si aplica)
    Write-Host "[3/5] Levantando base de datos y Redis..." -ForegroundColor Yellow
    $errPrev = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    docker compose up -d db redis 2>&1 | Out-Null
    $ErrorActionPreference = $errPrev
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Fallo al levantar db/redis. Revisa docker compose." -ForegroundColor Red
        exit 1
    }
    Write-Host "  Esperando a que PostgreSQL esté listo..." -ForegroundColor Gray
    $maxWait = 30
    $waited = 0
    while ($waited -lt $maxWait) {
        $ready = docker compose exec -T db pg_isready -U postgres -d dobacksoft 2>&1
        if ($LASTEXITCODE -eq 0) { break }
        Start-Sleep -Seconds 2
        $waited += 2
    }
    if ($waited -ge $maxWait) {
        Write-Host "ERROR: PostgreSQL no respondió a tiempo." -ForegroundColor Red
        exit 1
    }
    Write-Host "  Base de datos y Redis listos." -ForegroundColor Green
    Write-Host ""

    # 4. Restaurar backup si se indicó o si hay archivos en backups y el usuario quiere
    $backupToRestore = $BackupPath
    if ($backupToRestore -eq "") {
        $backupsDir = Join-Path $projectRoot "backups"
        if (Test-Path $backupsDir) {
            $backupFiles = Get-ChildItem -Path $backupsDir -File | Where-Object { $_.Name -match '\.(sql|sql\.gz)$' } | Sort-Object LastWriteTime -Descending
            if ($backupFiles.Count -gt 0) {
                Write-Host "[4/5] Hay $($backupFiles.Count) archivo(s) de backup en .\backups\" -ForegroundColor Yellow
                Write-Host "  Más reciente: $($backupFiles[0].Name)" -ForegroundColor Gray
                $resp = Read-Host "  ¿Restaurar este backup? (S/n)"
                if ($resp -ne 'n' -and $resp -ne 'N') {
                    $backupToRestore = $backupFiles[0].FullName
                }
            }
        }
    }
    if ($backupToRestore -ne "") {
        Write-Host "[4/5] Restaurando backup..." -ForegroundColor Yellow
        $backupFull = $backupToRestore
        if (-not [System.IO.Path]::IsPathRooted($backupFull)) {
            $backupFull = Join-Path $projectRoot $backupToRestore
        }
        if (-not (Test-Path $backupFull)) {
            Write-Host "ERROR: Archivo de backup no encontrado: $backupFull" -ForegroundColor Red
            exit 1
        }
        $restoreScript = Join-Path $projectRoot "scripts\backup\restore-backup-en-docker.ps1"
        if (-not (Test-Path $restoreScript)) {
            Write-Host "ERROR: No existe scripts\backup\restore-backup-en-docker.ps1" -ForegroundColor Red
            exit 1
        }
        & $restoreScript -BackupFile $backupFull
        if ($LASTEXITCODE -ne 0) { exit 1 }
        Write-Host "  Backup restaurado." -ForegroundColor Green
    } else {
        Write-Host "[4/5] Sin backup (BD vacía o ya inicializada)." -ForegroundColor Gray
    }
    Write-Host ""

    # 5. Levantar backend y frontend (primera vez: construye imágenes, puede tardar 5-15 min)
    Write-Host "[5/5] Levantando backend y frontend..." -ForegroundColor Yellow
    Write-Host "  (La primera vez construye las imágenes: 5-15 min. Las siguientes serán rápidas.)" -ForegroundColor Gray
    $errPrev = $ErrorActionPreference
    $ErrorActionPreference = "SilentlyContinue"
    docker compose up -d --build 2>&1 | ForEach-Object { Write-Host "  $_" }
    $ErrorActionPreference = $errPrev
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: Fallo al levantar el stack completo." -ForegroundColor Red
        exit 1
    }
    Write-Host "  Esperando a que los servicios arranquen (~30 s)..." -ForegroundColor Gray
    Start-Sleep -Seconds 30
    Write-Host "  Stack en ejecución." -ForegroundColor Green
    Write-Host ""

    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  Instalación completada" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
    Write-Host "  Aplicación: http://localhost" -ForegroundColor White
    Write-Host "  Para parar:  docker compose down" -ForegroundColor Gray
    Write-Host ""

    if (-not $SkipBrowser) {
        Start-Process "http://localhost"
    }
} finally {
    Pop-Location
}
