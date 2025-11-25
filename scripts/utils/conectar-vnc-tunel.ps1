# Script simple para crear tunel SSH y conectar a VNC

$SERVER_IP = "31.97.54.148"
$SSH_USER = "root"
$VNC_USER = "doback"
$VNC_PORT = 5902
$LOCAL_PORT = 59000

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  TUNEL SSH PARA VNC" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Creando tunel SSH..." -ForegroundColor Yellow
Write-Host "Puerto local: $LOCAL_PORT" -ForegroundColor Cyan
Write-Host "Puerto remoto: $VNC_PORT" -ForegroundColor Cyan
Write-Host ""
Write-Host "Una vez conectado, abre tu cliente VNC y conectate a:" -ForegroundColor Yellow
Write-Host "  localhost:$LOCAL_PORT" -ForegroundColor White
Write-Host ""
Write-Host "Contrasena VNC: cosigein2025?" -ForegroundColor White
Write-Host ""
Write-Host "Presiona Ctrl+C para cerrar el tunel" -ForegroundColor Yellow
Write-Host ""

# Buscar clave SSH
$sshKeyPath = "$env:USERPROFILE\.ssh\id_ed25519"
if (Test-Path $sshKeyPath) {
    Write-Host "Usando clave SSH: $sshKeyPath" -ForegroundColor Green
    Write-Host "Conectando como $SSH_USER (VNC corre como $VNC_USER)..." -ForegroundColor Cyan
    ssh -i $sshKeyPath -L ${LOCAL_PORT}:localhost:${VNC_PORT} -C -N ${SSH_USER}@${SERVER_IP}
} else {
    Write-Host "Clave SSH no encontrada, usando clave por defecto" -ForegroundColor Yellow
    Write-Host "Conectando como $SSH_USER (VNC corre como $VNC_USER)..." -ForegroundColor Cyan
    ssh -L ${LOCAL_PORT}:localhost:${VNC_PORT} -C -N ${SSH_USER}@${SERVER_IP}
}

