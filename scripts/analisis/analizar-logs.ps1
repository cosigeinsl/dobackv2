# Script PowerShell para analizar logs del backend

$logs = Get-ChildItem "logs\backend_20260121_*.log" | Select-Object -First 5

$totalEventos = 0
$totalSesiones = 0
$gpsStartLate = 0
$offsetsBloqueados = 0
$correlaciones = 0
$ratiosVentana = @()
$ratiosSolape = @()
$gapsLeading = @()

Write-Host "`n📊 Analizando logs del backend...`n"

foreach ($log in $logs) {
    Write-Host "📄 Analizando $($log.Name)..."
    
    $contenido = Get-Content $log.FullName -Raw
    
    # Eventos
    $eventosMatches = [regex]::Matches($contenido, "Guardados (\d+) eventos")
    foreach ($match in $eventosMatches) {
        $totalEventos += [int]$match.Groups[1].Value
        $totalSesiones++
    }
    
    # Correlaciones
    $correlaciones += ([regex]::Matches($contenido, "\[CORRELACIÓN GPS\]")).Count
    
    # GPS_START_LATE
    $gpsStartLate += ([regex]::Matches($contenido, "GPS_START_LATE")).Count
    
    # Offsets bloqueados
    $offsetsBloqueados += ([regex]::Matches($contenido, "Offset bloqueado")).Count
    
    # Ratios y gaps (buscar líneas individuales)
    $ratioVentanaMatches = Select-String -Path $log.FullName -Pattern "ratioVentana.*?(\d+\.\d+)" | ForEach-Object { [double]$_.Matches.Groups[1].Value }
    $ratiosVentana += $ratioVentanaMatches
    
    $ratioSolapeMatches = Select-String -Path $log.FullName -Pattern "ratioVentanaEnSolape.*?(\d+\.\d+)" | ForEach-Object { [double]$_.Matches.Groups[1].Value }
    $ratiosSolape += $ratioSolapeMatches
    
    $gapMatches = Select-String -Path $log.FullName -Pattern "leadingGapSec.*?(\d+)" | ForEach-Object { [int]$_.Matches.Groups[1].Value }
    $gapsLeading += $gapMatches
}

Write-Host "`n" + ("=" * 80)
Write-Host "📊 REPORTE DE ESTADÍSTICAS - LOGS BACKEND"
Write-Host ("=" * 80) + "`n"

Write-Host "🔗 CORRELACIÓN GPS:"
Write-Host "   Total correlaciones: $correlaciones"
$pctGPSLate = if ($correlaciones -gt 0) { [math]::Round(($gpsStartLate / $correlaciones) * 100, 1) } else { 0 }
Write-Host "   GPS empieza tarde: $gpsStartLate ($pctGPSLate%)`n"

if ($ratiosVentana.Count -gt 0) {
    $rvSorted = $ratiosVentana | Sort-Object
    $rvMean = ($ratiosVentana | Measure-Object -Average).Average
    $rvMedian = $rvSorted[[math]::Floor($rvSorted.Count / 2)]
    $rvMin = $rvSorted[0]
    $rvMax = $rvSorted[-1]
    $rvP90 = $rvSorted[[math]::Floor($rvSorted.Count * 0.9)]
    
    Write-Host "   Ratio Ventana (global):"
    Write-Host "     Media: $([math]::Round($rvMean * 100, 1))% | Mediana: $([math]::Round($rvMedian * 100, 1))%"
    Write-Host "     Rango: $([math]::Round($rvMin * 100, 1))% - $([math]::Round($rvMax * 100, 1))% | P90: $([math]::Round($rvP90 * 100, 1))%`n"
}

if ($ratiosSolape.Count -gt 0) {
    $rsSorted = $ratiosSolape | Sort-Object
    $rsMean = ($ratiosSolape | Measure-Object -Average).Average
    $rsMedian = $rsSorted[[math]::Floor($rsSorted.Count / 2)]
    $rsMin = $rsSorted[0]
    $rsMax = $rsSorted[-1]
    $rsP90 = $rsSorted[[math]::Floor($rsSorted.Count * 0.9)]
    
    Write-Host "   Ratio Ventana (en solape):"
    Write-Host "     Media: $([math]::Round($rsMean * 100, 1))% | Mediana: $([math]::Round($rsMedian * 100, 1))%"
    Write-Host "     Rango: $([math]::Round($rsMin * 100, 1))% - $([math]::Round($rsMax * 100, 1))% | P90: $([math]::Round($rsP90 * 100, 1))%`n"
}

if ($gapsLeading.Count -gt 0) {
    $glSorted = $gapsLeading | Sort-Object
    $glMean = ($gapsLeading | Measure-Object -Average).Average
    $glMedian = $glSorted[[math]::Floor($glSorted.Count / 2)]
    $glMin = $glSorted[0]
    $glMax = $glSorted[-1]
    $glP90 = $glSorted[[math]::Floor($glSorted.Count * 0.9)]
    
    Write-Host "   Gaps de arranque (leading gaps):"
    $glMeanMin = [math]::Round($glMean / 60, 1)
    $glMedianMin = [math]::Round($glMedian / 60, 1)
    $glP90Min = [math]::Round($glP90 / 60, 1)
    Write-Host "     Media: $([math]::Round($glMean, 1))s ($glMeanMin min)"
    Write-Host "     Mediana: $([math]::Round($glMedian, 1))s ($glMedianMin min)"
    Write-Host "     P90: $([math]::Round($glP90, 1))s ($glP90Min min)"
    Write-Host "     Rango: $([math]::Round($glMin, 1))s - $([math]::Round($glMax, 1))s`n"
}

Write-Host "⚙️ COMPENSACIÓN DE OFFSET:"
Write-Host "   Offsets bloqueados (gap de arranque): $offsetsBloqueados`n"

Write-Host "🎯 EVENTOS:"
Write-Host "   Total guardados: $totalEventos"
Write-Host "   Sesiones procesadas: $totalSesiones"
if ($totalSesiones -gt 0) {
    Write-Host "   Promedio por sesión: $([math]::Round($totalEventos / $totalSesiones, 2)) eventos`n"
}

Write-Host ("=" * 80)
Write-Host "✅ Análisis completado`n"
