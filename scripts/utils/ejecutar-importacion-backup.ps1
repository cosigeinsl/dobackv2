# Script PowerShell para ejecutar importación y backup completo

$SERVER_IP = "31.97.54.148"
$SSH_USER = "root"
$SSH_KEY = "$env:USERPROFILE\.ssh\id_ed25519"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  IMPORTACION Y BACKUP COMPLETO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# Función para ejecutar comando SSH y mostrar salida
function Invoke-SSHCommand {
    param(
        [string]$Command,
        [string]$Description
    )
    
    Write-Host "$Description..." -ForegroundColor Yellow
    Write-Host ""
    
    $output = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" $Command 2>&1
    
    if ($LASTEXITCODE -eq 0) {
        Write-Host $output
        Write-Host ""
        Write-Host "   OK" -ForegroundColor Green
        Write-Host ""
        return $true
    } else {
        Write-Host $output
        Write-Host ""
        Write-Host "   ERROR (codigo: $LASTEXITCODE)" -ForegroundColor Red
        Write-Host ""
        return $false
    }
}

# 1. Verificar que el script existe
Write-Host "1. Verificando scripts en el servidor..." -ForegroundColor Yellow
$checkScript = ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "test -f /root/importar-24-sql-auto.sh && echo 'OK' || echo 'FALTA'"
if ($checkScript -eq "FALTA") {
    Write-Host "   ERROR: Script no encontrado. Copiando..." -ForegroundColor Red
    scp -i $SSH_KEY scripts/utils/importar-24-sql-auto.sh "${SSH_USER}@${SERVER_IP}:/root/"
    ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "chmod +x /root/importar-24-sql-auto.sh"
}
Write-Host ""

# 2. Copiar y ejecutar importación sin restricciones
Write-Host "2. Copiando script de importacion sin restricciones..." -ForegroundColor Yellow
scp -i $SSH_KEY scripts/utils/importar-24-sql-sin-restricciones.sh "${SSH_USER}@${SERVER_IP}:/root/" 2>&1 | Out-Null
ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "chmod +x /root/importar-24-sql-sin-restricciones.sh" 2>&1 | Out-Null
Write-Host ""

Write-Host "3. Ejecutando importacion de 24.sql (sin restricciones)..." -ForegroundColor Yellow
Write-Host "   Esto puede tardar varios minutos (archivo de 26MB)..." -ForegroundColor Cyan
Write-Host ""

$importSuccess = Invoke-SSHCommand -Command "bash /root/importar-24-sql-sin-restricciones.sh" -Description "Importando 24.sql"

if (-not $importSuccess) {
    Write-Host "   Revisando logs..." -ForegroundColor Yellow
    ssh -i $SSH_KEY "${SSH_USER}@${SERVER_IP}" "tail -30 /tmp/import_24_sql.log 2>/dev/null | tail -20"
    Write-Host ""
}

# 4. Verificar importación
Write-Host "4. Verificando importacion..." -ForegroundColor Yellow
Invoke-SSHCommand -Command "bash /root/verificar-tamano-bbdd.sh" -Description "Verificando tamaño de la base de datos"

# 5. Hacer backup completo
Write-Host "5. Haciendo backup completo..." -ForegroundColor Yellow
Write-Host ""

$backupSuccess = Invoke-SSHCommand -Command "bash /root/backup-bbdd-completo.sh" -Description "Creando backup completo"

# 5. Resumen final
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  PROCESO COMPLETADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

if ($importSuccess -and $backupSuccess) {
    Write-Host "   Importacion: OK" -ForegroundColor Green
    Write-Host "   Backup: OK" -ForegroundColor Green
} else {
    $importStatus = if ($importSuccess) { "OK" } else { "ERROR" }
    $importColor = if ($importSuccess) { "Green" } else { "Red" }
    $backupStatus = if ($backupSuccess) { "OK" } else { "ERROR" }
    $backupColor = if ($backupSuccess) { "Green" } else { "Red" }
    
    Write-Host "   Importacion: $importStatus" -ForegroundColor $importColor
    Write-Host "   Backup: $backupStatus" -ForegroundColor $backupColor
}

Write-Host ""
Write-Host "Para ver los backups disponibles:" -ForegroundColor Cyan
Write-Host "  ssh -i $SSH_KEY ${SSH_USER}@${SERVER_IP} 'ls -lh /root/dobacksoft/backups/'" -ForegroundColor White
Write-Host ""

