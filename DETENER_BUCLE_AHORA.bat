@echo off
echo ========================================
echo   DETENIENDO BUCLE INFINITO
echo ========================================
echo.
echo CERRANDO CHROME...
taskkill /F /IM chrome.exe /T 2>nul
timeout /t 2 >nul

echo.
echo LIMPIANDO CACHE DE VITE...
cd frontend
if exist node_modules\.vite (
    rmdir /S /Q node_modules\.vite
    echo Cache de Vite eliminada
)

echo.
echo ========================================
echo   BUCLE DETENIDO
echo ========================================
echo.
echo AHORA ejecuta:
echo   .\iniciar.ps1
echo.
pause
