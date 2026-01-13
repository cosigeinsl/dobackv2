$token = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AcnVnZXhwb3J0LmRlIiwicm9sZSI6IkFETUlOIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJpYXQiOjE3NjgyOTYzMDksImV4cCI6MTc2ODM4MjcwOX0.YsZl_pAL-yMP5JWCRLQ5kDYS05fn-oB-AfvHtYdjwd4"

$url = "http://localhost:9998/api/hotspots/ranking" +
       "?organizationId=a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26" +
       "&startDate=2025-10-04" +
       "&endDate=2025-12-09" +
       "&minFrequency=2" +
       "&clusterRadius=30" +
       "&mode=cluster" +
       "&limit=15" +
       "&forceRefresh=true"

Write-Host "`n🔍 Probando endpoint hotspots...`n" -ForegroundColor Cyan

try {
    $result = Invoke-RestMethod -Uri $url -Headers @{ "Authorization" = "Bearer $token" } -TimeoutSec 15
    
    if ($result.ranking.Count -gt 0) {
        Write-Host "✅ ¡FUNCIONA PERFECTAMENTE!" -ForegroundColor Green
        Write-Host "`n📊 RESULTADOS:" -ForegroundColor Cyan
        Write-Host "   Clusters encontrados: $($result.ranking.Count)" -ForegroundColor White
        Write-Host "   Total: $($result.total)" -ForegroundColor White
        
        if ($result.statistics) {
            Write-Host "`n📈 Estadísticas:" -ForegroundColor Yellow
            Write-Host "   Total eventos: $($result.statistics.totalEvents)" -ForegroundColor White
            Write-Host "   Graves: $($result.statistics.graveCount)" -ForegroundColor White
            Write-Host "   Moderadas: $($result.statistics.moderadaCount)" -ForegroundColor White
            Write-Host "   Leves: $($result.statistics.leveCount)" -ForegroundColor White
        }
        
        Write-Host "`n🎯 Top 3 Hotspots:" -ForegroundColor Cyan
        for ($i = 0; $i -lt [Math]::Min(3, $result.ranking.Count); $i++) {
            $cluster = $result.ranking[$i]
            $lat = [Math]::Round($cluster.lat, 6)
            $lng = [Math]::Round($cluster.lng, 6)
            Write-Host "   $($i+1). $($cluster.frequency) eventos @ ($lat, $lng)" -ForegroundColor White
        }
        
        Write-Host "`n✅ PROBLEMA RESUELTO - Puntos Negros funcionando correctamente!`n" -ForegroundColor Green
    } else {
        Write-Host "⚠️  El endpoint responde pero sin datos (0 clusters)" -ForegroundColor Yellow
        Write-Host "   Verifica las fechas: 04/10/2025 - 09/12/2025`n" -ForegroundColor White
    }
} catch {
    Write-Host "❌ ERROR: $($_.Exception.Message)" -ForegroundColor Red
    Write-Host "`nDetalles:" -ForegroundColor Yellow
    Write-Host $_.Exception -ForegroundColor White
    Write-Host ""
}
