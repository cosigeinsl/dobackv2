@echo off
chcp 65001 >nul
echo ========================================
echo   LOGS DOBACKSOFT - VPS (Menu Interactivo)
echo ========================================
echo.

REM Cambiar al directorio del proyecto
cd /d "%~dp0\..\.."

REM Ejecutar PowerShell con el script completo
if exist "%~dp0ver-logs-vps.ps1" (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0ver-logs-vps.ps1"
) else (
    echo Error: No se encuentra ver-logs-vps.ps1
    echo Ruta esperada: %~dp0ver-logs-vps.ps1
    pause
    exit /b 1
)

pause
