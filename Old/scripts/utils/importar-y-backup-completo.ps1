# Script PowerShell para importar 24.sql y hacer backup completo

$SERVER_IP = "31.97.54.148"
$SSH_USER = "root"
$SSH_KEY_PATH = "$env:USERPROFILE\.ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  IMPORTAR 24.SQL Y BACKUP COMPLETO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Copiar script de importación
Write-Host "1. Copiando script de importacion..." -ForegroundColor Yellow
scp -i "$SSH_KEY_PATH" scripts/utils/importar-24-sql-auto.sh "${SSH_USER}@${SERVER_IP}:/root/" 2>&1 | Write-Host
Write-Host "   Script copiado" -ForegroundColor Green
Write-Host ""

# 2. Ejecutar importación
Write-Host "2. Ejecutando importacion de 24.sql..." -ForegroundColor Yellow
Write-Host "   Esto puede tardar varios minutos..." -ForegroundColor Cyan
Write-Host ""

$importOutput = ssh -i "$SSH_KEY_PATH" "${SSH_USER}@${SERVER_IP}" "chmod +x /root/importar-24-sql-auto.sh && bash /root/importar-24-sql-auto.sh" 2>&1

Write-Host $importOutput
Write-Host ""

# 3. Verificar importación
Write-Host "3. Verificando importacion..." -ForegroundColor Yellow
$verifyOutput = ssh -i "$SSH_KEY_PATH" "${SSH_USER}@${SERVER_IP}" "bash /root/verificar-tamano-bbdd.sh" 2>&1
Write-Host $verifyOutput
Write-Host ""

# 4. Hacer backup completo
Write-Host "4. Haciendo backup completo..." -ForegroundColor Yellow
Write-Host ""

$backupOutput = ssh -i "$SSH_KEY_PATH" "${SSH_USER}@${SERVER_IP}" "bash /root/backup-bbdd-completo.sh" 2>&1

Write-Host $backupOutput
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PROCESO COMPLETADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

