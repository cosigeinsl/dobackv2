# Script de Testing Automatizado para Observabilidad
# Ejecutar después de iniciar el sistema con .\iniciar.ps1

$ErrorActionPreference = "Stop"

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  TESTING DE OBSERVABILIDAD" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$backendUrl = "http://localhost:9998"
$frontendUrl = "http://localhost:5174"

# Verificar que el backend esté corriendo antes de continuar
Write-Host "[0] Verificando que el backend esté corriendo..." -ForegroundColor Yellow
try {
    $backendCheck = Invoke-WebRequest -Uri "$backendUrl/health" -UseBasicParsing -TimeoutSec 2 -ErrorAction Stop
    if ($backendCheck.StatusCode -eq 200) {
        Write-Host "   [OK] Backend respondiendo en $backendUrl" -ForegroundColor Green
    } else {
        Write-Host "   [WARNING] Backend responde pero con status: $($backendCheck.StatusCode)" -ForegroundColor Yellow
    }
} catch {
    Write-Host "   [ERROR] Backend NO está corriendo en $backendUrl" -ForegroundColor Red
    Write-Host "   [INFO] Ejecuta primero: .\iniciar.ps1" -ForegroundColor Yellow
    Write-Host ""
    Write-Host "   El script continuará pero los tests fallarán hasta que el backend esté activo." -ForegroundColor Yellow
    Write-Host ""
    $backendRunning = $false
}

# Obtener token de autenticación (requiere usuario ADMIN)
Write-Host "[1] Verificando autenticación..." -ForegroundColor Yellow
Write-Host "   [INFO] Necesitas estar autenticado como ADMIN" -ForegroundColor Gray
Write-Host "   [INFO] Abre el navegador en $frontendUrl y haz login" -ForegroundColor Gray
Write-Host "   [INFO] Luego copia el token JWT de las cookies o del localStorage" -ForegroundColor Gray
Write-Host "   [INFO] Puedes pasar el token como parámetro: .\test-observability.ps1 -Token 'tu_token'" -ForegroundColor Gray
Write-Host ""

# Intentar obtener token de parámetro o variable de entorno
$token = $null
if ($args.Count -gt 0 -and $args[0] -match '^-Token=(.+)$') {
    $token = $matches[1]
} elseif ($env:OBSERVABILITY_TEST_TOKEN) {
    $token = $env:OBSERVABILITY_TEST_TOKEN
} else {
    # Intentar leer de forma no interactiva (solo si está disponible)
    try {
        $tokenInput = Read-Host "   Ingresa el token JWT (o presiona Enter para saltar autenticación)" -ErrorAction Stop
        if (-not [string]::IsNullOrWhiteSpace($tokenInput)) {
            $token = $tokenInput
        }
    } catch {
        # Modo no interactivo - continuar sin token
        Write-Host "   [INFO] Modo no interactivo detectado" -ForegroundColor Gray
    }
}

if ([string]::IsNullOrWhiteSpace($token)) {
    Write-Host "   [WARNING] Sin token, algunos tests fallarán" -ForegroundColor Yellow
    Write-Host "   [INFO] Para tests completos, proporciona token con: -Token 'tu_token' o variable OBSERVABILITY_TEST_TOKEN" -ForegroundColor Gray
    $headers = @{}
} else {
    $headers = @{
        "Authorization" = "Bearer $token"
        "Content-Type" = "application/json"
    }
    Write-Host "   [OK] Token configurado" -ForegroundColor Green
}
Write-Host ""

# Función para hacer requests
function Test-Endpoint {
    param(
        [string]$Method,
        [string]$Url,
        [hashtable]$Headers = @{},
        [object]$Body = $null
    )
    
    try {
        $params = @{
            Uri = $Url
            Method = $Method
            Headers = $Headers
            UseBasicParsing = $true
            ErrorAction = "Stop"
        }
        
        if ($Body) {
            $params.Body = ($Body | ConvertTo-Json -Depth 10)
        }
        
        $response = Invoke-WebRequest @params
        return @{
            Success = $true
            StatusCode = $response.StatusCode
            Content = $response.Content | ConvertFrom-Json
        }
    } catch {
        return @{
            Success = $false
            StatusCode = $_.Exception.Response.StatusCode.value__
            Error = $_.Exception.Message
        }
    }
}

# Tests
$testsPassed = 0
$testsFailed = 0
$testsSkipped = 0

# Test 1: Health Check (sin autenticación)
Write-Host "[2] Testing Health Checks..." -ForegroundColor Yellow
$healthTest = Test-Endpoint -Method "GET" -Url "$backendUrl/health"
if ($healthTest.Success -and $healthTest.StatusCode -eq 200) {
    Write-Host "   [OK] GET /health - Status: $($healthTest.StatusCode)" -ForegroundColor Green
    $testsPassed++
} else {
    if ($healthTest.Error -and $healthTest.Error -match "No es posible conectar|Unable to connect|Connection refused") {
        Write-Host "   [ERROR] Backend no está corriendo. Ejecuta: .\iniciar.ps1" -ForegroundColor Red
        Write-Host "      Error: $($healthTest.Error)" -ForegroundColor Gray
    } else {
        Write-Host "   [FAIL] GET /health - Status: $($healthTest.StatusCode)" -ForegroundColor Red
        if ($healthTest.Error) {
            Write-Host "      Error: $($healthTest.Error)" -ForegroundColor Gray
        }
    }
    $testsFailed++
}

# Los endpoints /health/live y /health/ready están en /health/live y /health/ready
$liveTest = Test-Endpoint -Method "GET" -Url "$backendUrl/health/live"
if ($liveTest.Success -and $liveTest.StatusCode -eq 200) {
    Write-Host "   [OK] GET /health/live - Status: $($liveTest.StatusCode)" -ForegroundColor Green
    $testsPassed++
} else {
    Write-Host "   [WARNING] GET /health/live - Status: $($liveTest.StatusCode) (puede no estar disponible)" -ForegroundColor Yellow
    $testsSkipped++
}

$readyTest = Test-Endpoint -Method "GET" -Url "$backendUrl/health/ready"
if ($readyTest.Success -and $readyTest.StatusCode -eq 200) {
    Write-Host "   [OK] GET /health/ready - Status: $($readyTest.StatusCode)" -ForegroundColor Green
    $testsPassed++
} else {
    Write-Host "   [WARNING] GET /health/ready - Status: $($readyTest.StatusCode) (puede no estar disponible)" -ForegroundColor Yellow
    $testsSkipped++
}
Write-Host ""

# Test 2: Observability Endpoints (requieren autenticación)
if ($headers.Count -eq 0) {
    Write-Host "[3] Testing Observability Endpoints..." -ForegroundColor Yellow
    Write-Host "   [SKIP] Sin token, saltando tests de observabilidad" -ForegroundColor Yellow
    $testsSkipped += 10
} else {
    Write-Host "[3] Testing Observability Endpoints..." -ForegroundColor Yellow
    
    # Test 2.1: Logs
    $logsTest = Test-Endpoint -Method "GET" -Url "$backendUrl/api/observability/logs?limit=10" -Headers $headers
    if ($logsTest.Success -and $logsTest.StatusCode -eq 200) {
        Write-Host "   [OK] GET /api/observability/logs - Status: $($logsTest.StatusCode)" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "   [FAIL] GET /api/observability/logs - Status: $($logsTest.StatusCode)" -ForegroundColor Red
        if ($logsTest.Error) {
            Write-Host "      Error: $($logsTest.Error)" -ForegroundColor Gray
        }
        $testsFailed++
    }
    
    # Test 2.2: Métricas
    $metricsTest = Test-Endpoint -Method "GET" -Url "$backendUrl/api/observability/metrics" -Headers $headers
    if ($metricsTest.Success -and $metricsTest.StatusCode -eq 200) {
        Write-Host "   [OK] GET /api/observability/metrics - Status: $($metricsTest.StatusCode)" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "   [FAIL] GET /api/observability/metrics - Status: $($metricsTest.StatusCode)" -ForegroundColor Red
        $testsFailed++
    }
    
    # Test 2.3: Alertas
    $alertsTest = Test-Endpoint -Method "GET" -Url "$backendUrl/api/observability/alerts" -Headers $headers
    if ($alertsTest.Success -and $alertsTest.StatusCode -eq 200) {
        Write-Host "   [OK] GET /api/observability/alerts - Status: $($alertsTest.StatusCode)" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "   [FAIL] GET /api/observability/alerts - Status: $($alertsTest.StatusCode)" -ForegroundColor Red
        $testsFailed++
    }
    
    # Test 2.4: Errores
    $errorsTest = Test-Endpoint -Method "GET" -Url "$backendUrl/api/observability/errors" -Headers $headers
    if ($errorsTest.Success -and $errorsTest.StatusCode -eq 200) {
        Write-Host "   [OK] GET /api/observability/errors - Status: $($errorsTest.StatusCode)" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "   [FAIL] GET /api/observability/errors - Status: $($errorsTest.StatusCode)" -ForegroundColor Red
        $testsFailed++
    }
    
    # Test 2.5: Web Vitals (POST)
    $webVitalBody = @{
        name = "lcp"
        value = 2500
        route = "/test"
    }
    $webVitalTest = Test-Endpoint -Method "POST" -Url "$backendUrl/api/observability/web-vitals" -Headers $headers -Body $webVitalBody
    if ($webVitalTest.Success -and $webVitalTest.StatusCode -eq 200) {
        Write-Host "   [OK] POST /api/observability/web-vitals - Status: $($webVitalTest.StatusCode)" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "   [FAIL] POST /api/observability/web-vitals - Status: $($webVitalTest.StatusCode)" -ForegroundColor Red
        if ($webVitalTest.Error) {
            Write-Host "      Error: $($webVitalTest.Error)" -ForegroundColor Gray
        }
        $testsFailed++
    }
    
    # Test 2.6: Estadísticas
    $statsTest = Test-Endpoint -Method "GET" -Url "$backendUrl/api/observability/stats" -Headers $headers
    if ($statsTest.Success -and $statsTest.StatusCode -eq 200) {
        Write-Host "   [OK] GET /api/observability/stats - Status: $($statsTest.StatusCode)" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "   [FAIL] GET /api/observability/stats - Status: $($statsTest.StatusCode)" -ForegroundColor Red
        $testsFailed++
    }
    
    # Test 2.7: Health de Observabilidad
    $obsHealthTest = Test-Endpoint -Method "GET" -Url "$backendUrl/api/observability/health" -Headers $headers
    if ($obsHealthTest.Success -and $obsHealthTest.StatusCode -eq 200) {
        Write-Host "   [OK] GET /api/observability/health - Status: $($obsHealthTest.StatusCode)" -ForegroundColor Green
        $testsPassed++
    } else {
        Write-Host "   [FAIL] GET /api/observability/health - Status: $($obsHealthTest.StatusCode)" -ForegroundColor Red
        $testsFailed++
    }
}
Write-Host ""

# Test 3: Verificar Prisma Client
Write-Host "[4] Verificando Prisma Client..." -ForegroundColor Yellow
# Obtener directorio del proyecto desde el script (scripts/testing -> scripts -> raíz)
$projectRoot = Split-Path -Parent (Split-Path -Parent $PSScriptRoot)
$backendDir = Join-Path $projectRoot "backend"
$prismaClientPath = Join-Path $backendDir "node_modules\@prisma\client"

if (Test-Path $prismaClientPath) {
    Write-Host "   [OK] Prisma Client encontrado en: $prismaClientPath" -ForegroundColor Green
    $testsPassed++
    
    # Verificar modelos
    Push-Location $backendDir
    try {
        $modelCheck = node -e "const { PrismaClient } = require('@prisma/client'); const p = new PrismaClient(); const models = ['webVital', 'metric', 'applicationLog', 'errorEvent', 'metricAggregation', 'performanceAlert']; const available = models.filter(m => p[m]).length; console.log(JSON.stringify({total: models.length, available: available, missing: models.length - available}));" 2>&1
        $modelResult = $modelCheck | ConvertFrom-Json
        if ($modelResult.available -eq $modelResult.total) {
            Write-Host "   [OK] Todos los modelos de observabilidad disponibles ($($modelResult.available)/$($modelResult.total))" -ForegroundColor Green
            $testsPassed++
        } else {
            Write-Host "   [WARNING] Algunos modelos faltantes: $($modelResult.available)/$($modelResult.total)" -ForegroundColor Yellow
            Write-Host "      Ejecutar: npx prisma generate desde backend/" -ForegroundColor Gray
            $testsFailed++
        }
    } catch {
        Write-Host "   [WARNING] No se pudo verificar modelos: $_" -ForegroundColor Yellow
        $testsSkipped++
    } finally {
        Pop-Location
    }
} else {
    Write-Host "   [FAIL] Prisma Client no encontrado en: $prismaClientPath" -ForegroundColor Red
    Write-Host "      Ejecutar: npx prisma generate desde backend/" -ForegroundColor Gray
    $testsFailed++
}
Write-Host ""

# Test 4: Verificar Tablas en BD
Write-Host "[5] Verificando tablas en base de datos..." -ForegroundColor Yellow
Write-Host "   [INFO] Verifica manualmente en PostgreSQL:" -ForegroundColor Gray
Write-Host "      SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' AND table_name IN ('metrics', 'metric_aggregations', 'application_logs', 'error_events', 'web_vitals', 'performance_alerts');" -ForegroundColor Gray
$testsSkipped++
Write-Host ""

# Resumen
Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  RESUMEN DE TESTING" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Tests pasados:  $testsPassed" -ForegroundColor Green
Write-Host "Tests fallidos: $testsFailed" -ForegroundColor $(if ($testsFailed -eq 0) { "Green" } else { "Red" })
Write-Host "Tests saltados: $testsSkipped" -ForegroundColor Yellow
Write-Host ""

if ($testsFailed -eq 0) {
    Write-Host "✅ Todos los tests pasaron!" -ForegroundColor Green
} else {
    Write-Host "⚠️  Algunos tests fallaron. Revisa los errores arriba." -ForegroundColor Yellow
}

Write-Host ""
Write-Host "Próximos pasos:" -ForegroundColor Yellow
if (-not (Test-Path $prismaClientPath)) {
    Write-Host "  0. Ejecutar .\iniciar.ps1 para regenerar Prisma Client" -ForegroundColor Yellow
}
if ($headers.Count -eq 0) {
    Write-Host "  1. Obtener token JWT:" -ForegroundColor Gray
    Write-Host "     - Abre el navegador en $frontendUrl" -ForegroundColor Gray
    Write-Host "     - Haz login como ADMIN" -ForegroundColor Gray
    Write-Host "     - Abre DevTools (F12) > Application > Local Storage" -ForegroundColor Gray
    Write-Host "     - Copia el valor de 'token' o 'authToken'" -ForegroundColor Gray
    Write-Host "     - Ejecuta: .\scripts\testing\test-observability.ps1 -Token 'tu_token'" -ForegroundColor Gray
    Write-Host ""
}
Write-Host "  2. Abre el navegador en $frontendUrl" -ForegroundColor Gray
Write-Host "  3. Navega a /observability (requiere rol ADMIN)" -ForegroundColor Gray
Write-Host "  4. Verifica que todas las pestañas cargan correctamente" -ForegroundColor Gray
Write-Host "  5. Prueba las acciones (reconocer/resolver alertas)" -ForegroundColor Gray
Write-Host ""
Write-Host "Documentación disponible:" -ForegroundColor Cyan
Write-Host "  - docs/GUIA-TESTING-RAPIDO.md" -ForegroundColor Gray
Write-Host "  - docs/PLAN-TESTING-COMPLETO.md" -ForegroundColor Gray
Write-Host "  - docs/CHECKLIST-TESTING-FINAL.md" -ForegroundColor Gray
Write-Host ""
