# Regeneración completa en contenedor aparte (no se interrumpe si el backend se reinicia)
# Uso: .\scripts\regenerar-en-contenedor.ps1 -OrgId "guid" [-FromDate "2025-05-04"]
#
# Ejemplo:
#   .\scripts\regenerar-en-contenedor.ps1 -OrgId "9d91c088-5941-40d7-8ff0-7bcd104fd563"
#   .\scripts\regenerar-en-contenedor.ps1 -OrgId "9d91c088-5941-40d7-8ff0-7bcd104fd563" -FromDate "2025-05-04"

param(
    [Parameter(Mandatory = $true)]
    [string]$OrgId,
    [Parameter(Mandatory = $false)]
    [string]$FromDate = ""
)

$ErrorActionPreference = "Stop"

$GUID_REGEX = '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$'
if ($OrgId -notmatch $GUID_REGEX) {
    Write-Error "OrgId no tiene formato GUID válido: $OrgId"
    exit 1
}

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = (Get-Item $scriptDir).Parent.FullName

$args = @($OrgId)
if ($FromDate) { $args += "--from-date", $FromDate }

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  REGENERACIÓN EN CONTENEDOR APARTE" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  OrgId:    $OrgId" -ForegroundColor White
if ($FromDate) { Write-Host "  FromDate: $FromDate" -ForegroundColor White }
Write-Host "  Comando:  docker compose run --rm backend npm run regenerar:all:standalone -- $($args -join ' ')" -ForegroundColor Gray
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Push-Location $projectRoot
try {
    docker compose run --rm backend npm run regenerar:all:standalone -- @args
    $exitCode = $LASTEXITCODE
} finally {
    Pop-Location
}

exit $exitCode
