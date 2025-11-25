# Script simple para ver logs del Backend en el VPS (una sola ventana)
# Uso: Doble click en este archivo

# Configuración SSH
$SSH_USER = "root"
$SSH_HOST = "31.97.54.148"
$SSH_PORT = 22

# Obtener el path de la clave SSH
$SSH_KEY_PATH = Join-Path $env:USERPROFILE ".ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  LOGS BACKEND - DOBACKSOFT VPS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "📡 Conectando a: $SSH_USER@$SSH_HOST" -ForegroundColor Yellow
Write-Host ""

# Ver estado de PM2
Write-Host "📊 Estado de PM2:" -ForegroundColor Yellow
if (Test-Path $SSH_KEY_PATH) {
    ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "pm2 list"
}
else {
    ssh -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "pm2 list"
}
Write-Host ""

# Ver últimos logs del backend
Write-Host "📋 Últimos 100 logs del Backend:" -ForegroundColor Yellow
Write-Host "========================================" -ForegroundColor Cyan
if (Test-Path $SSH_KEY_PATH) {
    ssh -i $SSH_KEY_PATH -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "pm2 logs dobacksoft-backend --lines 100 --nostream"
}
else {
    ssh -p $SSH_PORT -o StrictHostKeyChecking=no "${SSH_USER}@${SSH_HOST}" "pm2 logs dobacksoft-backend --lines 100 --nostream"
}
Write-Host ""

Write-Host "✅ Logs mostrados" -ForegroundColor Green
Write-Host ""
Write-Host "Presiona Enter para salir..." -ForegroundColor Gray
Read-Host

