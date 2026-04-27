@echo off
chcp 65001 >nul
title Logs Backend (Tiempo Real) - DobackSoft VPS
color 0A

echo ========================================
echo   LOGS BACKEND - TIEMPO REAL
echo ========================================
echo.
echo Conectando a: root@31.97.54.148
echo Presiona Ctrl+C para detener
echo.

cd /d "%~dp0\..\.."

set "SSH_KEY=%USERPROFILE%\.ssh\id_ed25519"

if exist "%SSH_KEY%" (
    echo Usando clave SSH: %SSH_KEY%
    ssh -i "%SSH_KEY%" -p 22 -o StrictHostKeyChecking=no root@31.97.54.148 "pm2 logs dobacksoft-backend --lines 50"
) else (
    echo No se encontro clave SSH. Se solicitara la contrasena del servidor.
    ssh -p 22 -o StrictHostKeyChecking=no root@31.97.54.148 "pm2 logs dobacksoft-backend --lines 50"
)

echo.
echo ========================================
echo   Sesion terminada
echo ========================================
echo.
pause

