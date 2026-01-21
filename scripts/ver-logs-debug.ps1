# Script para ver logs de DEBUG fácilmente
# Uso: .\scripts\ver-logs-debug.ps1

param(
    [string]$Filtro = "Error|error",
    [string]$Area = "",
    [int]$Ultimas = 0
)

$logPath = ".cursor\debug.log"

if (-not (Test-Path $logPath)) {
    Write-Host "❌ El archivo debug.log no existe aún." -ForegroundColor Red
    Write-Host ""
    Write-Host "Asegúrate de:" -ForegroundColor Yellow
    Write-Host "  1. Backend reiniciado con DEBUG_MODE=true" -ForegroundColor Yellow
    Write-Host "  2. Haber ejecutado alguna operación (upload, KPIs, eventos)" -ForegroundColor Yellow
    exit
}

Write-Host "📊 Analizando logs de DEBUG..." -ForegroundColor Cyan
Write-Host ""

$logs = Get-Content $logPath

# Aplicar filtros
if ($Area -ne "") {
    $logs = $logs | Select-String $Area
}

if ($Filtro -ne "") {
    $logs = $logs | Select-String $Filtro
}

# Limitar a últimas N líneas
if ($Ultimas -gt 0) {
    $logs = $logs | Select-Object -Last $Ultimas
}

# Mostrar resultados
if ($logs) {
    Write-Host "=== RESULTADOS ENCONTRADOS ===" -ForegroundColor Green
    Write-Host ""
    $logs | ForEach-Object { Write-Host $_ }
    Write-Host ""
    Write-Host "Total: $($logs.Count) líneas" -ForegroundColor Green
} else {
    Write-Host "✅ No se encontraron resultados con el filtro: $Filtro" -ForegroundColor Yellow
}

Write-Host ""
Write-Host "💡 Tip: Usa -Area 'KPIsSummaryService' para filtrar por área" -ForegroundColor Gray
Write-Host "💡 Tip: Usa -Ultimas 20 para ver solo las últimas 20 líneas" -ForegroundColor Gray
