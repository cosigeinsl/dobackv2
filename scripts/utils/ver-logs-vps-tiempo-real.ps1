# Script para seguir logs del Backend en tiempo real (streaming)
# Uso: Doble click en este archivo
# Nota: Presiona Ctrl+C para detener

# Configuración SSH
$SSH_USER = "root"
$SSH_HOST = "31.97.54.148"
$SSH_PORT = 22

# Obtener el path de la clave SSH
$SSH_KEY_PATH = Join-Path $env:USERPROFILE ".ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  LOGS BACKEND - TIEMPO REAL" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "📡 Conectando a: $SSH_USER@$SSH_HOST" -ForegroundColor Yellow
Write-Host "🔄 Mostrando logs en tiempo real..." -ForegroundColor Yellow
Write-Host "⚠️  Presiona Ctrl+C para detener" -ForegroundColor Red
Write-Host ""

# Ver logs en tiempo real
try {
    if (Test-Path $SSH_KEY_PATH) {
        ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "pm2 logs dobacksoft-backend --lines 50"
    }
    else {
        ssh -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "pm2 logs dobacksoft-backend --lines 50"
    }
}
catch {
    Write-Host ""
    Write-Host "❌ Error al conectar o mostrar logs" -ForegroundColor Red
    Write-Host "Presiona Enter para salir..." -ForegroundColor Gray
    Read-Host
}

