# Verificación Completa del Sistema DobackSoft
# Fecha: 16 de enero de 2026

Write-Host "`n🔍 VERIFICACIÓN COMPLETA DEL SISTEMA DOBACKSOFT`n" -ForegroundColor Cyan
Write-Host "=" * 60 -ForegroundColor Cyan

# 1. Verificar Prisma Client
Write-Host "`n1️⃣ VERIFICANDO PRISMA CLIENT..." -ForegroundColor Yellow
$prismaIndex = Test-Path "node_modules\.prisma\client\index.js"
$prismaEngine = Test-Path "node_modules\.prisma\client\query_engine-windows.dll.node"
$prismaSchema = Test-Path "prisma\schema.prisma"

if ($prismaIndex -and $prismaEngine -and $prismaSchema) {
    Write-Host "   ✅ Prisma Client generado correctamente" -ForegroundColor Green
    Write-Host "   ✅ Schema encontrado" -ForegroundColor Green
    Write-Host "   ✅ Query engine disponible" -ForegroundColor Green
} else {
    Write-Host "   ❌ Prisma Client incompleto" -ForegroundColor Red
    if (-not $prismaIndex) { Write-Host "      - Falta: index.js" -ForegroundColor Red }
    if (-not $prismaEngine) { Write-Host "      - Falta: query_engine-windows.dll.node" -ForegroundColor Red }
    if (-not $prismaSchema) { Write-Host "      - Falta: schema.prisma" -ForegroundColor Red }
}

# 2. Verificar Backend
Write-Host "`n2️⃣ VERIFICANDO BACKEND..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:9998/health" -Method GET -TimeoutSec 5 -UseBasicParsing -ErrorAction Stop
    if ($response.StatusCode -eq 200) {
        Write-Host "   ✅ Backend respondiendo correctamente (puerto 9998)" -ForegroundColor Green
        Write-Host "   ✅ Health check: OK" -ForegroundColor Green
    }
} catch {
    Write-Host "   ❌ Backend no responde en puerto 9998" -ForegroundColor Red
    Write-Host "      Error: $($_.Exception.Message)" -ForegroundColor Red
}

# 3. Verificar Frontend
Write-Host "`n3️⃣ VERIFICANDO FRONTEND..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "http://localhost:5174" -Method GET -TimeoutSec 5 -UseBasicParsing -ErrorAction Stop
    if ($response.StatusCode -eq 200) {
        Write-Host "   ✅ Frontend respondiendo correctamente (puerto 5174)" -ForegroundColor Green
    }
} catch {
    Write-Host "   ⚠️  Frontend no responde en puerto 5174 (puede estar iniciando)" -ForegroundColor Yellow
    Write-Host "      Error: $($_.Exception.Message)" -ForegroundColor Yellow
}

# 4. Verificar Endpoints de Ingesta
Write-Host "`n4️⃣ VERIFICANDO ENDPOINTS DE INGESTA..." -ForegroundColor Yellow
try {
    # Nota: Este endpoint requiere autenticación, solo verificamos que el servidor responde
    $response = Invoke-WebRequest -Uri "http://localhost:9998/api/ingestion/filewatcher/status" -Method GET -TimeoutSec 5 -UseBasicParsing -ErrorAction Stop
    Write-Host "   ✅ Endpoint /api/ingestion/filewatcher/status disponible" -ForegroundColor Green
} catch {
    if ($_.Exception.Response.StatusCode -eq 401) {
        Write-Host "   ✅ Endpoint disponible (requiere autenticación)" -ForegroundColor Green
    } else {
        Write-Host "   ⚠️  Endpoint puede no estar disponible" -ForegroundColor Yellow
    }
}

# 5. Verificar Archivos Clave
Write-Host "`n5️⃣ VERIFICANDO ARCHIVOS CLAVE..." -ForegroundColor Yellow
$archivos = @(
    "backend\src\services\IngestionService.ts",
    "backend\src\services\FileWatcherService.ts",
    "backend\src\routes\ingestion.ts",
    "frontend\src\pages\IngestionDashboard.tsx",
    "backend\src\index.ts",
    "backend\src\cron\index.ts"
)

$todosExisten = $true
foreach ($archivo in $archivos) {
    if (Test-Path $archivo) {
        Write-Host "   ✅ $archivo" -ForegroundColor Green
    } else {
        Write-Host "   ❌ $archivo (NO ENCONTRADO)" -ForegroundColor Red
        $todosExisten = $false
    }
}

# 6. Verificar Procesos Node
Write-Host "`n6️⃣ VERIFICANDO PROCESOS NODE..." -ForegroundColor Yellow
$procesos = Get-Process | Where-Object {$_.ProcessName -eq "node"} | Select-Object Id, StartTime
$count = $procesos.Count
if ($count -gt 0) {
    Write-Host "   ✅ $count proceso(s) Node.js corriendo" -ForegroundColor Green
    $procesos | ForEach-Object {
        Write-Host "      - PID: $($_.Id) | Iniciado: $($_.StartTime)" -ForegroundColor Gray
    }
} else {
    Write-Host "   ⚠️  No hay procesos Node.js corriendo" -ForegroundColor Yellow
}

# 7. Verificar Base de Datos
Write-Host "`n7️⃣ VERIFICANDO CONFIGURACIÓN DE BASE DE DATOS..." -ForegroundColor Yellow
if (Test-Path ".env") {
    $envContent = Get-Content ".env" -Raw
    if ($envContent -match 'DATABASE_URL="([^"]+)"') {
        $dbUrl = $matches[1]
        # Ocultar contraseña
        $dbUrlOculta = $dbUrl -replace ':[^:@]+@', ':****@'
        Write-Host "   ✅ DATABASE_URL configurado: $dbUrlOculta" -ForegroundColor Green
    } else {
        Write-Host "   ⚠️  DATABASE_URL no encontrado en .env" -ForegroundColor Yellow
    }
} else {
    Write-Host "   ⚠️  Archivo .env no encontrado" -ForegroundColor Yellow
}

# 8. Resumen
Write-Host "`n" + ("=" * 60) -ForegroundColor Cyan
Write-Host "`n📊 RESUMEN DE VERIFICACIÓN`n" -ForegroundColor Cyan

$resumen = @{
    "Prisma Client" = if ($prismaIndex -and $prismaEngine) { "✅ OK" } else { "❌ ERROR" }
    "Backend (9998)" = try { $null = Invoke-WebRequest -Uri "http://localhost:9998/health" -TimeoutSec 2 -ErrorAction Stop; "✅ OK" } catch { "❌ ERROR" }
    "Frontend (5174)" = try { $null = Invoke-WebRequest -Uri "http://localhost:5174" -TimeoutSec 2 -ErrorAction Stop; "✅ OK" } catch { "⚠️  NO RESPONDE" }
    "Archivos Clave" = if ($todosExisten) { "✅ OK" } else { "❌ FALTANTES" }
    "Procesos Node" = if ($count -gt 0) { "✅ $count proceso(s)" } else { "⚠️  NINGUNO" }
}

$resumen.GetEnumerator() | ForEach-Object {
    Write-Host "   $($_.Key): $($_.Value)" -ForegroundColor $(if ($_.Value -match "✅") { "Green" } elseif ($_.Value -match "⚠️") { "Yellow" } else { "Red" })
}

Write-Host "`n" -ForegroundColor Cyan
