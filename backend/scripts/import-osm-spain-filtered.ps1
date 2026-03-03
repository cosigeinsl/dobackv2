# Import OSM España - Solo vías (highways)
# España completo tiene ~20M nodos y excede el límite de Map en Node.js.
# Este script usa osmium para filtrar solo highways antes de importar.
#
# Requisitos: osmium-tool (https://github.com/osmcode/osmium-tool/releases)
# Uso: .\scripts\import-osm-spain-filtered.ps1 [ruta-al-pbf]
# Ejecutar desde backend/

param(
    [string]$PbfPath = "scripts/data/spain-260226.osm.pbf"
)

$ErrorActionPreference = "Stop"
$backendDir = $PSScriptRoot
Set-Location $backendDir

# Resolver ruta absoluta
if (-not [System.IO.Path]::IsPathRooted($PbfPath)) {
    $PbfPath = Join-Path $backendDir $PbfPath
}

if (-not (Test-Path $PbfPath)) {
    Write-Host "Archivo no encontrado: $PbfPath" -ForegroundColor Red
    Write-Host "Descarga: https://download.geofabrik.de/europe/spain-260226.osm.pbf"
    exit 1
}

$filteredPath = [System.IO.Path]::ChangeExtension($PbfPath, ".highways.pbf")

# Paso 1: Filtrar con osmium (solo ways con highway)
Write-Host "Paso 1: Filtrando vías con osmium (solo highway)..." -ForegroundColor Yellow
$osmium = Get-Command osmium -ErrorAction SilentlyContinue
if (-not $osmium) {
    Write-Host "osmium no encontrado. Instala osmium-tool:" -ForegroundColor Red
    Write-Host "  Windows: https://github.com/osmcode/osmium-tool/releases"
    Write-Host "  O descarga el .exe y añade al PATH"
    exit 1
}

osmium tags-filter $PbfPath w/highway -o $filteredPath -f pbf
if ($LASTEXITCODE -ne 0) {
    Write-Host "Error en osmium filter" -ForegroundColor Red
    exit 1
}

$filteredSize = [math]::Round((Get-Item $filteredPath).Length / 1MB, 1)
Write-Host "Archivo filtrado: $filteredPath ($filteredSize MB)" -ForegroundColor Green

# Paso 2: Importar a BD
Write-Host "Paso 2: Importando a road_speed_limits..." -ForegroundColor Yellow
npm run import:osm-madrid -- $filteredPath
if ($LASTEXITCODE -ne 0) {
    exit 1
}

# Opcional: borrar temporal
Remove-Item $filteredPath -Force -ErrorAction SilentlyContinue
Write-Host "Import completado." -ForegroundColor Green
