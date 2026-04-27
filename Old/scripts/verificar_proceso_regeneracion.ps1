# Script para verificar si el proceso de regeneración está corriendo

Write-Host "`n🔍 VERIFICANDO PROCESOS DE REGENERACIÓN`n" -ForegroundColor Cyan

# Buscar procesos node relacionados con regeneración
$processes = Get-Process | Where-Object {
    $_.ProcessName -eq "node" -or $_.ProcessName -eq "node.exe"
} | Select-Object Id, ProcessName, StartTime, @{Name="CommandLine";Expression={(Get-WmiObject Win32_Process -Filter "ProcessId = $($_.Id)").CommandLine}}

if ($processes.Count -eq 0) {
    Write-Host "❌ No hay procesos node corriendo" -ForegroundColor Red
} else {
    Write-Host "✅ Procesos node encontrados: $($processes.Count)" -ForegroundColor Green
    foreach ($proc in $processes) {
        $cmdLine = $proc.CommandLine
        if ($cmdLine -match "regenerar-datos-sesiones") {
            Write-Host "   ✅ Proceso de regeneración activo (PID: $($proc.Id))" -ForegroundColor Green
            Write-Host "      Iniciado: $($proc.StartTime)" -ForegroundColor Gray
        } else {
            Write-Host "   ⚠️  Otro proceso node (PID: $($proc.Id))" -ForegroundColor Yellow
        }
    }
}

Write-Host "`n💡 Para ver el progreso completo, ejecuta:" -ForegroundColor Cyan
Write-Host "   npx ts-node scripts/monitor_event_regeneration.ts`n" -ForegroundColor White
