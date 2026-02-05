# Backup opcional de Redis en Docker (DobackSoft)
# Ejecuta BGSAVE en el contenedor Redis y copia dump.rdb a backups/redis/ con fecha en el nombre.
# Redis se usa como caché/sesión; este script es opcional para tener una copia extra.
# Uso: desde la raíz del proyecto: .\scripts\backup\backup-redis-en-docker.ps1

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.Parent.FullName
$backupsRedis = Join-Path $projectRoot "backups\redis"
if (-not (Test-Path $backupsRedis)) {
    New-Item -ItemType Directory -Path $backupsRedis -Force | Out-Null
}

# Detectar contenedor redis (dev o prod)
$composeFile = $null
Push-Location $projectRoot
try {
    foreach ($f in @("docker-compose.yml", "docker-compose.dev.yml")) {
        if (Test-Path $f) {
            $q = docker compose -f $f ps -q redis 2>$null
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
    Write-Host "ERROR: No hay contenedor Redis en ejecución. Levantar con docker compose up -d (o -f docker-compose.dev.yml up -d)" -ForegroundColor Red
    exit 1
}

Push-Location $projectRoot
try {
    Write-Host "Ejecutando BGSAVE en Redis (compose: $composeFile)..." -ForegroundColor Yellow
    docker compose -f $composeFile exec -T redis redis-cli BGSAVE 2>&1 | Out-Host
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: BGSAVE falló" -ForegroundColor Red
        exit 1
    }
    Start-Sleep -Seconds 2
    $timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
    $destFile = Join-Path $backupsRedis "dump_$timestamp.rdb"
    $cid = (docker compose -f $composeFile ps -q redis).Trim()
    if (-not $cid) {
        Write-Host "ERROR: No se pudo obtener ID del contenedor redis" -ForegroundColor Red
        exit 1
    }
    docker cp "${cid}:/data/dump.rdb" $destFile 2>&1 | Out-Host
    if ($LASTEXITCODE -ne 0) {
        Write-Host "ERROR: No se pudo copiar dump.rdb (Redis puede usar solo AOF; en ese caso no hay dump.rdb)" -ForegroundColor Red
        exit 1
    }
    if (Test-Path $destFile) {
        $size = (Get-Item $destFile).Length
        Write-Host "Backup Redis guardado: $destFile ($size bytes)" -ForegroundColor Green
    } else {
        Write-Host "ERROR: Archivo no generado" -ForegroundColor Red
        exit 1
    }
} finally {
    Pop-Location
}
