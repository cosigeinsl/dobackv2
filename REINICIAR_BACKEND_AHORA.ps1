# Script para reiniciar SOLO el backend con caché limpio
# Ejecutar AHORA para aplicar los cambios de hotspots.ts

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  REINICIANDO BACKEND (CACHÉ LIMPIO)" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

$backendDir = Join-Path $PSScriptRoot "backend"

# 1. Detener procesos Node.js del backend (puerto 9998)
Write-Host "[1] Deteniendo backend anterior..." -ForegroundColor Yellow
$backendConn = Get-NetTCPConnection -LocalPort 9998 -ErrorAction SilentlyContinue
if ($backendConn) {
    $backendPID = $backendConn.OwningProcess
    Write-Host "   Deteniendo proceso en puerto 9998 (PID: $backendPID)..." -ForegroundColor Gray
    Stop-Process -Id $backendPID -Force -ErrorAction SilentlyContinue
    Start-Sleep -Seconds 2
    Write-Host "   [OK] Backend detenido" -ForegroundColor Green
} else {
    Write-Host "   [OK] No hay backend ejecutándose" -ForegroundColor Green
}

# 2. Limpiar caché completamente
Write-Host "[2] Limpiando cachés..." -ForegroundColor Yellow
$tsNodeCache = Join-Path $backendDir ".ts-node-dev"
$nodeCache = Join-Path $backendDir "node_modules\.cache"

if (Test-Path $tsNodeCache) {
    Remove-Item -Path $tsNodeCache -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "   [OK] Caché ts-node-dev eliminado" -ForegroundColor Green
}
if (Test-Path $nodeCache) {
    Remove-Item -Path $nodeCache -Recurse -Force -ErrorAction SilentlyContinue
    Write-Host "   [OK] Caché Node.js eliminado" -ForegroundColor Green
}

# 3. Verificar que hotspots.ts tiene los cambios
Write-Host "[3] Verificando cambios en hotspots.ts..." -ForegroundColor Yellow
$hotspotsPath = Join-Path $backendDir "src\routes\hotspots.ts"
$hotspotsContent = Get-Content $hotspotsPath -Raw
if ($hotspotsContent -match '"turnDirection"') {
    Write-Host "   [OK] Cambios aplicados correctamente" -ForegroundColor Green
} else {
    Write-Host "   [ERROR] Los cambios NO están en el archivo" -ForegroundColor Red
    exit 1
}

# 4. Iniciar backend en nueva ventana
Write-Host "[4] Iniciando backend..." -ForegroundColor Yellow
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backendScript = Join-Path $env:TEMP "dobacksoft_backend_reinicio_$timestamp.ps1"
$logsDir = Join-Path $PSScriptRoot "logs"
if (-not (Test-Path $logsDir)) {
    New-Item -ItemType Directory -Path $logsDir | Out-Null
}
$backendLogFile = Join-Path $logsDir "backend_reinicio_$timestamp.log"

@"
`$OutputEncoding = [System.Text.Encoding]::UTF8
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001 | Out-Null

Set-Location '$backendDir'
Write-Host '========================================' -ForegroundColor Cyan
Write-Host '  DOBACKSOFT BACKEND - REINICIADO' -ForegroundColor Green
Write-Host '========================================' -ForegroundColor Cyan
Write-Host ''
Write-Host 'Puerto: http://localhost:9998' -ForegroundColor Yellow
Write-Host 'Log: $backendLogFile' -ForegroundColor Gray
Write-Host 'Caché limpiado completamente' -ForegroundColor Green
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

Write-Host "   [OK] Backend iniciado en nueva ventana" -ForegroundColor Green
Write-Host ""

# 5. Esperar y verificar
Write-Host "[5] Esperando compilación..." -ForegroundColor Yellow
Write-Host "   Esperando 15 segundos para compilación inicial..." -ForegroundColor Gray
Start-Sleep -Seconds 15

# Verificar que el backend responde
Write-Host "[6] Verificando backend..." -ForegroundColor Yellow
$maxRetries = 5
$retryCount = 0
$backendReady = $false

while ($retryCount -lt $maxRetries -and -not $backendReady) {
    $retryCount++
    try {
        $response = Invoke-WebRequest -Uri "http://localhost:9998/health" -UseBasicParsing -TimeoutSec 5 -ErrorAction Stop
        Write-Host "   [OK] Backend respondiendo (Status: $($response.StatusCode))" -ForegroundColor Green
        $backendReady = $true
    }
    catch {
        if ($retryCount -lt $maxRetries) {
            Write-Host "   [INFO] Intento $retryCount de $maxRetries - Aun compilando..." -ForegroundColor Gray
            Start-Sleep -Seconds 5
        } else {
            Write-Host "   [WARNING] Backend tardando más de lo esperado" -ForegroundColor Yellow
            Write-Host "   Verifica la ventana de logs del backend" -ForegroundColor Gray
        }
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "  BACKEND REINICIADO" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
if ($backendReady) {
    Write-Host "✅ Backend funcionando correctamente" -ForegroundColor Green
} else {
    Write-Host "⚠️  Backend aún compilando, espera 30 segundos más" -ForegroundColor Yellow
}
Write-Host ""
Write-Host "SIGUIENTE PASO:" -ForegroundColor Yellow
Write-Host "  1. Recarga el frontend (Ctrl+Shift+R)" -ForegroundColor White
Write-Host "  2. Abre 'Puntos Negros'" -ForegroundColor White
Write-Host "  3. Selecciona fechas: 2025-12-01 a 2025-12-09" -ForegroundColor White
Write-Host "  4. Debería funcionar SIN errores" -ForegroundColor White
Write-Host ""
Write-Host "Log del backend: $backendLogFile" -ForegroundColor Gray
Write-Host ""
