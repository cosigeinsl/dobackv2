@echo off
chcp 65001 >nul
title Logs Backend - DobackSoft VPS
color 0A

echo.
echo ========================================
echo   LOGS BACKEND - DOBACKSOFT VPS
echo ========================================
echo.
echo Conectando a: root@31.97.54.148
echo.

cd /d "%~dp0\..\.."

REM Verificar si existe la clave SSH
if exist "%USERPROFILE%\.ssh\id_ed25519" (
    echo Usando clave SSH: %USERPROFILE%\.ssh\id_ed25519
    echo.
    echo Estado de PM2:
    ssh -i "%USERPROFILE%\.ssh\id_ed25519" -p 22 -o StrictHostKeyChecking=no root@31.97.54.148 "pm2 list"
    echo.
    echo ========================================
    echo Ultimos 100 logs del Backend:
    echo ========================================
    ssh -i "%USERPROFILE%\.ssh\id_ed25519" -p 22 -o StrictHostKeyChecking=no root@31.97.54.148 "pm2 logs dobacksoft-backend --lines 100 --nostream"
) else (
    echo No se encontro clave SSH, usando autenticacion por password
    echo.
    echo Estado de PM2:
    ssh -p 22 -o StrictHostKeyChecking=no root@31.97.54.148 "pm2 list"
    echo.
    echo ========================================
    echo Ultimos 100 logs del Backend:
    echo ========================================
    ssh -p 22 -o StrictHostKeyChecking=no root@31.97.54.148 "pm2 logs dobacksoft-backend --lines 100 --nostream"
)

echo.
echo ========================================
echo Logs mostrados correctamente
echo ========================================
echo.
pause

