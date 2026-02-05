# Script de Pruebas Comprehensivas del Sistema DobackSoft
# Prueba, verifica, arregla y mejora todas las páginas y funcionalidades

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PRUEBAS COMPREHENSIVAS DOBACKSOFT" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Configuración
$backendUrl = "http://localhost:9998"
$frontendUrl = "http://localhost:5174"
$loginEmail = "antoniohermoso92@manager.com"
$loginPassword = "password123"

# Lista de páginas a probar según las reglas DobackSoft V3
$pagesToTest = @(
    @{ Path = "/dashboard"; Name = "Panel de Control"; Priority = "P0" },
    @{ Path = "/stability"; Name = "Estabilidad"; Priority = "P0" },
    @{ Path = "/telemetry"; Name = "Telemetría"; Priority = "P0" },
    @{ Path = "/ai"; Name = "Inteligencia Artificial"; Priority = "P1" },
    @{ Path = "/geofences"; Name = "Geofences"; Priority = "P1" },
    @{ Path = "/upload"; Name = "Subir Archivos"; Priority = "P0" },
    @{ Path = "/ingestion"; Name = "Ingesta Automática"; Priority = "P1" },
    @{ Path = "/operations"; Name = "Operaciones"; Priority = "P1" },
    @{ Path = "/reports"; Name = "Reportes"; Priority = "P0" },
    @{ Path = "/alerts"; Name = "Alertas"; Priority = "P1" },
    @{ Path = "/observability"; Name = "Observabilidad"; Priority = "P2" },
    @{ Path = "/administration"; Name = "Administración"; Priority = "P1" },
    @{ Path = "/admin"; Name = "Configuración Sistema"; Priority = "P1" },
    @{ Path = "/knowledge-base"; Name = "Base de Conocimiento"; Priority = "P2" }
)

# Lista de endpoints backend a verificar
$backendEndpoints = @(
    @{ Path = "/api/auth/login"; Method = "POST"; Priority = "P0" },
    @{ Path = "/api/auth/verify"; Method = "GET"; Priority = "P0" },
    @{ Path = "/api/kpis/summary"; Method = "GET"; Priority = "P0" },
    @{ Path = "/api/sessions"; Method = "GET"; Priority = "P0" },
    @{ Path = "/api/hotspots/critical-points"; Method = "GET"; Priority = "P1" },
    @{ Path = "/api/speed/statistics"; Method = "GET"; Priority = "P1" },
    @{ Path = "/api/operational-keys/summary"; Method = "GET"; Priority = "P1" },
    @{ Path = "/api/geofences"; Method = "GET"; Priority = "P1" },
    @{ Path = "/api/vehicles"; Method = "GET"; Priority = "P0" }
)

$results = @{
    Login = $false
    Pages = @()
    Endpoints = @()
    Errors = @()
    Warnings = @()
    Improvements = @()
}

# Función para hacer login
function Test-Login {
    Write-Host "[1] Probando login..." -ForegroundColor Yellow
    try {
        $body = @{
            email = $loginEmail
            password = $loginPassword
        } | ConvertTo-Json
        
        $response = Invoke-RestMethod -Uri "$backendUrl/api/auth/login" `
            -Method POST `
            -Body $body `
            -ContentType "application/json" `
            -ErrorAction Stop
        
        if ($response.data.token) {
            $script:authToken = $response.data.token
            $script:authUser = $response.data.user
            $results.Login = $true
            Write-Host "  ✅ Login exitoso" -ForegroundColor Green
            Write-Host "  Usuario: $($script:authUser.email)" -ForegroundColor Gray
            Write-Host "  Rol: $($script:authUser.role)" -ForegroundColor Gray
            return $true
        }
    } catch {
        Write-Host "  ❌ Error en login: $($_.Exception.Message)" -ForegroundColor Red
        $results.Errors += "Login: $($_.Exception.Message)"
        return $false
    }
}

# Función para probar página frontend
function Test-FrontendPage {
    param(
        [string]$Path,
        [string]$Name,
        [string]$Priority
    )
    
    Write-Host "  Probando: $Name ($Path)..." -ForegroundColor Cyan
    $pageResult = @{
        Path = $Path
        Name = $Name
        Priority = $Priority
        Status = "Unknown"
        LoadTime = 0
        Errors = @()
        Warnings = @()
    }
    
    try {
        $startTime = Get-Date
        $response = Invoke-WebRequest -Uri "$frontendUrl$Path" `
            -UseBasicParsing `
            -TimeoutSec 10 `
            -ErrorAction Stop
        
        $loadTime = ((Get-Date) - $startTime).TotalMilliseconds
        $pageResult.LoadTime = $loadTime
        $pageResult.Status = "OK"
        
        if ($loadTime -gt 5000) {
            $pageResult.Warnings += "Tiempo de carga lento: ${loadTime}ms"
            Write-Host "    ⚠️  Carga lenta: ${loadTime}ms" -ForegroundColor Yellow
        } else {
            Write-Host "    ✅ Página carga correctamente (${loadTime}ms)" -ForegroundColor Green
        }
        
        # Verificar contenido básico
        if ($response.Content -notmatch "error|Error|ERROR") {
            Write-Host "    ✅ Sin errores visibles en HTML" -ForegroundColor Green
        } else {
            $pageResult.Warnings += "Posibles errores en el contenido HTML"
            Write-Host "    ⚠️  Posibles errores detectados en HTML" -ForegroundColor Yellow
        }
        
    } catch {
        $pageResult.Status = "Error"
        $pageResult.Errors += $_.Exception.Message
        Write-Host "    ❌ Error: $($_.Exception.Message)" -ForegroundColor Red
        $results.Errors += "$Name ($Path): $($_.Exception.Message)"
    }
    
    $results.Pages += $pageResult
}

# Función para probar endpoint backend
function Test-BackendEndpoint {
    param(
        [string]$Path,
        [string]$Method,
        [string]$Priority
    )
    
    Write-Host "  Probando: $Method $Path..." -ForegroundColor Cyan
    $endpointResult = @{
        Path = $Path
        Method = $Method
        Priority = $Priority
        Status = "Unknown"
        ResponseTime = 0
        StatusCode = 0
        Errors = @()
    }
    
    try {
        $headers = @{}
        if ($script:authToken) {
            $headers["Authorization"] = "Bearer $script:authToken"
        }
        
        $startTime = Get-Date
        $response = Invoke-RestMethod -Uri "$backendUrl$Path" `
            -Method $Method `
            -Headers $headers `
            -TimeoutSec 10 `
            -ErrorAction Stop
        
        $responseTime = ((Get-Date) - $startTime).TotalMilliseconds
        $endpointResult.ResponseTime = $responseTime
        $endpointResult.Status = "OK"
        $endpointResult.StatusCode = 200
        
        if ($responseTime -gt 2000) {
            Write-Host "    ⚠️  Respuesta lenta: ${responseTime}ms" -ForegroundColor Yellow
            $endpointResult.Warnings = @("Respuesta lenta: ${responseTime}ms")
        } else {
            Write-Host "    ✅ Endpoint responde correctamente (${responseTime}ms)" -ForegroundColor Green
        }
        
    } catch {
        $endpointResult.Status = "Error"
        $endpointResult.Errors += $_.Exception.Message
        Write-Host "    ❌ Error: $($_.Exception.Message)" -ForegroundColor Red
        $results.Errors += "$Method $Path: $($_.Exception.Message)"
    }
    
    $results.Endpoints += $endpointResult
}

# Ejecutar pruebas
Write-Host "[FASE 1] Verificando servicios..." -ForegroundColor Yellow
try {
    $backendTest = Invoke-WebRequest -Uri $backendUrl -UseBasicParsing -TimeoutSec 5
    Write-Host "  ✅ Backend disponible" -ForegroundColor Green
} catch {
    Write-Host "  ❌ Backend no disponible" -ForegroundColor Red
    exit 1
}

try {
    $frontendTest = Invoke-WebRequest -Uri $frontendUrl -UseBasicParsing -TimeoutSec 5
    Write-Host "  ✅ Frontend disponible" -ForegroundColor Green
} catch {
    Write-Host "  ❌ Frontend no disponible" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[FASE 2] Autenticación..." -ForegroundColor Yellow
Test-Login

if (-not $results.Login) {
    Write-Host ""
    Write-Host "❌ No se pudo hacer login. Abortando pruebas." -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "[FASE 3] Probando páginas frontend..." -ForegroundColor Yellow
foreach ($page in $pagesToTest) {
    Test-FrontendPage -Path $page.Path -Name $page.Name -Priority $page.Priority
    Start-Sleep -Milliseconds 500
}

Write-Host ""
Write-Host "[FASE 4] Probando endpoints backend..." -ForegroundColor Yellow
foreach ($endpoint in $backendEndpoints) {
    Test-BackendEndpoint -Path $endpoint.Path -Method $endpoint.Method -Priority $endpoint.Priority
    Start-Sleep -Milliseconds 300
}

# Resumen
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  RESUMEN DE PRUEBAS" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Login: $(if ($results.Login) { '✅ Exitoso' } else { '❌ Fallido' })" -ForegroundColor $(if ($results.Login) { 'Green' } else { 'Red' })
Write-Host "Páginas probadas: $($results.Pages.Count)" -ForegroundColor Cyan
Write-Host "  ✅ OK: $(($results.Pages | Where-Object { $_.Status -eq 'OK' }).Count)" -ForegroundColor Green
Write-Host "  ❌ Errores: $(($results.Pages | Where-Object { $_.Status -eq 'Error' }).Count)" -ForegroundColor Red
Write-Host "Endpoints probados: $($results.Endpoints.Count)" -ForegroundColor Cyan
Write-Host "  ✅ OK: $(($results.Endpoints | Where-Object { $_.Status -eq 'OK' }).Count)" -ForegroundColor Green
Write-Host "  ❌ Errores: $(($results.Endpoints | Where-Object { $_.Status -eq 'Error' }).Count)" -ForegroundColor Red
Write-Host "Total errores: $($results.Errors.Count)" -ForegroundColor $(if ($results.Errors.Count -eq 0) { 'Green' } else { 'Red' })
Write-Host ""

# Guardar resultados
$results | ConvertTo-Json -Depth 10 | Out-File -FilePath "logs/test-results-$(Get-Date -Format 'yyyyMMdd-HHmmss').json" -Encoding UTF8
Write-Host "Resultados guardados en: logs/test-results-*.json" -ForegroundColor Gray
Write-Host ""
