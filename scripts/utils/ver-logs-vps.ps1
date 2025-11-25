# Script para ver logs del Backend y Frontend en el VPS
# Uso: Doble click en este archivo o ejecutar: .\scripts\utils\ver-logs-vps.ps1

param(
    [ValidateSet("1","2","3","4","5","6","7","8","0")]
    [string]$AutoOption
)

# Configuración SSH
$SSH_USER = "root"
$SSH_HOST = "31.97.54.148"
$SSH_PORT = 22
$APP_DIR = "/root/dobacksoft"
$BACKEND_DIR = "$APP_DIR/backend"

# Obtener el path de la clave SSH
$SSH_KEY_PATH = Join-Path $env:USERPROFILE ".ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  LOGS DOBACKSOFT - VPS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "📡 Conectando a: $SSH_USER@$SSH_HOST" -ForegroundColor Yellow
Write-Host ""

# Función helper para ejecutar comandos SSH
function Invoke-SSHCommand {
    param(
        [string]$Command
    )
    
    if (Test-Path $SSH_KEY_PATH) {
        ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" $Command
    }
    else {
        ssh -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" $Command
    }
}

# Función para mostrar menú
function Show-Menu {
    Write-Host ""
    Write-Host "Selecciona qué logs quieres ver:" -ForegroundColor White
    Write-Host ""
    Write-Host "  1. Backend (PM2) - Logs completos" -ForegroundColor Green
    Write-Host "  2. Backend (PM2) - Solo errores" -ForegroundColor Red
    Write-Host "  3. Backend (PM2) - Solo salida" -ForegroundColor Blue
    Write-Host "  4. Backend (PM2) - Últimas 100 líneas" -ForegroundColor Yellow
    Write-Host "  5. Frontend (Nginx/Apache) - Logs de acceso" -ForegroundColor Magenta
    Write-Host "  6. Frontend (Nginx/Apache) - Logs de error" -ForegroundColor Red
    Write-Host "  7. Ver estado de PM2" -ForegroundColor Cyan
    Write-Host "  8. Ver todos los logs (Backend + Frontend)" -ForegroundColor White
    Write-Host "  0. Salir" -ForegroundColor Gray
    Write-Host ""
}

# Función para ver logs del backend
function Show-BackendLogs {
    param(
        [string]$LogType = "all"
    )
    
    Write-Host ""
    Write-Host "🔍 Obteniendo logs del Backend..." -ForegroundColor Yellow
    Write-Host ""
    
    $command = switch ($LogType) {
        "all" { "pm2 logs dobacksoft-backend --lines 200 --nostream" }
        "error" { "pm2 logs dobacksoft-backend --err --lines 200 --nostream" }
        "out" { "pm2 logs dobacksoft-backend --out --lines 200 --nostream" }
        "last100" { "pm2 logs dobacksoft-backend --lines 100 --nostream" }
    }
    
    Invoke-SSHCommand -Command $command
    
    Write-Host ""
    Write-Host "Presiona Enter para continuar..." -ForegroundColor Gray
    Read-Host
}

# Función para ver logs del frontend
function Show-FrontendLogs {
    param(
        [string]$LogType = "access"
    )
    
    Write-Host ""
    Write-Host "🔍 Obteniendo logs del Frontend..." -ForegroundColor Yellow
    Write-Host ""
    
    $command = switch ($LogType) {
        "access" { 
            "if [ -f /var/log/nginx/access.log ]; then tail -100 /var/log/nginx/access.log; 
             elif [ -f /var/log/apache2/access.log ]; then tail -100 /var/log/apache2/access.log; 
             else echo '⚠️ No se encontraron logs de acceso'; fi" 
        }
        "error" { 
            "if [ -f /var/log/nginx/error.log ]; then tail -100 /var/log/nginx/error.log; 
             elif [ -f /var/log/apache2/error.log ]; then tail -100 /var/log/apache2/error.log; 
             else echo '⚠️ No se encontraron logs de error'; fi" 
        }
    }
    
    Invoke-SSHCommand -Command $command
    
    Write-Host ""
    Write-Host "Presiona Enter para continuar..." -ForegroundColor Gray
    Read-Host
}

# Función para ver estado de PM2
function Show-PM2Status {
    Write-Host ""
    Write-Host "📊 Estado de PM2..." -ForegroundColor Yellow
    Write-Host ""
    
    Invoke-SSHCommand -Command "pm2 list"
    
    Write-Host ""
    Write-Host "Presiona Enter para continuar..." -ForegroundColor Gray
    Read-Host
}

# Función para ver todos los logs
function Show-AllLogs {
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  ESTADO PM2" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Invoke-SSHCommand -Command "pm2 list"
    
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  BACKEND - ÚLTIMAS 50 LÍNEAS" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Invoke-SSHCommand -Command "pm2 logs dobacksoft-backend --lines 50 --nostream"
    
    Write-Host ""
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  FRONTEND - LOGS DE ACCESO" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    $frontendLogCmd = "if [ -f /var/log/nginx/access.log ]; then tail -30 /var/log/nginx/access.log; elif [ -f /var/log/apache2/access.log ]; then tail -30 /var/log/apache2/access.log; else echo '⚠️ No se encontraron logs de acceso'; fi"
    Invoke-SSHCommand -Command $frontendLogCmd
    
    Write-Host ""
    Write-Host "Presiona Enter para continuar..." -ForegroundColor Gray
    Read-Host
}

# Función para ejecutar la opción seleccionada
function Invoke-Choice {
    param([string]$Choice)

    switch ($Choice) {
        "1" { Show-BackendLogs -LogType "all" }
        "2" { Show-BackendLogs -LogType "error" }
        "3" { Show-BackendLogs -LogType "out" }
        "4" { Show-BackendLogs -LogType "last100" }
        "5" { Show-FrontendLogs -LogType "access" }
        "6" { Show-FrontendLogs -LogType "error" }
        "7" { Show-PM2Status }
        "8" { Show-AllLogs }
        "0" { 
            Write-Host ""
            Write-Host "👋 Saliendo..." -ForegroundColor Yellow
            return $false
        }
        default { 
            Write-Host ""
            Write-Host "❌ Opción inválida. Presiona Enter para continuar..." -ForegroundColor Red
            Read-Host
        }
    }

    return $true
}

# Ejecución automática si se pasa parámetro
if ($AutoOption) {
    Invoke-Choice -Choice $AutoOption | Out-Null
    Write-Host ""
    Write-Host "✅ Script finalizado (AutoOption=$AutoOption)" -ForegroundColor Green
    return
}

# Bucle principal
do {
    Clear-Host
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host "  LOGS DOBACKSOFT - VPS" -ForegroundColor Cyan
    Write-Host "========================================" -ForegroundColor Cyan
    Write-Host ""
    
    Show-Menu
    
    $choice = Read-Host "Selecciona una opción"
    
    $shouldContinue = Invoke-Choice -Choice $choice
} while ($shouldContinue)

Write-Host ""
Write-Host "✅ Script finalizado" -ForegroundColor Green

