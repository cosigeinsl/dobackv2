# Ejecutar auditoría BBDD completa - Pre-producción
# Ejecuta todos los scripts de auditoría y muestra resumen.
# Uso: .\scripts\ejecutar-auditoria-bbdd.ps1

$ErrorActionPreference = "Stop"
$backendDir = Join-Path $PSScriptRoot "..\backend"

Write-Host "=== Auditoría BBDD DobackSoft ===" -ForegroundColor Cyan
Write-Host ""

# 1. Auditoría completa
Write-Host "1. audit:bbdd-completa" -ForegroundColor Yellow
Push-Location $backendDir
try {
    npm run audit:bbdd-completa
} finally {
    Pop-Location
}
Write-Host ""

# 2. Schema consistency
Write-Host "2. audit:schema-consistency" -ForegroundColor Yellow
Push-Location $backendDir
try {
    npm run audit:schema-consistency
} finally {
    Pop-Location
}
Write-Host ""

# 3. case_studies
Write-Host "3. audit:case-studies-org" -ForegroundColor Yellow
Push-Location $backendDir
try {
    npm run audit:case-studies-org
} finally {
    Pop-Location
}
Write-Host ""

Write-Host "=== Auditoría completada ===" -ForegroundColor Cyan
Write-Host "Informe: docs\04-auditorias\AUDITORIA-BBDD-PRE-PRODUCCION-2026-02-10.md"
