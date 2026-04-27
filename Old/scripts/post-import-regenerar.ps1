# Ejecutar TRAS completar: npm run import:from-production
# Regenera TODO paso a paso para la org indicada:
#   1. regenerar:datos-sesiones -- segmentos, eventos, geocercas, distancia (sin violaciones básicas)
#   2. regenerar:violaciones -- violaciones motor avanzado
#   3. recalcular:kpis -- AdvancedVehicleKPI + invalidación de caché
#
# Uso: .\scripts\post-import-regenerar.ps1 [-OrgId "guid"] [-Concurrency 2]
# Ejemplo: .\scripts\post-import-regenerar.ps1 -OrgId "9d91c088-5941-40d7-8ff0-7bcd104fd563"

param(
    [Parameter(Mandatory = $false)]
    [string]$OrgId = "9d91c088-5941-40d7-8ff0-7bcd104fd563",
    [Parameter(Mandatory = $false)]
    [int]$Concurrency = 2,
    [Parameter(Mandatory = $false)]
    [string]$FromDate = ""
)

$ErrorActionPreference = "Stop"

$GUID_REGEX = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
if ($OrgId -notmatch $GUID_REGEX) {
    Write-Error "OrgId no tiene formato GUID válido: $OrgId"
    exit 1
}

function Write-Banner {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  POST-IMPORT REGENERAR" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  OrgId:    $OrgId" -ForegroundColor White
    if ($FromDate) { Write-Host "  FromDate: $FromDate" -ForegroundColor White }
    Write-Host "  CWD:      $(Get-Location)" -ForegroundColor White
    if ($env:DATABASE_URL) {
        if ($env:DATABASE_URL -match '@([^/]+)/([^/?]+)') {
            $hostPart = $Matches[1]
            $dbPart = $Matches[2]
            Write-Host "  DB host:  $hostPart" -ForegroundColor White
            Write-Host "  DB name:  $dbPart" -ForegroundColor White
        } else {
            Write-Host "  DATABASE_URL: (set, formato no parseable)" -ForegroundColor Gray
        }
    } else {
        Write-Host "  DATABASE_URL: (no definida)" -ForegroundColor Yellow
    }
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
}

function Run-Step {
    param(
        [string]$Name,
        [string]$StepNumber,
        [scriptblock]$Command
    )
    Write-Host ""
    Write-Host "=== $StepNumber $Name ===" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Error en $Name (exit code: $LASTEXITCODE)" -ForegroundColor Red
        exit 1
    }
}

$BackendPath = "$PSScriptRoot\..\backend"
Set-Location $BackendPath

Write-Banner

# Preflight
Write-Host "=== Preflight (validación previa) ===" -ForegroundColor Cyan
npm run preflight:org -- $OrgId
if ($LASTEXITCODE -ne 0) {
    Write-Host "Preflight falló. Abortando." -ForegroundColor Red
    exit 1
}

# Paso 1: Regenerar datos de sesiones (sin violaciones básicas)
$regenerarArgs = @($OrgId, '--force', '--skip-violations')
if ($FromDate) { $regenerarArgs += '--from-date', $FromDate }
Run-Step -Name "Regenerar datos de sesiones (segmentos, eventos, geocercas, distancia)" -StepNumber "1/3" -Command {
    npm run regenerar:datos-sesiones -- @regenerarArgs
}

# Paso 2: Regenerar violaciones motor avanzado
$violacionesArgs = @($OrgId, '--concurrency', $Concurrency)
if ($FromDate) { $violacionesArgs += '--from-date', $FromDate }
Run-Step -Name "Regenerar violaciones de velocidad (motor avanzado)" -StepNumber "2/3" -Command {
    npm run regenerar:violaciones -- @violacionesArgs
}

# Paso 3: Recalcular KPIs
Run-Step -Name "Recalcular KPIs" -StepNumber "3/3" -Command {
    npm run recalcular:kpis -- $OrgId
}

# Post-check
Write-Host ""
Write-Host "=== Post-check (validación final) ===" -ForegroundColor Cyan
npm run postcheck:org -- $OrgId
if ($LASTEXITCODE -ne 0) {
    Write-Host "Post-check falló (revisar logs)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "=== Completado ===" -ForegroundColor Green
