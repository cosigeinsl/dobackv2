# Solucion final para VNC - ejecuta comandos directos

$SERVER_IP = "31.97.54.148"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SOLUCION FINAL VNC" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Eliminando archivo xstartup corrupto..." -ForegroundColor Yellow
ssh root@${SERVER_IP} "rm -f /home/doback/.vnc/xstartup"
Write-Host "   Archivo eliminado" -ForegroundColor Green
Write-Host ""

Write-Host "2. Creando archivo xstartup nuevo..." -ForegroundColor Yellow
$cmd = 'su - doback -c "echo '\''#!/bin/bash'\'' > ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''unset SESSION_MANAGER'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''unset DBUS_SESSION_BUS_ADDRESS'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''export XKL_XMODMAP_DISABLE=1'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''[ -r $HOME/.Xresources ] && xrdb $HOME/.Xresources'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''xsetroot -solid grey'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''vncconfig -iconic &'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''x-terminal-emulator -geometry 80x24+10+10 -ls -title \"$VNCDESKTOP Desktop\" &'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''x-window-manager &'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "echo '\''startxfce4 &'\'' >> ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

$cmd = 'su - doback -c "chmod +x ~/.vnc/xstartup"'
ssh root@${SERVER_IP} $cmd

Write-Host "   Archivo xstartup creado" -ForegroundColor Green
Write-Host ""

Write-Host "3. Verificando archivo..." -ForegroundColor Yellow
$verify = ssh root@${SERVER_IP} "su - doback -c 'ls -la ~/.vnc/xstartup && head -5 ~/.vnc/xstartup'"
Write-Host $verify
Write-Host ""

Write-Host "4. Deteniendo VNC..." -ForegroundColor Yellow
ssh root@${SERVER_IP} "su - doback -c 'vncserver -kill :2 2>/dev/null || true'"
Start-Sleep -Seconds 2
Write-Host "   VNC detenido" -ForegroundColor Green
Write-Host ""

Write-Host "5. Iniciando VNC..." -ForegroundColor Yellow
$vncOutput = ssh root@${SERVER_IP} "su - doback -c 'vncserver :2 -geometry 1366x768 -depth 24 -localhost 2>&1'"
Write-Host $vncOutput
Write-Host ""

Start-Sleep -Seconds 3

Write-Host "6. Verificando estado..." -ForegroundColor Yellow
$vncProcess = ssh root@${SERVER_IP} "ps aux | grep -E '[X]tigervnc.*:2' | grep doback"
$vncPort = ssh root@${SERVER_IP} "ss -tlnp 2>/dev/null | grep 5902"

if ($vncProcess) {
    Write-Host "   VNC esta corriendo:" -ForegroundColor Green
    Write-Host $vncProcess
    Write-Host ""
    if ($vncPort) {
        Write-Host "   Puerto 5902 esta escuchando:" -ForegroundColor Green
        Write-Host $vncPort
        Write-Host ""
        Write-Host "========================================" -ForegroundColor Cyan
        Write-Host "  VNC INICIADO CORRECTAMENTE" -ForegroundColor Green
        Write-Host "========================================" -ForegroundColor Cyan
        Write-Host ""
        Write-Host "Para conectarte:" -ForegroundColor Yellow
        Write-Host "1. Ejecuta: .\conectar-vnc-tunel.ps1" -ForegroundColor White
        Write-Host "2. Abre tu cliente VNC y conectate a: localhost:59000" -ForegroundColor White
        Write-Host "3. Contrasena VNC: cosigein2025?" -ForegroundColor White
    } else {
        Write-Host "   ERROR: Puerto 5902 NO esta escuchando" -ForegroundColor Red
    }
} else {
    Write-Host "   ERROR: VNC NO esta corriendo" -ForegroundColor Red
    Write-Host ""
    Write-Host "Revisando logs..." -ForegroundColor Yellow
    $logs = ssh root@${SERVER_IP} "tail -15 /home/doback/.vnc/*:2.log 2>/dev/null"
    Write-Host $logs
}
Write-Host ""

