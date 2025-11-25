@echo off
chcp 65001 >nul
title Diagnostico Ingesta - DobackSoft VPS
color 0A

echo.
echo ========================================
echo   DIAGNOSTICO DE INGESTA - VPS
echo ========================================
echo.

cd /d "%~dp0\..\.."

if exist "%~dp0diagnosticar-ingesta-vps.ps1" (
    powershell.exe -NoProfile -ExecutionPolicy Bypass -File "%~dp0diagnosticar-ingesta-vps.ps1"
) else (
    echo Error: No se encuentra diagnosticar-ingesta-vps.ps1
    pause
    exit /b 1
)

pause

