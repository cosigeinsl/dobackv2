# ========================================
#   LIMPIEZA NUCLEAR DE CACHÉ
# ========================================
# Elimina TODO el código compilado viejo

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "   LIMPIEZA NUCLEAR DE CACHÉ" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Cerrar Chrome
Write-Host "1. Cerrando Chrome..." -ForegroundColor Yellow
Stop-Process -Name "chrome" -Force -ErrorAction SilentlyContinue
Start-Sleep -Seconds 2

# 2. Limpiar caché de Vite (frontend)
Write-Host "2. Limpiando caché de Vite..." -ForegroundColor Yellow
if (Test-Path "frontend\node_modules\.vite") {
    Remove-Item -Path "frontend\node_modules\.vite" -Recurse -Force
    Write-Host "   ✓ Caché de Vite eliminada" -ForegroundColor Green
}

# 3. Limpiar dist de frontend
Write-Host "3. Limpiando dist de frontend..." -ForegroundColor Yellow
if (Test-Path "frontend\dist") {
    Remove-Item -Path "frontend\dist" -Recurse -Force
    Write-Host "   ✓ Dist eliminado" -ForegroundColor Green
}

# 4. Limpiar build de backend
Write-Host "4. Limpiando build de backend..." -ForegroundColor Yellow
if (Test-Path "backend\dist") {
    Remove-Item -Path "backend\dist" -Recurse -Force
    Write-Host "   ✓ Build de backend eliminado" -ForegroundColor Green
}

# 5. Limpiar logs antiguos
Write-Host "5. Limpiando logs antiguos..." -ForegroundColor Yellow
Get-ChildItem -Path "logs" -Filter "*.log" | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-1) } | Remove-Item -Force
Write-Host "   ✓ Logs antiguos eliminados" -ForegroundColor Green

Write-Host ""
Write-Host "========================================" -ForegroundColor Green
Write-Host "   ✓ LIMPIEZA COMPLETADA" -ForegroundColor Green
Write-Host "========================================" -ForegroundColor Green
Write-Host ""
Write-Host "AHORA ejecuta:" -ForegroundColor Cyan
Write-Host "  .\iniciar.ps1" -ForegroundColor White
Write-Host ""
