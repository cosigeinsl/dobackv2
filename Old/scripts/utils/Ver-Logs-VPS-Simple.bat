@echo off
chcp 65001 >nul
echo ========================================
echo   LOGS BACKEND - DOBACKSOFT VPS
echo ========================================
echo.
echo Conectando al servidor...
echo.

REM Cambiar al directorio del proyecto
cd /d "%~dp0\..\.."

REM Ejecutar PowerShell
powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "& { $SSH_USER = 'root'; $SSH_HOST = '31.97.54.148'; $SSH_PORT = 22; $SSH_KEY_PATH = Join-Path $env:USERPROFILE '.ssh\id_ed25519'; Write-Host 'Estado de PM2:' -ForegroundColor Yellow; if (Test-Path $SSH_KEY_PATH) { ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no ${SSH_USER}@${SSH_HOST} 'pm2 list' } else { ssh -p $SSH_PORT -o StrictHostKeyChecking=no ${SSH_USER}@${SSH_HOST} 'pm2 list' }; Write-Host ''; Write-Host 'Ultimos 100 logs del Backend:' -ForegroundColor Yellow; Write-Host '========================================' -ForegroundColor Cyan; if (Test-Path $SSH_KEY_PATH) { ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no ${SSH_USER}@${SSH_HOST} 'pm2 logs dobacksoft-backend --lines 100 --nostream' } else { ssh -p $SSH_PORT -o StrictHostKeyChecking=no ${SSH_USER}@${SSH_HOST} 'pm2 logs dobacksoft-backend --lines 100 --nostream' }; Write-Host ''; Write-Host 'Logs mostrados' -ForegroundColor Green; Write-Host ''; Write-Host 'Presiona Enter para salir...' -ForegroundColor Gray; Read-Host }"

pause

