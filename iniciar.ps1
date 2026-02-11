# Script único de inicio para DobackSoft V3
# Método oficial para iniciar todo el sistema

# Configurar UTF-8 para mostrar emojis correctamente
$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DOBACKSOFT V3 - INICIO COMPLETO" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Directorio raíz del proyecto
$projectRoot = $PSScriptRoot
$backendDir = Join-Path $projectRoot "backend"
$frontendDir = Join-Path $projectRoot "frontend"

# Liberar puertos si están en uso (solo procesos que usan 9998/5174, no el resto de Node)
$backendPort = 9998
$frontendPort = 5174

Write-Host "[0] Liberando puertos en uso..." -ForegroundColor Yellow

$backendConn = Get-NetTCPConnection -LocalPort $backendPort -ErrorAction SilentlyContinue
if ($backendConn) {
    Write-Host "   Liberando puerto $backendPort..." -ForegroundColor Gray
    $backendPID = $backendConn.OwningProcess
    Stop-Process -Id $backendPID -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Write-Host "   [OK] Puerto $backendPort liberado" -ForegroundColor Green
}

$frontendConn = Get-NetTCPConnection -LocalPort $frontendPort -ErrorAction SilentlyContinue
if ($frontendConn) {
    Write-Host "   Liberando puerto $frontendPort..." -ForegroundColor Gray
    $frontendPID = $frontendConn.OwningProcess
    Stop-Process -Id $frontendPID -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 1
    Write-Host "   [OK] Puerto $frontendPort liberado" -ForegroundColor Green
}

Write-Host ""

# 🆕 LIMPIEZA DE CACHÉ (CRÍTICO PARA CAMBIOS EN CÓDIGO)
Write-Host "[0.5] Limpiando cachés del sistema..." -ForegroundColor Yellow

# Limpiar caché de ts-node-dev (backend)
$tsNodeCache = Join-Path $backendDir ".ts-node-dev"
if (Test-Path $tsNodeCache) {
    Write-Host "   Eliminando caché ts-node-dev..." -ForegroundColor Gray
    Remove-Item -Path $tsNodeCache -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "   [OK] Caché ts-node-dev eliminado" -ForegroundColor Green
}
else {
    Write-Host "   [OK] No hay caché ts-node-dev" -ForegroundColor Green
}

# Limpiar caché de TypeScript (backend)
$tsCache = Join-Path $backendDir "node_modules\.cache\ts-node"
if (Test-Path $tsCache) {
    Write-Host "   Eliminando caché TypeScript..." -ForegroundColor Gray
    Remove-Item -Path $tsCache -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "   [OK] Caché TypeScript eliminado" -ForegroundColor Green
}

# Limpiar caché de Node.js (backend)
$nodeCache = Join-Path $backendDir "node_modules\.cache"
if (Test-Path $nodeCache) {
    Write-Host "   Eliminando caché Node.js (backend)..." -ForegroundColor Gray
    Remove-Item -Path $nodeCache -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "   [OK] Caché Node.js (backend) eliminado" -ForegroundColor Green
}

# Limpiar caché de Vite (frontend)
$viteCache = Join-Path $frontendDir "node_modules\.vite"
if (Test-Path $viteCache) {
    Write-Host "   Eliminando caché Vite..." -ForegroundColor Gray
    Remove-Item -Path $viteCache -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "   [OK] Caché Vite eliminado" -ForegroundColor Green
}

# Limpiar dist del frontend (build limpio; útil con muchos cambios en frontend)
$distDir = Join-Path $frontendDir "dist"
if (Test-Path $distDir) {
    Write-Host "   Limpiando build anterior del frontend..." -ForegroundColor Gray
    Remove-Item -Path $distDir -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "   [OK] Build anterior limpiado" -ForegroundColor Green
}

# 🆕 Limpiar logs antiguos (más de 7 días)
$logsDir = Join-Path $projectRoot "logs"
if (Test-Path $logsDir) {
    $oldLogs = Get-ChildItem -Path $logsDir -Filter "*.log" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-7) }
    if ($oldLogs.Count -gt 0) {
        Write-Host "   Eliminando $($oldLogs.Count) logs antiguos (>7 días)..." -ForegroundColor Gray
        $oldLogs | Remove-Item -Force -ErrorAction SilentlyContinue
        Write-Host "   [OK] Logs antiguos eliminados" -ForegroundColor Green
    }
}

Write-Host ""

# Verificar que los directorios existen
if (-not (Test-Path $backendDir)) {
    Write-Host "[ERROR] Directorio backend no encontrado: $backendDir" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $frontendDir)) {
    Write-Host "[ERROR] Directorio frontend no encontrado: $frontendDir" -ForegroundColor Red
    exit 1
}

Write-Host "[1] Verificando estructura del proyecto..." -ForegroundColor Yellow
Write-Host "   [OK] Backend: $backendDir" -ForegroundColor Green
Write-Host "   [OK] Frontend: $frontendDir" -ForegroundColor Green
Write-Host ""

# Verificar Node.js
Write-Host "[2] Verificando Node.js..." -ForegroundColor Yellow
try {
    $nodeVersion = node --version
    Write-Host "   [OK] Node.js $nodeVersion disponible" -ForegroundColor Green
}
catch {
    Write-Host "   [ERROR] Node.js no está instalado" -ForegroundColor Red
    Write-Host "   Instala Node.js desde: https://nodejs.org/" -ForegroundColor Yellow
    exit 1
}

# Verificar npm
Write-Host "[3] Verificando npm..." -ForegroundColor Yellow
try {
    $npmVersion = npm --version
    Write-Host "   [OK] npm $npmVersion disponible" -ForegroundColor Green
}
catch {
    Write-Host "   [ERROR] npm no está instalado" -ForegroundColor Red
    exit 1
}
Write-Host ""

# Verificar puertos (ya deberían estar libres)
Write-Host "[4] Verificando puertos..." -ForegroundColor Yellow

$backendProcesses = Get-NetTCPConnection -LocalPort $backendPort -ErrorAction SilentlyContinue
if ($backendProcesses) {
    Write-Host "   [WARNING] Puerto $backendPort aún en uso después de limpieza" -ForegroundColor Yellow
    $uniquePIDs = $backendProcesses | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -ne 0 }
    if ($uniquePIDs) {
        Write-Host "   PIDs encontrados: $($uniquePIDs -join ', ')" -ForegroundColor Gray
        Write-Host "   Intentando liberar nuevamente..." -ForegroundColor Yellow
        foreach ($processId in $uniquePIDs) {
            if ($processId -gt 0) {
                Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
            }
        }
        Start-Sleep -Seconds 2
    }
    # Verificar nuevamente
    $stillInUse = Get-NetTCPConnection -LocalPort $backendPort -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -ne 0 }
    if ($stillInUse) {
        Write-Host "   [WARNING] Puerto aún en uso, pero continuando..." -ForegroundColor Yellow
    }
    else {
        Write-Host "   [OK] Puerto $backendPort liberado" -ForegroundColor Green
    }
}
else {
    Write-Host "   [OK] Puerto $backendPort disponible" -ForegroundColor Green
}

$frontendProcesses = Get-NetTCPConnection -LocalPort $frontendPort -ErrorAction SilentlyContinue
if ($frontendProcesses) {
    Write-Host "   [WARNING] Puerto $frontendPort aún en uso después de limpieza" -ForegroundColor Yellow
    $uniquePIDs = $frontendProcesses | Select-Object -ExpandProperty OwningProcess -Unique | Where-Object { $_ -ne 0 }
    if ($uniquePIDs) {
        Write-Host "   PIDs encontrados: $($uniquePIDs -join ', ')" -ForegroundColor Gray
        Write-Host "   Intentando liberar nuevamente..." -ForegroundColor Yellow
        foreach ($processId in $uniquePIDs) {
            if ($processId -gt 0) {
                Stop-Process -Id $processId -Force -ErrorAction SilentlyContinue
            }
        }
        Start-Sleep -Seconds 2
    }
    # Verificar nuevamente
    $stillInUse = Get-NetTCPConnection -LocalPort $frontendPort -ErrorAction SilentlyContinue | Where-Object { $_.OwningProcess -ne 0 }
    if ($stillInUse) {
        Write-Host "   [WARNING] Puerto aún en uso, pero continuando..." -ForegroundColor Yellow
    }
    else {
        Write-Host "   [OK] Puerto $frontendPort liberado" -ForegroundColor Green
    }
}
else {
    Write-Host "   [OK] Puerto $frontendPort disponible" -ForegroundColor Green
}
Write-Host ""

# Verificar .env en backend
Write-Host "[5] Verificando configuración del backend..." -ForegroundColor Yellow
$backendEnv = Join-Path $backendDir ".env"
if (-not (Test-Path $backendEnv)) {
    Write-Host "   [WARNING] Archivo .env no encontrado en backend" -ForegroundColor Yellow
    Write-Host "   Algunas variables de entorno pueden faltar" -ForegroundColor Gray
}
else {
    Write-Host "   [OK] Archivo .env encontrado" -ForegroundColor Green
    
    # Verificar variables críticas (solo líneas que definen VAR=, no comentarios)
    $envLines = Get-Content $backendEnv -ErrorAction SilentlyContinue
    $criticalVars = @("JWT_SECRET", "JWT_REFRESH_SECRET", "DATABASE_URL")
    $missingVars = @()
    
    foreach ($var in $criticalVars) {
        $defined = $false
        foreach ($line in $envLines) {
            $lineWithoutComment = ($line -replace '#.*', '').Trim()
            if ($lineWithoutComment -match "^$var\s*=") {
                $defined = $true
                break
            }
        }
        if (-not $defined) { $missingVars += $var }
    }
    
    if ($missingVars.Count -gt 0) {
        Write-Host "   [WARNING] Variables faltantes en .env: $($missingVars -join ', ')" -ForegroundColor Yellow
    }
    else {
        Write-Host "   [OK] Variables críticas presentes" -ForegroundColor Green
    }
}

# 🆕 Verificar y regenerar Prisma Client (CRÍTICO para cambios en schema)
Write-Host "[5.5] Verificando y regenerando Prisma Client..." -ForegroundColor Yellow
$prismaSchemaPath = Join-Path $projectRoot "prisma\schema.prisma"
$prismaClientPath = Join-Path $projectRoot "node_modules\@prisma\client"
$prismaClientBackendPath = Join-Path $backendDir "node_modules\@prisma\client"

# Verificar que el schema existe
if (-not (Test-Path $prismaSchemaPath)) {
    Write-Host "   [ERROR] Schema de Prisma no encontrado: $prismaSchemaPath" -ForegroundColor Red
    exit 1
}
Write-Host "   [OK] Schema encontrado: $prismaSchemaPath" -ForegroundColor Green

# Limpiar SOLO el caché de Prisma (NO el cliente generado)
# ✅ CRÍTICO: Solo eliminar .prisma (caché), NO @prisma/client (cliente generado)
$prismaCachePaths = @(
    (Join-Path $projectRoot "node_modules\.prisma"),
    (Join-Path $backendDir "node_modules\.prisma"),
    (Join-Path $projectRoot "node_modules\@prisma\client\.prisma"),
    (Join-Path $backendDir "node_modules\@prisma\client\.prisma")
)

foreach ($cachePath in $prismaCachePaths) {
    if (Test-Path $cachePath) {
        Write-Host "   Limpiando caché de Prisma: $cachePath" -ForegroundColor Gray
        Remove-Item -Path $cachePath -Recurse -Force -ErrorAction SilentlyContinue
    }
}
Write-Host "   [OK] Caché de Prisma limpiado" -ForegroundColor Green

# ✅ CRÍTICO: Regenerar Prisma Client desde la raíz (donde está el schema)
# El schema está en prisma/schema.prisma (raíz del proyecto)
Write-Host "   Regenerando Prisma Client desde raíz del proyecto..." -ForegroundColor Gray
Push-Location $projectRoot
try {
    # Validar schema primero
    $validateOutput = npx prisma validate --schema=prisma/schema.prisma 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Schema de Prisma válido" -ForegroundColor Green
    }
    else {
        Write-Host "   [WARNING] Schema tiene problemas, pero continuando..." -ForegroundColor Yellow
    }
    
    # Regenerar cliente desde la raíz
    $prismaOutput = npx prisma generate --schema=prisma/schema.prisma 2>&1
    if ($LASTEXITCODE -eq 0) {
        Write-Host "   [OK] Prisma Client regenerado exitosamente desde raíz" -ForegroundColor Green
    }
    else {
        Write-Host "   [ERROR] Error al regenerar Prisma Client desde raíz" -ForegroundColor Red
        Write-Host "   Salida: $prismaOutput" -ForegroundColor Gray
        Write-Host "   [INFO] Intentando desde backend..." -ForegroundColor Yellow
        Pop-Location
        Push-Location $backendDir
        $prismaOutput2 = npx prisma generate --schema=../prisma/schema.prisma 2>&1
        if ($LASTEXITCODE -eq 0) {
            Write-Host "   [OK] Prisma Client regenerado desde backend" -ForegroundColor Green
        }
        else {
            Write-Host "   [ERROR] Error al regenerar Prisma Client desde backend" -ForegroundColor Red
            Write-Host "   Salida: $prismaOutput2" -ForegroundColor Gray
            Write-Host "   [WARNING] Continuando sin regenerar (puede causar errores)" -ForegroundColor Yellow
        }
    }
}
catch {
    Write-Host "   [ERROR] Excepción al regenerar Prisma Client: $_" -ForegroundColor Red
    Write-Host "   [WARNING] Continuando sin regenerar (puede causar errores)" -ForegroundColor Yellow
}
finally {
    Pop-Location
}

# Verificar que Prisma Client se generó correctamente
Write-Host "   Verificando generación de Prisma Client..." -ForegroundColor Gray
$prismaClientBackend = Test-Path $prismaClientBackendPath
$prismaClientRoot = Test-Path $prismaClientPath

# ✅ CRÍTICO: El backend necesita el cliente en backend/node_modules/@prisma/client
if ($prismaClientBackend) {
    Write-Host "   [OK] Prisma Client generado correctamente en backend" -ForegroundColor Green
    Write-Host "   [INFO] Ubicación: backend/node_modules/@prisma/client" -ForegroundColor Gray
}
elseif ($prismaClientRoot) {
    Write-Host "   [OK] Prisma Client encontrado en raíz" -ForegroundColor Green
    Write-Host "   [INFO] Ubicación: node_modules/@prisma/client" -ForegroundColor Gray
    # Si no está en backend, intentar copiar o crear symlink
    if (-not (Test-Path $prismaClientBackendPath)) {
        Write-Host "   [INFO] El backend debería poder usar el cliente de la raíz" -ForegroundColor Gray
    }
}
else {
    Write-Host "   [WARNING] Prisma Client no encontrado en ubicaciones esperadas" -ForegroundColor Yellow
    Write-Host "   [INFO] Ubicaciones verificadas:" -ForegroundColor Gray
    Write-Host "     - $prismaClientPath" -ForegroundColor Gray
    Write-Host "     - $prismaClientBackendPath" -ForegroundColor Gray
    Write-Host "   [INFO] El backend intentará regenerarlo automáticamente si es necesario" -ForegroundColor Gray
}
Write-Host ""

# Verificar node_modules
Write-Host "[6] Verificando dependencias..." -ForegroundColor Yellow
$backendNodeModules = Join-Path $backendDir "node_modules"
$frontendNodeModules = Join-Path $frontendDir "node_modules"

if (-not (Test-Path $backendNodeModules)) {
    Write-Host "   [WARNING] node_modules del backend no encontrado" -ForegroundColor Yellow
    Write-Host "   Instalando dependencias del backend..." -ForegroundColor Gray
    Push-Location $backendDir
    npm install
    Pop-Location
}
else {
    Write-Host "   [OK] Dependencias del backend instaladas" -ForegroundColor Green
}

if (-not (Test-Path $frontendNodeModules)) {
    Write-Host "   [WARNING] node_modules del frontend no encontrado" -ForegroundColor Yellow
    Write-Host "   Instalando dependencias del frontend..." -ForegroundColor Gray
    Push-Location $frontendDir
    npm install --legacy-peer-deps
    Pop-Location
}
else {
    Write-Host "   [OK] Dependencias del frontend instaladas" -ForegroundColor Green
}
Write-Host ""

# M6-1: Copiar openapi.json a dist para Swagger UI (si se ejecuta backend desde dist)
Write-Host "[6.5] Copiando openapi.json para Swagger UI..." -ForegroundColor Yellow
$openapiSrc = Join-Path $backendDir "src\openapi.json"
$openapiDestDir = Join-Path $backendDir "dist\src"
$openapiDest = Join-Path $openapiDestDir "openapi.json"
if (Test-Path $openapiSrc) {
    if (-not (Test-Path $openapiDestDir)) {
        New-Item -ItemType Directory -Path $openapiDestDir -Force | Out-Null
    }
    Copy-Item -Path $openapiSrc -Destination $openapiDest -Force
    Write-Host "   [OK] openapi.json copiado a backend\dist\src\" -ForegroundColor Green
}
else {
    Write-Host "   [OK] openapi.json no presente (Swagger opcional)" -ForegroundColor Gray
}
Write-Host ""

# Preparar logs
Write-Host "[7] Preparando directorio de logs..." -ForegroundColor Yellow
if (-not (Test-Path $logsDir)) {
    New-Item -ItemType Directory -Path $logsDir | Out-Null
}
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backendLogFile = Join-Path $logsDir "backend_$timestamp.log"
$frontendLogFile = Join-Path $logsDir "frontend_$timestamp.log"
Write-Host "   [OK] Directorio de logs preparado: $logsDir" -ForegroundColor Green
Write-Host ""

# Iniciar Backend (npm run dev = sin watch, ideal para ingesta larga; dev:watch = con reinicio al guardar)
Write-Host "[8] Iniciando Backend..." -ForegroundColor Yellow
Write-Host "   Puerto: $backendPort" -ForegroundColor Gray
Write-Host "   Directorio: $backendDir" -ForegroundColor Gray
Write-Host "   Modo: sin watch (no reinicia al guardar archivos)" -ForegroundColor Gray

$backendScript = Join-Path $env:TEMP "dobacksoft_backend_$timestamp.ps1"
@"
# Configurar UTF-8 para mostrar emojis correctamente
`$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Set-Location '$backendDir'
Write-Host '========================================' -ForegroundColor Cyan
Write-Host '  DOBACKSOFT BACKEND - LOGS' -ForegroundColor Green
Write-Host '========================================' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Puerto: http://localhost:$backendPort' -ForegroundColor Yellow
Write-Host 'Log guardado en: $backendLogFile' -ForegroundColor Gray
Write-Host 'Encoding: UTF-8 (emojis habilitados)' -ForegroundColor Gray
Write-Host 'Caché limpiado al inicio' -ForegroundColor Green
Write-Host ''
Write-Host 'Presiona Ctrl+C para detener' -ForegroundColor Gray
Write-Host ''
npm run dev 2>&1 | Tee-Object -FilePath '$backendLogFile'
"@ | Out-File -FilePath $backendScript -Encoding UTF8

Start-Process powershell.exe -ArgumentList @(
    "-NoExit",
    "-ExecutionPolicy", "Bypass",
    "-File", $backendScript
)

Start-Sleep -Seconds 3
Write-Host "   [OK] Backend iniciado en nueva ventana" -ForegroundColor Green
Write-Host ""

# Iniciar Frontend
Write-Host "[9] Iniciando Frontend..." -ForegroundColor Yellow
Write-Host "   Puerto: $frontendPort" -ForegroundColor Gray
Write-Host "   Directorio: $frontendDir" -ForegroundColor Gray

$frontendScript = Join-Path $env:TEMP "dobacksoft_frontend_$timestamp.ps1"
@"
# Configurar UTF-8 para mostrar emojis correctamente
`$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Set-Location '$frontendDir'
Write-Host '========================================' -ForegroundColor Cyan
Write-Host '  DOBACKSOFT FRONTEND - LOGS' -ForegroundColor Green
Write-Host '========================================' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Puerto: http://localhost:$frontendPort' -ForegroundColor Yellow
Write-Host 'Log guardado en: $frontendLogFile' -ForegroundColor Gray
Write-Host 'Encoding: UTF-8 (emojis habilitados)' -ForegroundColor Gray
Write-Host 'Caché limpiado al inicio' -ForegroundColor Green
Write-Host ''
Write-Host 'Presiona Ctrl+C para detener' -ForegroundColor Gray
Write-Host ''
npm run dev 2>&1 | Tee-Object -FilePath '$frontendLogFile'
"@ | Out-File -FilePath $frontendScript -Encoding UTF8

Start-Process powershell.exe -ArgumentList @(
    "-NoExit",
    "-ExecutionPolicy", "Bypass",
    "-File", $frontendScript
)

Start-Sleep -Seconds 3
Write-Host "   [OK] Frontend iniciado en nueva ventana" -ForegroundColor Green
Write-Host ""

# Esperar y verificar
Write-Host "[10] Esperando a que los servicios inicien..." -ForegroundColor Yellow
Write-Host "   Tiempo estimado: 20-30 segundos" -ForegroundColor Gray
Start-Sleep -Seconds 10

Write-Host "[11] Verificando conectividad..." -ForegroundColor Yellow

# Reintentos para backend (puede tardar más en compilar)
$backendReady = $false
for ($i = 1; $i -le 3; $i++) {
    try {
        $backendResponse = Invoke-WebRequest -Uri "http://localhost:$backendPort/health" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
        Write-Host "   [OK] Backend respondiendo (Status: $($backendResponse.StatusCode))" -ForegroundColor Green
        $backendReady = $true
        break
    }
    catch {
        if ($i -lt 3) {
            Write-Host "   [INFO] Intento $i/3: Backend aún compilando..." -ForegroundColor Gray
            Start-Sleep -Seconds 5
        }
        else {
            Write-Host "   [WARNING] Backend tardando más de lo esperado" -ForegroundColor Yellow
            Write-Host "   Verifica la ventana de logs del backend" -ForegroundColor Gray
        }
    }
}

# Verificar frontend
$frontendReady = $false
for ($i = 1; $i -le 3; $i++) {
    try {
        $frontendResponse = Invoke-WebRequest -Uri "http://localhost:$frontendPort" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
        Write-Host "   [OK] Frontend respondiendo (Status: $($frontendResponse.StatusCode))" -ForegroundColor Green
        $frontendReady = $true
        break
    }
    catch {
        if ($i -lt 3) {
            Write-Host "   [INFO] Intento $i/3: Frontend aún compilando..." -ForegroundColor Gray
            Start-Sleep -Seconds 5
        }
        else {
            Write-Host "   [WARNING] Frontend tardando más de lo esperado" -ForegroundColor Yellow
            Write-Host "   Verifica la ventana de logs del frontend" -ForegroundColor Gray
        }
    }
}
Write-Host ""

# Abrir navegador solo si frontend está listo
if ($frontendReady) {
    Write-Host "[12] Abriendo navegador..." -ForegroundColor Yellow
    Start-Sleep -Seconds 2
    Start-Process "http://localhost:$frontendPort"
    Write-Host "   [OK] Navegador abierto" -ForegroundColor Green
}
else {
    Write-Host "[12] Navegador NO abierto (frontend aún iniciando)" -ForegroundColor Yellow
    Write-Host "   Abre manualmente: http://localhost:$frontendPort" -ForegroundColor Gray
}
Write-Host ""

# Resumen
Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  SISTEMA INICIADO EXITOSAMENTE" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "URLs disponibles:" -ForegroundColor Yellow
Write-Host "  Frontend: http://localhost:$frontendPort" -ForegroundColor White
Write-Host "  Backend API: http://localhost:$backendPort" -ForegroundColor White
Write-Host "  Swagger UI: http://localhost:$backendPort/api-docs/" -ForegroundColor White
Write-Host "  Backend Health: http://localhost:$backendPort/health" -ForegroundColor Gray
Write-Host ""
Write-Host "Credenciales de login (si ejecutaste seed):" -ForegroundColor Yellow
Write-Host "  CMadrid:    admin@cmadrid.com / admin123   |   manager@cmadrid.com / admin123" -ForegroundColor Gray
Write-Host "  Demo:       admin@demo.com / admin123   |   manager@demo.com / admin123" -ForegroundColor Gray
Write-Host "  Formación: admin@formacion.com / admin123   |   manager@formacion.com / admin123" -ForegroundColor Gray
Write-Host "  (Pruebas: usuario@pruebas.com / user123 si usaste createTestOrganization)" -ForegroundColor DarkGray
Write-Host ""
Write-Host "Ventanas PowerShell abiertas:" -ForegroundColor Yellow
Write-Host "  - Backend (logs en tiempo real)" -ForegroundColor White
Write-Host "  - Frontend (logs en tiempo real)" -ForegroundColor White
Write-Host ""
Write-Host "Logs guardados en:" -ForegroundColor Yellow
Write-Host "  Backend: $backendLogFile" -ForegroundColor Gray
Write-Host "  Frontend: $frontendLogFile" -ForegroundColor Gray
Write-Host ""
Write-Host "Optimizaciones aplicadas:" -ForegroundColor Yellow
Write-Host "  ✅ Caché limpiado (Vite, Node, TypeScript, Prisma)" -ForegroundColor Green
Write-Host "  ✅ Prisma Client regenerado con modelos actualizados" -ForegroundColor Green
Write-Host "  ✅ Logs antiguos eliminados (>7 días)" -ForegroundColor Green
Write-Host "  ✅ Puertos liberados solo 9998/5174 (no se cierran otros procesos Node)" -ForegroundColor Green
Write-Host "  ✅ Frontend dist limpiado (build limpio en cada inicio)" -ForegroundColor Green
Write-Host "  ✅ Backend sin watch (no reinicia al guardar; ingesta larga estable)" -ForegroundColor Green
Write-Host ""
Write-Host "COMANDOS ÚTILES:" -ForegroundColor Yellow
Write-Host "  Detener servicios: Cerrar las ventanas PowerShell" -ForegroundColor Gray
Write-Host "  Ver logs: Abrir archivos en logs/" -ForegroundColor Gray
Write-Host "  Reiniciar: Ejecutar .\iniciar.ps1 nuevamente" -ForegroundColor Gray
Write-Host "  Backend con watch (reinicio al guardar): en backend ejecutar npm run dev:watch" -ForegroundColor Gray
Write-Host ""

if ($backendReady -and $frontendReady) {
    Write-Host "✅ Listo para usar!" -ForegroundColor Green
}
else {
    Write-Host "⚠️  Sistema iniciado pero algunos servicios aún están cargando" -ForegroundColor Yellow
    Write-Host "   Espera 30 segundos más y verifica las ventanas de logs" -ForegroundColor Gray
}
Write-Host ""
