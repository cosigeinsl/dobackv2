# Script PowerShell para ver logs del backend y frontend
# Ejecutar desde la raíz del proyecto: powershell -ExecutionPolicy Bypass -File scripts/utils/ver-logs.ps1

$SERVER_IP = "31.97.54.148"
$SSH_USER = "root"
# Obtener el path de la clave SSH usando Join-Path para manejar espacios correctamente
$SSH_KEY_PATH = Join-Path $env:USERPROFILE ".ssh\id_ed25519"

# Cambiar al directorio del script si es necesario
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$ProjectRoot = Split-Path -Parent (Split-Path -Parent $ScriptDir)
Set-Location $ProjectRoot

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  VER LOGS DOBACKSOFT" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Opciones:" -ForegroundColor Yellow
Write-Host "  1. Logs del Backend (PM2)" -ForegroundColor White
Write-Host "  2. Logs del Frontend/Apache2" -ForegroundColor White
Write-Host "  3. Ambos (en ventanas separadas)" -ForegroundColor White
Write-Host "  4. Salir" -ForegroundColor White
Write-Host ""

$opcion = Read-Host "Selecciona una opción (1-4)"

switch ($opcion) {
    "1" {
        Write-Host ""
        Write-Host "Mostrando logs del Backend (PM2)..." -ForegroundColor Yellow
        Write-Host "Presiona Ctrl+C para salir" -ForegroundColor Gray
        Write-Host ""
        # Usar argumentos separados para evitar problemas con espacios en el path
        & ssh -i $SSH_KEY_PATH "${SSH_USER}@${SERVER_IP}" "pm2 logs dobacksoft-backend --lines 50 --raw"
    }
    "2" {
        Write-Host ""
        Write-Host "Mostrando logs del Frontend/Apache2..." -ForegroundColor Yellow
        Write-Host "Presiona Ctrl+C para salir" -ForegroundColor Gray
        Write-Host ""
        # Usar comillas simples para el comando bash completo para evitar que PowerShell lo interprete
        $apacheLogCmd = 'if [ -f /var/log/apache2/access.log ] && [ -f /var/log/apache2/error.log ]; then tail -f /var/log/apache2/access.log /var/log/apache2/error.log; else tail -f /var/log/apache2/*.log; fi'
        # Usar argumentos separados para evitar problemas con espacios en el path
        & ssh -i $SSH_KEY_PATH "${SSH_USER}@${SERVER_IP}" $apacheLogCmd
    }
    "3" {
        Write-Host ""
        Write-Host "Abriendo logs en ventanas separadas..." -ForegroundColor Yellow
        Write-Host ""
        
        # Backend logs
        # Usar comillas simples para el comando remoto y escapar correctamente el path
        $backendRemoteCmd = 'pm2 logs dobacksoft-backend --lines 50 --raw'
        # Construir el comando completo escapando correctamente el path
        $backendCmd = "ssh -i '$SSH_KEY_PATH' ${SSH_USER}@${SERVER_IP} '$backendRemoteCmd'"
        Start-Process powershell -ArgumentList "-NoExit", "-Command", $backendCmd -WindowStyle Normal
        
        Start-Sleep -Seconds 2
        
        # Frontend logs - usar comillas simples para el comando bash completo
        $apacheLogCmd = 'if [ -f /var/log/apache2/access.log ] && [ -f /var/log/apache2/error.log ]; then tail -f /var/log/apache2/access.log /var/log/apache2/error.log; else tail -f /var/log/apache2/*.log; fi'
        # Construir el comando completo escapando correctamente el path
        $frontendCmd = "ssh -i '$SSH_KEY_PATH' ${SSH_USER}@${SERVER_IP} '$apacheLogCmd'"
        Start-Process powershell -ArgumentList "-NoExit", "-Command", $frontendCmd -WindowStyle Normal
        
        Write-Host "   Ventanas abiertas" -ForegroundColor Green
    }
    "4" {
        Write-Host "Saliendo..." -ForegroundColor Yellow
        exit 0
    }
    default {
        Write-Host "Opción inválida" -ForegroundColor Red
        exit 1
    }
}
