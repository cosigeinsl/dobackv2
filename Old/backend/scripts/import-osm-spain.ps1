# Import OSM España - Límites de velocidad
# Descarga spain-latest.osm.pbf (~2 GB) e importa a road_speed_limits
#
# Uso: .\scripts\import-osm-spain.ps1
# Ejecutar desde la raíz del proyecto o desde backend/

$ErrorActionPreference = "Stop"
$url = "https://download.geofabrik.de/europe/spain-latest.osm.pbf"
$dataDir = Join-Path $PSScriptRoot "data"
$outFile = Join-Path $dataDir "spain-latest.osm.pbf"

if (-not (Test-Path $dataDir)) {
    New-Item -ItemType Directory -Path $dataDir -Force | Out-Null
}

if (-not (Test-Path $outFile)) {
    Write-Host "Descargando spain-latest.osm.pbf (~2 GB). Puede tardar 15-30 min..." -ForegroundColor Yellow
    try {
        Invoke-WebRequest -Uri $url -OutFile $outFile -UseBasicParsing
        Write-Host "Descarga completada." -ForegroundColor Green
    } catch {
        Write-Host "Error en descarga: $_" -ForegroundColor Red
        exit 1
    }
} else {
    $sizeGB = [math]::Round((Get-Item $outFile).Length / 1GB, 2)
    Write-Host "Archivo ya existe: $outFile ($sizeGB GB)" -ForegroundColor Cyan
    if ($sizeGB -lt 1.5) {
        Write-Host "ADVERTENCIA: El archivo parece incompleto (esperado ~2 GB). Borra y vuelve a ejecutar para redescargar." -ForegroundColor Yellow
    }
}

Write-Host "Ejecutando import OSM España..." -ForegroundColor Yellow
$backendDir = Split-Path $PSScriptRoot -Parent
Set-Location $backendDir
npm run import:osm-spain
Write-Host "Import completado." -ForegroundColor Green
