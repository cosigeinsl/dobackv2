# Script PowerShell para configurar VNC y conectarse mediante tunel SSH
# Basado en la guia de DigitalOcean para Ubuntu 20.04

$SERVER_IP = "31.97.54.148"
$VNC_USER = "doback"
$VNC_DISPLAY = ":2"
$VNC_PORT = 5902
$LOCAL_PORT = 59000

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  CONFIGURACION Y CONEXION VNC" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Copiar script de configuracion al servidor
Write-Host "1. Copiando script de configuracion al servidor..." -ForegroundColor Yellow
$scriptPath = Join-Path $PSScriptRoot "configurar-vnc-completo.sh"
if (Test-Path $scriptPath) {
    scp $scriptPath "root@${SERVER_IP}:/root/configurar-vnc-completo.sh"
    Write-Host "   Script copiado" -ForegroundColor Green
} else {
    Write-Host "   Script no encontrado: $scriptPath" -ForegroundColor Red
    Write-Host "   Continuando con configuracion manual..." -ForegroundColor Yellow
}
Write-Host ""

# 2. Ejecutar script de configuracion en el servidor
Write-Host "2. Ejecutando configuracion VNC en el servidor..." -ForegroundColor Yellow
ssh root@${SERVER_IP} "chmod +x /root/configurar-vnc-completo.sh && bash /root/configurar-vnc-completo.sh"
Write-Host ""

# 3. Verificar estado del servicio VNC
Write-Host "3. Verificando estado del servicio VNC..." -ForegroundColor Yellow
$status = ssh root@${SERVER_IP} "systemctl is-active vncserver@2.service 2>&1"
if ($status -eq "active") {
    Write-Host "   Servicio VNC esta activo" -ForegroundColor Green
} else {
    Write-Host "   Servicio VNC no esta activo: $status" -ForegroundColor Red
    Write-Host "   Intentando iniciar el servicio..." -ForegroundColor Yellow
    ssh root@${SERVER_IP} "systemctl start vncserver@2.service"
    Start-Sleep -Seconds 3
}
Write-Host ""

# 4. Crear tunel SSH
Write-Host "4. Creando tunel SSH para conexion segura..." -ForegroundColor Yellow
Write-Host "   Puerto local: $LOCAL_PORT" -ForegroundColor Cyan
Write-Host "   Puerto remoto: $VNC_PORT (localhost)" -ForegroundColor Cyan
Write-Host ""
Write-Host "   Ejecutando tunel SSH..." -ForegroundColor Yellow
Write-Host "   Presiona Ctrl+C para detener el tunel" -ForegroundColor Yellow
Write-Host ""

# Verificar si el puerto local esta en uso
$portInUse = Get-NetTCPConnection -LocalPort $LOCAL_PORT -ErrorAction SilentlyContinue
if ($portInUse) {
    Write-Host "   El puerto local $LOCAL_PORT esta en uso" -ForegroundColor Red
    Write-Host "   Cierra la conexion anterior o usa otro puerto" -ForegroundColor Yellow
    Write-Host ""
}

# Crear el tunel SSH
Write-Host "   Conectando..." -ForegroundColor Green
Write-Host "   Usando clave SSH automatica..." -ForegroundColor Cyan
Write-Host ""

# Intentar usar la clave SSH por defecto
$sshKeyPath = "$env:USERPROFILE\.ssh\id_ed25519"
if (Test-Path $sshKeyPath) {
    Write-Host "   Usando clave SSH: $sshKeyPath" -ForegroundColor Cyan
    ssh -i $sshKeyPath -L ${LOCAL_PORT}:localhost:${VNC_PORT} -C -N ${VNC_USER}@${SERVER_IP}
} else {
    Write-Host "   Clave SSH no encontrada en $sshKeyPath" -ForegroundColor Yellow
    Write-Host "   Intentando conexion con clave por defecto..." -ForegroundColor Yellow
    ssh -L ${LOCAL_PORT}:localhost:${VNC_PORT} -C -N ${VNC_USER}@${SERVER_IP}
}

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  INSTRUCCIONES DE CONEXION" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Una vez que el tunel SSH este activo:" -ForegroundColor Yellow
Write-Host ""
Write-Host "1. Abre tu cliente VNC" -ForegroundColor White
Write-Host "2. Conectate a: localhost:$LOCAL_PORT" -ForegroundColor White
Write-Host "3. Usa la contrasena: cosigein2025?" -ForegroundColor White
Write-Host ""
Write-Host "El tunel SSH debe permanecer abierto mientras uses VNC." -ForegroundColor Yellow
Write-Host "Presiona Ctrl+C en esta ventana para cerrar el tunel." -ForegroundColor Yellow
Write-Host ""
