# Script de monitoreo continuo de regeneración de eventos
# Ejecuta el script de monitoreo cada 30 segundos

$scriptPath = "c:\Users\Cosigein SL\Desktop\DobackSoft"
$monitorScript = "scripts\monitor_event_regeneration.ts"

Write-Host "🔄 MONITOREO CONTINUO DE REGENERACIÓN DE EVENTOS" -ForegroundColor Cyan
Write-Host "Presiona Ctrl+C para detener`n" -ForegroundColor Yellow

while ($true) {
    Clear-Host
    Write-Host "🔄 MONITOREO CONTINUO - $(Get-Date -Format 'HH:mm:ss')`n" -ForegroundColor Cyan
    
    Set-Location $scriptPath
    npx ts-node $monitorScript 2>&1 | Out-String
    
    Write-Host "`n⏳ Esperando 30 segundos... (Ctrl+C para detener)" -ForegroundColor Gray
    Start-Sleep -Seconds 30
}
