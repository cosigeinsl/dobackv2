# Backup programado de la BD (DobackSoft)
# Para usar con el Programador de tareas de Windows: ejecutar a la hora deseada (p. ej. diaria).
# Comprueba .env, opcionalmente que el contenedor db esté up, ejecuta backup con compresión y registra el resultado en logs.
# Uso: desde la raíz del proyecto: .\scripts\backup\run-backup-programado.ps1
#      o: .\scripts\backup\run-backup-programado.ps1 -ProjectRoot "C:\ruta\al\proyecto"

param(
    [string]$ProjectRoot
)

$ErrorActionPreference = "Stop"

if (-not $ProjectRoot) {
    $scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
    $ProjectRoot = (Get-Item $scriptDir).Parent.Parent.FullName
}
$ProjectRoot = $ProjectRoot.TrimEnd('\', '/')
if (-not (Test-Path $ProjectRoot)) {
    Write-Host "ERROR: Ruta del proyecto no encontrada: $ProjectRoot" -ForegroundColor Red
    exit 1
}

$envPath = Join-Path $ProjectRoot ".env"
if (-not (Test-Path $envPath)) {
    $msg = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ERROR: No se encontró .env en $ProjectRoot"
    Write-Host $msg -ForegroundColor Red
    $logDir = Join-Path $ProjectRoot "backups"
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
    $logFile = Join-Path $logDir "backup-$(Get-Date -Format 'yyyyMMdd').log"
    Add-Content -Path $logFile -Value $msg
    exit 1
}

# Opcional: comprobar que el contenedor db esté arriba si usamos Docker (DATABASE_URL con localhost)
$envContent = Get-Content $envPath -Raw -ErrorAction SilentlyContinue
$dbOnDocker = $envContent -match 'DATABASE_URL\s*=\s*[^#]*localhost'
if ($dbOnDocker) {
    Push-Location $ProjectRoot
    try {
        $dbUp = $false
        foreach ($f in @("docker-compose.yml", "docker-compose.dev.yml")) {
            if (Test-Path $f) {
                $q = docker compose -f $f ps -q db 2>$null
                if ($q) { $dbUp = $true; break }
            }
        }
        if (-not $dbUp) {
            $msg = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ERROR: DATABASE_URL apunta a localhost pero el contenedor 'db' no está en ejecución. Levantar con docker compose up -d db (o -f docker-compose.dev.yml up -d)"
            Write-Host $msg -ForegroundColor Red
            $logDirB = Join-Path $ProjectRoot "backups"
            if (-not (Test-Path $logDirB)) { New-Item -ItemType Directory -Path $logDirB -Force | Out-Null }
            $logFileB = Join-Path $logDirB "backup-$(Get-Date -Format 'yyyyMMdd').log"
            Add-Content -Path $logFileB -Value $msg
            Pop-Location
            exit 1
        }
    }
    finally {
        Pop-Location
    }
}

$backupScript = Join-Path $ProjectRoot "scripts\backup\backup-bbdd-desde-windows.ps1"
if (-not (Test-Path $backupScript)) {
    $msg = "$(Get-Date -Format 'yyyy-MM-dd HH:mm:ss') ERROR: No se encontró $backupScript"
    Write-Host $msg -ForegroundColor Red
    $logDir = Join-Path $ProjectRoot "backups"
    if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
    $logFile = Join-Path $logDir "backup-$(Get-Date -Format 'yyyyMMdd').log"
    Add-Content -Path $logFile -Value $msg
    exit 1
}

$logDir = Join-Path $ProjectRoot "backups"
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }
$logFile = Join-Path $logDir "backup-$(Get-Date -Format 'yyyyMMdd').log"

Push-Location $ProjectRoot
try {
    & $backupScript -Comprimir
    $ok = ($LASTEXITCODE -eq 0)
}
catch {
    $ok = $false
    Write-Host "ERROR durante el backup: $($_.Exception.Message)" -ForegroundColor Red
}
finally {
    Pop-Location
}

$ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
if ($ok) {
    $line = "$ts OK Backup completado correctamente"
    Add-Content -Path $logFile -Value $line
    Write-Host $line -ForegroundColor Green
}
else {
    $line = "$ts FAIL Backup falló (revisar salida anterior)"
    Add-Content -Path $logFile -Value $line
    Write-Host $line -ForegroundColor Red
    exit 1
}
