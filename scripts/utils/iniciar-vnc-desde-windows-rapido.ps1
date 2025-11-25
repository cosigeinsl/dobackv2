# Script PowerShell para iniciar VNC rápidamente desde Windows
# Ejecuta el script en el servidor y crea el túnel SSH

$SERVER_IP = "31.97.54.148"
$LOCAL_PORT = 59000
$VNC_PORT = 5902

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  INICIAR VNC DESDE WINDOWS" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Verificando si VNC esta corriendo en el servidor..." -ForegroundColor Yellow
$vncRunning = ssh root@${SERVER_IP} "ps aux | grep -E '[X]tigervnc.*:2' | grep doback"

if ($vncRunning) {
    Write-Host "   VNC ya esta corriendo" -ForegroundColor Green
} else {
    Write-Host "   VNC NO esta corriendo, iniciando..." -ForegroundColor Yellow
    
    # Copiar script al servidor si no existe
    Write-Host "2. Copiando script de inicio al servidor..." -ForegroundColor Yellow
    $scriptPath = Join-Path $PSScriptRoot "iniciar-vnc-rapido.sh"
    if (Test-Path $scriptPath) {
        scp $scriptPath root@${SERVER_IP}:/root/iniciar-vnc-rapido.sh
        ssh root@${SERVER_IP} "chmod +x /root/iniciar-vnc-rapido.sh"
        Write-Host "   Script copiado" -ForegroundColor Green
    }
    
    # Ejecutar script en el servidor
    Write-Host "3. Ejecutando script en el servidor..." -ForegroundColor Yellow
    $output = ssh root@${SERVER_IP} "bash /root/iniciar-vnc-rapido.sh"
    Write-Host $output
    Write-Host ""
    
    # Verificar de nuevo
    Start-Sleep -Seconds 2
    $vncRunning = ssh root@${SERVER_IP} "ps aux | grep -E '[X]tigervnc.*:2' | grep doback"
    
    if (-not $vncRunning) {
        Write-Host "   ERROR: VNC no se inicio correctamente" -ForegroundColor Red
        Write-Host "   Revisa los logs en el servidor" -ForegroundColor Yellow
        exit 1
    }
}

Write-Host "   VNC esta corriendo" -ForegroundColor Green
Write-Host ""

# Verificar si el puerto local está en uso
Write-Host "4. Verificando puerto local $LOCAL_PORT..." -ForegroundColor Yellow
$portInUse = Get-NetTCPConnection -LocalPort $LOCAL_PORT -ErrorAction SilentlyContinue
if ($portInUse) {
    Write-Host "   El puerto local $LOCAL_PORT esta en uso" -ForegroundColor Yellow
    Write-Host "   Cierra la conexion anterior o usa otro puerto" -ForegroundColor Yellow
    Write-Host ""
    $useExisting = Read-Host "¿Quieres usar el tunel existente? (S/N)"
    if ($useExisting -ne "S" -and $useExisting -ne "s") {
        Write-Host "   Cancelado" -ForegroundColor Yellow
        exit 0
    }
} else {
    Write-Host "   Puerto local disponible" -ForegroundColor Green
    Write-Host ""
    
    Write-Host "5. Creando tunel SSH..." -ForegroundColor Yellow
    Write-Host "   (Deja esta ventana abierta mientras uses VNC)" -ForegroundColor Cyan
    Write-Host ""
    
    # Buscar clave SSH
    $sshKeyPath = "$env:USERPROFILE\.ssh\id_ed25519"
    if (Test-Path $sshKeyPath) {
        Write-Host "   Usando clave SSH: $sshKeyPath" -ForegroundColor Green
        ssh -i $sshKeyPath -L ${LOCAL_PORT}:localhost:${VNC_PORT} -C -N root@${SERVER_IP}
    } else {
        Write-Host "   Usando clave SSH por defecto" -ForegroundColor Yellow
        ssh -L ${LOCAL_PORT}:localhost:${VNC_PORT} -C -N root@${SERVER_IP}
    }
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  INSTRUCCIONES" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "1. Abre tu cliente VNC" -ForegroundColor White
Write-Host "2. Conectate a: localhost:$LOCAL_PORT" -ForegroundColor White
Write-Host "3. Contrasena VNC: cosigein2025?" -ForegroundColor White
Write-Host ""
Write-Host "El tunel SSH debe permanecer abierto mientras uses VNC." -ForegroundColor Yellow
Write-Host "Presiona Ctrl+C para cerrar el tunel." -ForegroundColor Yellow
Write-Host ""

