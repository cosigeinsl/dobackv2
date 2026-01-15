# ========================================
#   DETENER TODO - OPCIÓN NUCLEAR
# ========================================
# Detiene backend, frontend y Chrome INMEDIATAMENTE

Write-Host "========================================" -ForegroundColor Red
Write-Host "   OPCIÓN NUCLEAR - DETENIENDO TODO" -ForegroundColor Red
Write-Host "========================================" -ForegroundColor Red
Write-Host ""

# 1. Matar todos los procesos Node
Write-Host "1. Deteniendo procesos Node.js..." -ForegroundColor Yellow
Get-Process -Name "node" -ErrorAction SilentlyContinue | Stop-Process -Force
Write-Host "   ✓ Node.js detenido" -ForegroundColor Green

# 2. Cerrar Chrome
Write-Host "2. Cerrando Chrome..." -ForegroundColor Yellow
Get-Process -Name "chrome" -ErrorAction SilentlyContinue | Stop-Process -Force
Write-Host "   ✓ Chrome cerrado" -ForegroundColor Green

Start-Sleep -Seconds 2

# 3. Limpiar caché de Vite
Write-Host "3. Limpiando caché de Vite..." -ForegroundColor Yellow
if (Test-Path "frontend\node_modules\.vite") {
    Remove-Item -Path "frontend\node_modules\.vite" -Recurse -Force
    Write-Host "   ✓ Caché de Vite eliminada" -ForegroundColor Green
} else {
    Write-Host "   - No hay caché de Vite" -ForegroundColor Gray
}

# 4. Limpiar dist de frontend
Write-Host "4. Limpiando dist de frontend..." -ForegroundColor Yellow
if (Test-Path "frontend\dist") {
    Remove-Item -Path "frontend\dist" -Recurse -Force
    Write-Host "   ✓ Dist eliminado" -ForegroundColor Green
} else {
    Write-Host "   - No hay dist" -ForegroundColor Gray
}

# 5. Limpiar build de backend
Write-Host "5. Limpiando build de backend..." -ForegroundColor Yellow
if (Test-Path "backend\dist") {
    Remove-Item -Path "backend\dist" -Recurse -Force
    Write-Host "   ✓ Build de backend eliminado" -ForegroundColor Green
} else {
    Write-Host "   - No hay build" -ForegroundColor Gray
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "   ✓ TODO DETENIDO Y LIMPIO" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "AHORA ejecuta:" -ForegroundColor Cyan
Write-Host "  .\iniciar.ps1" -ForegroundColor White
Write-Host ""
Write-Host "Luego abre Chrome en modo INCÓGNITO:" -ForegroundColor Cyan
Write-Host "  Ctrl + Shift + N" -ForegroundColor White
Write-Host ""
