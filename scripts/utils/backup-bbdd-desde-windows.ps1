# Script PowerShell para hacer backup completo de la base de datos desde Windows

$SERVER_IP = "31.97.54.148"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  BACKUP COMPLETO DE BASE DE DATOS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Copiando script de backup al servidor..." -ForegroundColor Yellow
$scriptPath = Join-Path $PSScriptRoot "backup-bbdd-completo.sh"
if (Test-Path $scriptPath) {
    scp $scriptPath root@${SERVER_IP}:/root/backup-bbdd-completo.sh
    ssh root@${SERVER_IP} "chmod +x /root/backup-bbdd-completo.sh"
    Write-Host "   Script copiado" -ForegroundColor Green
} else {
    Write-Host "   ERROR: No se encontro el script backup-bbdd-completo.sh" -ForegroundColor Red
    exit 1
}
Write-Host ""

Write-Host "2. Ejecutando backup completo..." -ForegroundColor Yellow
Write-Host "   (Este proceso puede tardar varios minutos)" -ForegroundColor Cyan
Write-Host ""

# Ejecutar el script
$output = ssh root@${SERVER_IP} "bash /root/backup-bbdd-completo.sh"
Write-Host $output
Write-Host ""

Write-Host "3. Verificando archivos de backup..." -ForegroundColor Yellow
$backups = ssh root@${SERVER_IP} "ls -lth /root/dobacksoft/backups/*.sql* 2>/dev/null | head -5"
if ($backups) {
    Write-Host "   Backups encontrados:" -ForegroundColor Green
    Write-Host $backups
} else {
    Write-Host "   No se encontraron backups" -ForegroundColor Yellow
}
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PROCESO COMPLETADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "El backup se guardo en el servidor en:" -ForegroundColor Yellow
Write-Host "  /root/dobacksoft/backups/" -ForegroundColor White
Write-Host ""
Write-Host "Para descargar el backup a tu PC:" -ForegroundColor Yellow
Write-Host "  scp root@${SERVER_IP}:/root/dobacksoft/backups/*.sql.gz ." -ForegroundColor White
Write-Host ""

