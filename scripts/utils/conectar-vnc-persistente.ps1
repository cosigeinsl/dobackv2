# Script PowerShell para crear tunel SSH persistente con keepalive

$SERVER_IP = "31.97.54.148"
$VNC_USER = "doback"
$VNC_PORT = 5902
$LOCAL_PORT = 59000

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  TUNEL SSH PERSISTENTE PARA VNC" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "Configuracion:" -ForegroundColor Yellow
Write-Host "  - Keepalive cada 30 segundos" -ForegroundColor White
Write-Host "  - ServerAliveInterval: 30" -ForegroundColor White
Write-Host "  - ServerAliveCountMax: 3" -ForegroundColor White
Write-Host "  - Puerto local: $LOCAL_PORT" -ForegroundColor White
Write-Host "  - Puerto remoto: $VNC_PORT" -ForegroundColor White
Write-Host ""

# Verificar si el puerto local esta en uso
$portInUse = Get-NetTCPConnection -LocalPort $LOCAL_PORT -ErrorAction SilentlyContinue
if ($portInUse) {
    Write-Host "El puerto local $LOCAL_PORT esta en uso" -ForegroundColor Yellow
    Write-Host "Cierra la conexion anterior o usa otro puerto" -ForegroundColor Yellow
    Write-Host ""
    $useExisting = Read-Host "¿Quieres usar el tunel existente? (S/N)"
    if ($useExisting -ne "S" -and $useExisting -ne "s") {
        Write-Host "Cancelado" -ForegroundColor Yellow
        exit 0
    }
}

Write-Host "Creando tunel SSH con keepalive..." -ForegroundColor Yellow
Write-Host "Este tunel se mantendra activo incluso sin actividad" -ForegroundColor Cyan
Write-Host ""
Write-Host "Presiona Ctrl+C para cerrar el tunel" -ForegroundColor Yellow
Write-Host ""

# Buscar clave SSH
$sshKeyPath = "$env:USERPROFILE\.ssh\id_ed25519"
if (Test-Path $sshKeyPath) {
    Write-Host "Usando clave SSH: $sshKeyPath" -ForegroundColor Green
    # Configurar keepalive: ServerAliveInterval cada 30 seg, max 3 intentos
    ssh -i $sshKeyPath -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -L ${LOCAL_PORT}:localhost:${VNC_PORT} -C -N root@${SERVER_IP}
} else {
    Write-Host "Usando clave SSH por defecto" -ForegroundColor Yellow
    ssh -o ServerAliveInterval=30 -o ServerAliveCountMax=3 -L ${LOCAL_PORT}:localhost:${VNC_PORT} -C -N root@${SERVER_IP}
}

Write-Host ""
Write-Host "Tunel cerrado" -ForegroundColor Yellow
Write-Host ""

