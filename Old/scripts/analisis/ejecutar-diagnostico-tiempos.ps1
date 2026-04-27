# Script para ejecutar diagnóstico de tiempos por clave
# Uso: .\scripts\analisis\ejecutar-diagnostico-tiempos.ps1 -Date "2025-12-07" -VehicleId "DOBACK003"

param(
    [Parameter(Mandatory=$true)]
    [string]$Date,
    
    [Parameter(Mandatory=$false)]
    [string]$VehicleId = ""
)

$baseUrl = "http://localhost:9998"
$endpoint = "/api/debug/diagnostico-tiempos"

# Construir URL con parámetros
$url = "$baseUrl$endpoint?date=$Date"
if ($VehicleId) {
    $url += "&vehicleId=$VehicleId"
}

Write-Host "🔍 Ejecutando diagnóstico de tiempos..." -ForegroundColor Cyan
Write-Host "URL: $url" -ForegroundColor Gray
Write-Host ""

try {
    # Hacer petición GET (requiere autenticación, así que esto es solo para referencia)
    Write-Host "⚠️  Nota: Este endpoint requiere autenticación." -ForegroundColor Yellow
    Write-Host "   Por favor, ejecuta la petición desde el navegador o Postman con tu token de sesión." -ForegroundColor Yellow
    Write-Host ""
    Write-Host "📋 Comando curl (reemplaza TOKEN con tu token real):" -ForegroundColor Cyan
    Write-Host "curl -X GET `"$url`" -H `"Authorization: Bearer TOKEN`"" -ForegroundColor White
    Write-Host ""
    Write-Host "📋 O desde el navegador (con sesión iniciada):" -ForegroundColor Cyan
    Write-Host "$url" -ForegroundColor White
} catch {
    Write-Host "❌ Error: $_" -ForegroundColor Red
}
