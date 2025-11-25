@echo off
chcp 65001 >nul
echo ========================================
echo   LOGS BACKEND - TIEMPO REAL
echo ========================================
echo.
echo Conectando al servidor...
echo Presiona Ctrl+C para detener
echo.

REM Cambiar al directorio del proyecto
cd /d "%~dp0\..\.."

REM Ejecutar PowerShell
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "& { $SSH_USER = 'root'; $SSH_HOST = '31.97.54.148'; $SSH_PORT = 22; $SSH_KEY_PATH = Join-Path $env:USERPROFILE '.ssh\id_ed25519'; Write-Host 'Mostrando logs en tiempo real...' -ForegroundColor Yellow; Write-Host 'Presiona Ctrl+C para detener' -ForegroundColor Red; Write-Host ''; try { if (Test-Path $SSH_KEY_PATH) { ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no ${SSH_USER}@${SSH_HOST} 'pm2 logs dobacksoft-backend --lines 50' } else { ssh -p $SSH_PORT -o StrictHostKeyChecking=no ${SSH_USER}@${SSH_HOST} 'pm2 logs dobacksoft-backend --lines 50' } } catch { Write-Host ''; Write-Host 'Error al conectar o mostrar logs' -ForegroundColor Red; Write-Host 'Presiona Enter para salir...' -ForegroundColor Gray; Read-Host } }"

pause
