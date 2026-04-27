# Script Completo de Validación del Sistema DobackSoft V3
# Prueba, verifica, arregla y mejora todas las páginas y funcionalidades

param(
    [int]$MaxWaitTime = 300,  # Máximo tiempo de espera en segundos
    [switch]$SkipLogin = $false
)

$ErrorActionPreference = "Continue"
$backendUrl = "http://localhost:9998"
$frontendUrl = "http://localhost:5174"
$loginEmail = "antoniohermoso92@manager.com"
$loginPassword = "password123"

$results = @{
    StartTime        = Get-Date
    Login            = @{ Success = $false; Token = $null; User = $null }
    BackendEndpoints = @()
    FrontendPages    = @()
    DatabaseChecks   = @()
    Errors           = @()
    Warnings         = @()
    Improvements     = @()
    FixesApplied     = @()
}

function Write-ColorOutput {
    param([string]$Message, [string]$Color = 'White')
    Write-Host $Message -ForegroundColor $Color
}

function Wait-ForBackend {
    param([int]$MaxSeconds = 300)
    
    Write-ColorOutput "`n[FASE 0] Esperando a que el backend esté completamente listo..." 'Yellow'
    $startTime = Get-Date
    $attempt = 0
    
    while ($true) {
        $elapsed = ((Get-Date) - $startTime).TotalSeconds
        
        if ($elapsed -gt $MaxSeconds) {
            Write-ColorOutput "  [X] Timeout esperando backend despues de $MaxSeconds segundos" 'Red'
            return $false
        }
        
        $attempt++
        Write-ColorOutput "  Intento $attempt - Verificando backend... (${elapsed}s)" 'Gray'
        
        try {
            # Probar endpoint básico
            $test = Invoke-WebRequest -Uri "$backendUrl/" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
            if ($test.StatusCode -eq 200) {
                Write-ColorOutput "  [OK] Backend responde en raiz" 'Green'
                
                # Probar endpoint de auth
                try {
                    $authTest = Invoke-RestMethod -Uri "$backendUrl/api/auth/test" -Method GET -TimeoutSec 3 -ErrorAction Stop
                    Write-ColorOutput "  [OK] Rutas de auth disponibles!" 'Green'
                    return $true
                }
                catch {
                    Write-ColorOutput "  [...] Rutas de auth aun no disponibles, esperando..." 'Yellow'
                }
            }
        }
        catch {
            # Backend aún no responde
        }
        
        Start-Sleep -Seconds 5
    }
}

function Test-Login {
    Write-ColorOutput "`n[FASE 1] Autenticación..." 'Yellow'
    
    try {
        $body = @{
            email    = $loginEmail
            password = $loginPassword
        } | ConvertTo-Json
        
        $response = Invoke-RestMethod -Uri "$backendUrl/api/auth/login" `
            -Method POST `
            -Body $body `
            -ContentType "application/json" `
            -ErrorAction Stop
        
        $token = if ($response.data.token) { $response.data.token } else { $response.data.access_token }
        if ($token -and $response.data.user) {
            $results.Login.Success = $true
            $results.Login.Token = $token
            $results.Login.User = $response.data.user
            
            Write-ColorOutput "  [OK] Login exitoso" 'Green'
            Write-ColorOutput "  Usuario: $($response.data.user.email)" 'Gray'
            Write-ColorOutput "  Rol: $($response.data.user.role)" 'Gray'
            Write-ColorOutput "  OrganizationId: $($response.data.user.organizationId)" 'Gray'
            
            return $true
        }
    }
    catch {
        Write-ColorOutput "  [X] Error en login: $($_.Exception.Message)" 'Red'
        $results.Errors += "Login: $($_.Exception.Message)"
        return $false
    }
}

function Test-BackendEndpoint {
    param(
        [string]$Path,
        [string]$Method = "GET",
        [string]$Name,
        [string]$Priority = "P1",
        [hashtable]$Body = $null
    )
    
    $endpointResult = @{
        Path         = $Path
        Method       = $Method
        Name         = $Name
        Priority     = $Priority
        Status       = "Unknown"
        StatusCode   = 0
        ResponseTime = 0
        Errors       = @()
        Warnings     = @()
    }
    
    try {
        $headers = @{}
        if ($results.Login.Token) {
            $headers["Authorization"] = "Bearer $($results.Login.Token)"
        }
        
        $startTime = Get-Date
        $params = @{
            Uri         = "$backendUrl$Path"
            Method      = $Method
            Headers     = $headers
            TimeoutSec  = 10
            ErrorAction = "Stop"
        }
        
        if ($Body) {
            $params["Body"] = ($Body | ConvertTo-Json)
            $params["ContentType"] = "application/json"
        }
        
        $response = Invoke-RestMethod @params
        $responseTime = ((Get-Date) - $startTime).TotalMilliseconds
        
        $endpointResult.Status = "OK"
        $endpointResult.StatusCode = 200
        $endpointResult.ResponseTime = $responseTime
        
        if ($responseTime -gt 2000) {
            $endpointResult.Warnings += "Respuesta lenta: ${responseTime}ms"
            Write-ColorOutput "    [!] Lento: ${responseTime}ms" 'Yellow'
        }
        else {
            Write-ColorOutput "    [OK] (${responseTime}ms)" 'Green'
        }
        
    }
    catch {
        $endpointResult.Status = "Error"
        $errorMsg = $_.Exception.Message
        $endpointResult.Errors += $errorMsg
        
        if ($_.Exception.Response) {
            try {
                $statusCode = $_.Exception.Response.StatusCode.value__
                $endpointResult.StatusCode = $statusCode
                
                if ($statusCode -eq 401) {
                    Write-ColorOutput "    [!] No autorizado (401)" 'Yellow'
                }
                elseif ($statusCode -eq 404) {
                    Write-ColorOutput "    [!] No encontrado (404)" 'Yellow'
                }
                else {
                    Write-ColorOutput "    [X] Error ${statusCode}: $errorMsg" 'Red'
                }
            }
            catch {
                Write-ColorOutput "    [X] Error: $errorMsg" 'Red'
            }
        }
        else {
            Write-ColorOutput "    [X] Error: $errorMsg" 'Red'
        }
        
        $results.Errors += "${Method} ${Path}: $errorMsg"
    }
    
    $results.BackendEndpoints += $endpointResult
    return $endpointResult
}

function Test-FrontendPage {
    param(
        [string]$Path,
        [string]$Name,
        [string]$Priority = "P1"
    )
    
    $pageResult = @{
        Path       = $Path
        Name       = $Name
        Priority   = $Priority
        Status     = "Unknown"
        LoadTime   = 0
        StatusCode = 0
        Errors     = @()
        Warnings   = @()
        Checks     = @()
    }
    
    try {
        $startTime = Get-Date
        $response = Invoke-WebRequest -Uri "$frontendUrl$Path" `
            -UseBasicParsing `
            -TimeoutSec 15 `
            -ErrorAction Stop
        
        $loadTime = ((Get-Date) - $startTime).TotalMilliseconds
        $pageResult.LoadTime = $loadTime
        $pageResult.StatusCode = $response.StatusCode
        
        if ($response.StatusCode -eq 200) {
            $pageResult.Status = "OK"
            $pageResult.Checks += "Página carga correctamente"
            
            # Verificar contenido
            if ($response.Content.Length -gt 1000) {
                $pageResult.Checks += "Contenido presente"
            }
            else {
                $pageResult.Warnings += "Poco contenido en la página"
            }
            
            # Verificar tiempo de carga
            if ($loadTime -gt 5000) {
                $pageResult.Warnings += "Tiempo de carga lento: ${loadTime}ms"
                Write-ColorOutput "    [!] Carga lenta: ${loadTime}ms" 'Yellow'
            }
            else {
                Write-ColorOutput "    [OK] (${loadTime}ms)" 'Green'
            }
            
            # Verificar errores en HTML
            if ($response.Content -match 'error|Error|ERROR|exception|Exception') {
                $pageResult.Warnings += "Posibles errores detectados en HTML"
            }
            
        }
        else {
            $pageResult.Status = "Error"
            $pageResult.Errors += "Status code: $($response.StatusCode)"
            Write-ColorOutput "    [X] Status: $($response.StatusCode)" 'Red'
        }
        
    }
    catch {
        $pageResult.Status = "Error"
        $errorMsg = $_.Exception.Message
        $pageResult.Errors += $errorMsg
        Write-ColorOutput "    [X] Error: $errorMsg" 'Red'
        $results.Errors += "$Name ($Path): $errorMsg"
    }
    
    $results.FrontendPages += $pageResult
    return $pageResult
}

function Test-Database {
    Write-ColorOutput "`n[FASE 5] Verificando base de datos..." 'Yellow'
    
    # Verificar conexión a través de endpoints que usan BD
    $dbChecks = @(
        @{ Name = "Conexión BD (via /api/vehicles)"; Endpoint = "/api/vehicles"; Method = "GET" },
        @{ Name = "Queries eficientes (via /api/sessions)"; Endpoint = "/api/sessions"; Method = "GET" }
    )
    
    foreach ($check in $dbChecks) {
        Write-ColorOutput "  Verificando: $($check.Name)..." 'Cyan'
        $result = Test-BackendEndpoint -Path $check.Endpoint -Method $check.Method -Name $check.Name -Priority "P1"
        
        $dbResult = @{
            Name         = $check.Name
            Status       = $result.Status
            ResponseTime = $result.ResponseTime
        }
        
        if ($result.ResponseTime -gt 3000) {
            $dbResult.Warning = "Query lenta: ${result.ResponseTime}ms - posible problema de índices"
            $results.Warnings += $dbResult.Warning
        }
        
        $results.DatabaseChecks += $dbResult
    }
}

# ============================================================================
# EJECUCIÓN PRINCIPAL
# ============================================================================

Write-ColorOutput "`n========================================" 'Cyan'
Write-ColorOutput "  VALIDACIÓN COMPLETA DOBACKSOFT V3" 'Green'
Write-ColorOutput "========================================" 'Cyan'
Write-ColorOutput '' 'White'

# FASE 0: Esperar backend
if (-not (Wait-ForBackend -MaxSeconds $MaxWaitTime)) {
    Write-ColorOutput "`n[X] No se pudo conectar con el backend. Abortando." 'Red'
    exit 1
}

# FASE 1: Login
if (-not $SkipLogin) {
    if (-not (Test-Login)) {
        Write-ColorOutput "`n[X] No se pudo hacer login. Continuando sin autenticacion..." 'Yellow'
    }
}
else {
    Write-ColorOutput ("`n[FASE 1] Login omitido (" + "SkipLogin activado)") 'Yellow'
}

# FASE 2: Probar endpoints backend
Write-ColorOutput "`n[FASE 2] Probando endpoints backend..." 'Yellow'

$backendEndpoints = @(
    @{ Path = "/api/auth/verify"; Method = "GET"; Name = "Verificar Token"; Priority = "P0" },
    @{ Path = "/api/kpis/summary"; Method = "GET"; Name = "Resumen KPIs"; Priority = "P0" },
    @{ Path = "/api/sessions"; Method = "GET"; Name = "Sesiones"; Priority = "P0" },
    @{ Path = "/api/vehicles"; Method = "GET"; Name = "Vehículos"; Priority = "P0" },
    @{ Path = "/api/hotspots/critical-points"; Method = "GET"; Name = "Puntos Críticos"; Priority = "P1" },
    @{ Path = "/api/speed/statistics"; Method = "GET"; Name = "Estadísticas Velocidad"; Priority = "P1" },
    @{ Path = "/api/operational-keys/summary"; Method = "GET"; Name = "Claves Operacionales"; Priority = "P1" },
    @{ Path = "/api/geofences"; Method = "GET"; Name = "Geofences"; Priority = "P1" },
    @{ Path = "/api/alerts"; Method = "GET"; Name = "Alertas"; Priority = "P1" },
    @{ Path = "/api/reports"; Method = "GET"; Name = "Reportes"; Priority = "P1" }
)

foreach ($endpoint in $backendEndpoints) {
    $endpointDesc = "$($endpoint.Method) $($endpoint.Path)"
    Write-ColorOutput "  Probando: $($endpoint.Name) ($endpointDesc)..." 'Cyan'
    Test-BackendEndpoint -Path $endpoint.Path -Method $endpoint.Method -Name $endpoint.Name -Priority $endpoint.Priority
    Start-Sleep -Milliseconds 300
}

# FASE 3: Probar páginas frontend
Write-ColorOutput "`n[FASE 3] Probando páginas frontend..." 'Yellow'

$frontendPages = @(
    @{ Path = "/dashboard"; Name = "Panel de Control"; Priority = "P0" },
    @{ Path = "/dashboard?tab=0"; Name = "Panel Principal"; Priority = "P0" },
    @{ Path = "/dashboard?tab=1"; Name = "Estados y Tiempos"; Priority = "P0" },
    @{ Path = "/dashboard?tab=2"; Name = "Puntos Negros"; Priority = "P0" },
    @{ Path = "/dashboard?tab=3"; Name = "Velocidad"; Priority = "P0" },
    @{ Path = "/dashboard?tab=4"; Name = "Visor Operativo"; Priority = "P0" },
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

foreach ($page in $frontendPages) {
    Write-ColorOutput "  Probando: $($page.Name) ($($page.Path))..." 'Cyan'
    Test-FrontendPage -Path $page.Path -Name $page.Name -Priority $page.Priority
    Start-Sleep -Milliseconds 500
}

# FASE 4: Verificar base de datos
Test-Database

# FASE 5: Generar reporte
Write-ColorOutput "`n[FASE 6] Generando reporte..." 'Yellow'

$totalTime = ((Get-Date) - $results.StartTime).TotalSeconds
$successfulEndpoints = ($results.BackendEndpoints | Where-Object { $_.Status -eq "OK" }).Count
$failedEndpoints = ($results.BackendEndpoints | Where-Object { $_.Status -eq "Error" }).Count
$successfulPages = ($results.FrontendPages | Where-Object { $_.Status -eq "OK" }).Count
$failedPages = ($results.FrontendPages | Where-Object { $_.Status -eq "Error" }).Count

Write-ColorOutput "`n========================================" 'Cyan'
Write-ColorOutput '  RESUMEN DE VALIDACION' 'Green'
Write-ColorOutput "========================================" 'Cyan'
Write-ColorOutput '' 'White'
Write-ColorOutput ('Tiempo total: ' + [math]::Round($totalTime, 2) + 's') 'Cyan'
Write-ColorOutput '' 'White'
Write-ColorOutput "AUTENTICACIÓN:" 'Yellow'
Write-ColorOutput "  Login: $(if ($results.Login.Success) { '[OK] Exitoso' } else { '[X] Fallido' })" $(if ($results.Login.Success) { 'Green' } else { 'Red' })
Write-ColorOutput '' 'White'
Write-ColorOutput "ENDPOINTS BACKEND:" 'Yellow'
Write-ColorOutput ('  Total: ' + $results.BackendEndpoints.Count) 'Cyan'
Write-ColorOutput "  [OK] Exitosos: $successfulEndpoints" 'Green'
Write-ColorOutput "  [X] Fallidos: $failedEndpoints" 'Red'
Write-ColorOutput "  [!] Advertencias: $(($results.BackendEndpoints | Where-Object { $_.Warnings.Count -gt 0 }).Count)" 'Yellow'
Write-ColorOutput '' 'White'
Write-ColorOutput "PÁGINAS FRONTEND:" 'Yellow'
Write-ColorOutput ('  Total: ' + $results.FrontendPages.Count) 'Cyan'
Write-ColorOutput "  [OK] Exitosas: $successfulPages" 'Green'
Write-ColorOutput "  [X] Fallidas: $failedPages" 'Red'
Write-ColorOutput "  [!] Advertencias: $(($results.FrontendPages | Where-Object { $_.Warnings.Count -gt 0 }).Count)" 'Yellow'
Write-ColorOutput '' 'White'
Write-ColorOutput "BASE DE DATOS:" 'Yellow'
Write-ColorOutput ('  Checks realizados: ' + $results.DatabaseChecks.Count) 'Cyan'
Write-ColorOutput '' 'White'
Write-ColorOutput ('ERRORES TOTALES: ' + $results.Errors.Count) $(if ($results.Errors.Count -eq 0) { 'Green' } else { 'Red' })
Write-ColorOutput ('ADVERTENCIAS TOTALES: ' + $results.Warnings.Count) $(if ($results.Warnings.Count -eq 0) { 'Green' } else { 'Yellow' })
Write-ColorOutput '' 'White'

# Guardar resultados
$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$resultsFile = 'logs/validation-results-' + $timestamp + '.json'
$results | ConvertTo-Json -Depth 10 | Out-File -FilePath $resultsFile -Encoding UTF8
Write-ColorOutput ('Resultados guardados en: ' + $resultsFile) 'Gray'
Write-ColorOutput '' 'White'

# Mostrar errores si hay
if ($results.Errors.Count -gt 0) {
    Write-ColorOutput 'ERRORES ENCONTRADOS:' 'Red'
    foreach ($err in $results.Errors) {
        Write-ColorOutput ('  [X] ' + $err) 'Red'
    }
    Write-ColorOutput '' 'White'
}

# Mostrar advertencias si hay
if ($results.Warnings.Count -gt 0) {
    Write-ColorOutput 'ADVERTENCIAS:' 'Yellow'
    foreach ($warning in $results.Warnings) {
        Write-ColorOutput ('  [AVISO] ' + $warning) 'Yellow'
    }
    Write-ColorOutput '' 'White'
}

Write-Host 'Validacion completada' -ForegroundColor Green
Write-Host ''
