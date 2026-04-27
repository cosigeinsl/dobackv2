if (-not $env:TOMTOM_API_KEY) {
    Write-Error "TOMTOM_API_KEY environment variable is required"
    exit 1
}

$apiKey = $env:TOMTOM_API_KEY
$lat = 40.4168
$lon = -3.7038

Write-Host "`nProbando TomTom API...`n" -ForegroundColor Cyan

$url = "https://api.tomtom.com/routing/1/calculateRoute/${lat},${lon}:${lat},${lon}/json?key=${apiKey}&routeType=fastest"

try {
    $result = Invoke-RestMethod -Uri $url -Method GET -TimeoutSec 15

    if ($result) {
        Write-Host "OK - TomTom API responde correctamente" -ForegroundColor Green
        Write-Host "Routes: $($result.routes.Count)" -ForegroundColor White
    }
} catch {
    Write-Error "Error conectando con TomTom API: $($_.Exception.Message)"
    exit 1
}
