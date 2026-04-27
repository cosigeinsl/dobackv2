# Script para ver errores en todos los logs disponibles
# Uso: .\scripts\ver-errores.ps1

param(
    [int]$Ultimas = 50
)

Write-Host "=== BUSCANDO ERRORES EN TODOS LOS LOGS ===" -ForegroundColor Cyan
Write-Host ""

$encontrados = $false

# 1. Debug log
if (Test-Path ".cursor\debug.log") {
    Write-Host "📊 Debug Log (.cursor/debug.log):" -ForegroundColor Yellow
    $errores = Get-Content .cursor\debug.log | Select-String "Error|error|ERROR"
    if ($errores) {
        $encontrados = $true
        $errores | Select-Object -Last $Ultimas | ForEach-Object {
            Write-Host $_ -ForegroundColor Red
        }
        Write-Host "Total: $($errores.Count) errores" -ForegroundColor Yellow
    } else {
        Write-Host "  ✅ No hay errores" -ForegroundColor Green
    }
    Write-Host ""
} else {
    Write-Host "⚠️ Debug log no existe aún" -ForegroundColor Yellow
    Write-Host "  Reinicia el backend y ejecuta alguna operación" -ForegroundColor Gray
    Write-Host ""
}

# 2. Logs de aplicación
if (Test-Path "backend\logs\app.log") {
    Write-Host "📊 Application Log (backend/logs/app.log):" -ForegroundColor Yellow
    $errores = Get-Content backend\logs\app.log | Select-String "Error|error|ERROR|❌"
    if ($errores) {
        $encontrados = $true
        $errores | Select-Object -Last $Ultimas | ForEach-Object {
            Write-Host $_ -ForegroundColor Red
        }
        Write-Host "Total: $($errores.Count) errores" -ForegroundColor Yellow
    } else {
        Write-Host "  ✅ No hay errores" -ForegroundColor Green
    }
    Write-Host ""
}

# 3. Exception logs
if (Test-Path "backend\logs\exceptions.log") {
    Write-Host "📊 Exceptions Log (backend/logs/exceptions.log):" -ForegroundColor Yellow
    $errores = Get-Content backend\logs\exceptions.log | Select-Object -Last $Ultimas
    if ($errores) {
        $encontrados = $true
        $errores | ForEach-Object {
            Write-Host $_ -ForegroundColor Red
        }
    } else {
        Write-Host "  ✅ No hay excepciones" -ForegroundColor Green
    }
    Write-Host ""
}

# 4. Test log
if (Test-Path "backend\logs\test.log") {
    Write-Host "📊 Test Log (backend/logs/test.log):" -ForegroundColor Yellow
    $errores = Get-Content backend\logs\test.log | Select-String "Error|error|ERROR|FAIL"
    if ($errores) {
        $encontrados = $true
        $errores | Select-Object -Last $Ultimas | ForEach-Object {
            Write-Host $_ -ForegroundColor Red
        }
    } else {
        Write-Host "  ✅ No hay errores" -ForegroundColor Green
    }
    Write-Host ""
}

if (-not $encontrados) {
    Write-Host "✅ No se encontraron errores en ningún log" -ForegroundColor Green
    Write-Host ""
    Write-Host "💡 Tip: Si el debug.log no existe, reinicia el backend con DEBUG_MODE=true" -ForegroundColor Gray
}
