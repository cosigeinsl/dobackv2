# =============================================================================
# Recalcular incidencias COMPLETAS + KPIs
# =============================================================================
# A diferencia de solo "npm run recalcular:kpis" (que solo re-lee stability_events
# ya guardados y escribe AdvancedVehicleKPI), este script:
#
#   1. Preflight     — valida org y sesiones
#   2. Datos sesión  — RE-genera segmentos, stability_events, geocercas, distancia
#   3. Violaciones   — motor avanzado de exceso de velocidad
#   4. KPIs          — AdvancedVehicleKPI por vehículo/día + invalida caché
#   5. Postcheck     — avisos si faltan datos
#
# Uso (desde la raíz del repo):
#   .\scripts\recalcular-incidencias-y-kpis.ps1 -OrgId "9d91c088-5941-40d7-8ff0-7bcd104fd563"
#   .\scripts\recalcular-incidencias-y-kpis.ps1 -OrgId "<guid>" -Concurrency 4
#   .\scripts\recalcular-incidencias-y-kpis.ps1 -OrgId "<guid>" -EventConcurrency 6
#   .\scripts\recalcular-incidencias-y-kpis.ps1 -OrgId "<guid>" -FromDate "2025-06-01"
#   .\scripts\recalcular-incidencias-y-kpis.ps1 -OrgId "<guid>" -VehicleId "8d4b386b-1a6e-4365-a46b-cb5ba5c90c47"
#
# Requiere: DATABASE_URL (raíz o backend\.env). Puede tardar mucho en orgs grandes.
# =============================================================================

param(
    [Parameter(Mandatory = $true, HelpMessage = "GUID de la organización")]
    [string]$OrgId,
    [Parameter(Mandatory = $false, HelpMessage = "Paralelismo motor violaciones (paso 2 violaciones)")]
    [int]$Concurrency = 2,
    [Parameter(Mandatory = $false, HelpMessage = "Sesiones en paralelo al regenerar eventos de estabilidad (paso 1, Fase 2). Default 3, probar 6-8 en local")]
    [int]$EventConcurrency = 3,
    [Parameter(Mandatory = $false)]
    [string]$FromDate = "",
    [Parameter(Mandatory = $false, HelpMessage = "Solo recalcular sesiones de este vehículo (GUID)")]
    [string]$VehicleId = ""
)

$ErrorActionPreference = "Stop"

$GUID_REGEX = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
if ($OrgId -notmatch $GUID_REGEX) {
    Write-Error "OrgId debe ser un GUID válido: $OrgId"
    exit 1
}

if ($FromDate -and $FromDate -notmatch '^\d{4}-\d{2}-\d{2}$') {
    Write-Error "FromDate debe ser YYYY-MM-DD: $FromDate"
    exit 1
}

function Write-Banner {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  INCIDENCIAS + KPIs (flujo completo)" -ForegroundColor Green
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  OrgId:        $OrgId" -ForegroundColor White
    Write-Host "  Concurrencia violaciones: $Concurrency" -ForegroundColor White
    Write-Host "  Concurrencia eventos (Fase 2): $EventConcurrency" -ForegroundColor White
    if ($FromDate) { Write-Host "  Desde fecha:   $FromDate" -ForegroundColor White }
    if ($VehicleId) { Write-Host "  Solo vehículo: $VehicleId" -ForegroundColor White }
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
}

function Run-Step {
    param([string]$Name, [string]$Step, [scriptblock]$Command)
    Write-Host ""
    Write-Host "=== $Step $Name ===" -ForegroundColor Cyan
    & $Command
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Error: $Name (código $LASTEXITCODE)" -ForegroundColor Red
        exit $LASTEXITCODE
    }
}

$BackendPath = (Resolve-Path (Join-Path $PSScriptRoot "..\backend")).Path
Set-Location $BackendPath

Write-Banner

Run-Step -Step "0/4" -Name "Preflight" -Command { npm run preflight:org -- $OrgId }

$datosArgs = @($OrgId, '--force', '--skip-violations', '--event-concurrency', "$EventConcurrency")
if ($FromDate) { $datosArgs += '--from-date', $FromDate }
if ($VehicleId) { $datosArgs += '--vehicle-id', $VehicleId }
Run-Step -Step "1/4" -Name "Regenerar eventos de estabilidad y datos de sesión" -Command {
    npm run regenerar:datos-sesiones -- @datosArgs
}

$violArgs = @($OrgId, '--concurrency', $Concurrency)
if ($FromDate) { $violArgs += '--from-date', $FromDate }
if ($VehicleId) { $violArgs += '--vehicle-id', $VehicleId }
Run-Step -Step "2/4" -Name "Regenerar violaciones de velocidad" -Command {
    npm run regenerar:violaciones -- @violArgs
}

$kpiArgs = @($OrgId)
if ($FromDate) { $kpiArgs += '--from-date', $FromDate }
if ($VehicleId) { $kpiArgs += '--vehicle-id', $VehicleId }
Run-Step -Step "3/4" -Name "Recalcular KPIs (AdvancedVehicleKPI)" -Command {
    npm run recalcular:kpis -- @kpiArgs
}

Write-Host ""
Write-Host "=== Postcheck ===" -ForegroundColor Cyan
npm run postcheck:org -- $OrgId
if ($LASTEXITCODE -ne 0) {
    Write-Host "Postcheck con avisos (revisar salida)" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Listo: incidencias regeneradas en BD y KPIs actualizados." -ForegroundColor Green
Write-Host ""
