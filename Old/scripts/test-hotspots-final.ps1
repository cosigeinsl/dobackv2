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

Write-Host "`n🔍 Verificando endpoint hotspots...`n" -ForegroundColor Cyan

try {
    $response = Invoke-RestMethod -Method GET -Uri $url -Headers @{ "Authorization" = "Bearer $token" } -TimeoutSec 10
    
    Write-Host "✅ RESULTADO:" -ForegroundColor Green
    Write-Host "   Ranking count: $($response.ranking.Count)" -ForegroundColor White
    Write-Host "   Total clusters: $($response.total)" -ForegroundColor White
    
    if ($response.statistics) {
        Write-Host "`n📊 Estadísticas:" -ForegroundColor Yellow
        Write-Host "   Total eventos: $($response.statistics.totalEvents)" -ForegroundColor White
        Write-Host "   Graves: $($response.statistics.graveCount)" -ForegroundColor White
        Write-Host "   Moderadas: $($response.statistics.moderadaCount)" -ForegroundColor White
        Write-Host "   Leves: $($response.statistics.leveCount)" -ForegroundColor White
    }
    
    if ($response.ranking.Count -gt 0) {
        Write-Host "`n🎯 Top 3 Hotspots:" -ForegroundColor Cyan
        for ($i = 0; $i -lt [Math]::Min(3, $response.ranking.Count); $i++) {
            $cluster = $response.ranking[$i]
            Write-Host "   $($i+1). $($cluster.frequency) eventos @ ($([Math]::Round($cluster.lat, 6)), $([Math]::Round($cluster.lng, 6)))" -ForegroundColor White
        }
    }
    
    Write-Host "`n✅ ¡PUNTOS NEGROS FUNCIONANDO!" -ForegroundColor Green
    Write-Host ""
    
} catch {
    Write-Host "`n⚠️  Error: $($_.Exception.Message)" -ForegroundColor Yellow
    Write-Host "   Backend puede estar aún compilando. Espera 1-2 minutos más.`n" -ForegroundColor White
}
