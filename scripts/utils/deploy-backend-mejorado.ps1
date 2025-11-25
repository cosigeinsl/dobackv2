# Script para deploy del backend de forma segura

$SERVER_IP = "31.97.54.148"
$SSH_USER = "root"
$SSH_KEY = "$env:USERPROFILE\.ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DEPLOY BACKEND MEJORADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Backup de base de datos
Write-Host "1. Creando backup de base de datos..." -ForegroundColor Yellow
$backupResult = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "bash /root/backup-bbdd-completo.sh 2>&1 | tail -5"
Write-Host $backupResult
Write-Host ""

# 2. Actualizar código
Write-Host "2. Actualizando código en el servidor..." -ForegroundColor Yellow
$updateResult = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "cd /root/dobacksoft && git pull origin main 2>&1"
Write-Host $updateResult

if ($updateResult -match "error|fatal") {
    Write-Host "   ERROR: No se pudo actualizar el código" -ForegroundColor Red
    exit 1
}
Write-Host "   Código actualizado" -ForegroundColor Green
Write-Host ""

# 3. Instalar dependencias
Write-Host "3. Instalando dependencias..." -ForegroundColor Yellow
$installResult = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "cd /root/dobacksoft/backend && npm install 2>&1 | tail -10"
Write-Host $installResult
Write-Host ""

# 4. Reiniciar backend
Write-Host "4. Reiniciando backend..." -ForegroundColor Yellow
$restartResult = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "pm2 restart dobacksoft-backend 2>&1"
Write-Host $restartResult
Write-Host ""

# 5. Verificar
Write-Host "5. Verificando backend..." -ForegroundColor Yellow
Start-Sleep -Seconds 3
$healthResult = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "curl -s http://localhost:9998/health"
Write-Host $healthResult

if ($healthResult -match '"status":"ok"') {
    Write-Host "   Backend funcionando correctamente" -ForegroundColor Green
} else {
    Write-Host "   ERROR: Backend no responde correctamente" -ForegroundColor Red
    Write-Host "   Revisa los logs: pm2 logs dobacksoft-backend" -ForegroundColor Yellow
    exit 1
}
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  DEPLOY COMPLETADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

