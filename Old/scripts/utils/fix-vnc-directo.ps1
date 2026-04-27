# Solucion directa - crea xstartup directamente en el servidor

$SERVER_IP = "31.97.54.148"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  FIX VNC DIRECTO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Eliminando xstartup corrupto..." -ForegroundColor Yellow
ssh root@${SERVER_IP} "rm -f /home/doback/.vnc/xstartup"
Write-Host "   Eliminado" -ForegroundColor Green
Write-Host ""

Write-Host "2. Creando xstartup directamente en el servidor..." -ForegroundColor Yellow

# Crear xstartup usando printf para evitar problemas de finales de linea
$createXstartup = @'
printf '#!/bin/bash\nunset SESSION_MANAGER\nunset DBUS_SESSION_BUS_ADDRESS\nexport XKL_XMODMAP_DISABLE=1\n[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup\n[ -r $HOME/.Xresources ] && xrdb $HOME/.Xresources\nxsetroot -solid grey\nvncconfig -iconic &\nx-terminal-emulator -geometry 80x24+10+10 -ls -title "$VNCDESKTOP Desktop" &\nx-window-manager &\nstartxfce4 &\n' > /home/doback/.vnc/xstartup && chmod +x /home/doback/.vnc/xstartup && chown doback:doback /home/doback/.vnc/xstartup && echo "xstartup creado correctamente" && ls -la /home/doback/.vnc/xstartup
'@

$result = ssh root@${SERVER_IP} "su - doback -c `"$createXstartup`""
Write-Host $result
Write-Host ""

Write-Host "3. Deteniendo VNC..." -ForegroundColor Yellow
ssh root@${SERVER_IP} "su - doback -c 'vncserver -kill :2 2>/dev/null || true'"
Start-Sleep -Seconds 2
Write-Host "   VNC detenido" -ForegroundColor Green
Write-Host ""

Write-Host "4. Iniciando VNC..." -ForegroundColor Yellow
$vncOutput = ssh root@${SERVER_IP} "su - doback -c 'vncserver :2 -geometry 1366x768 -depth 24 -localhost 2>&1'"
Write-Host $vncOutput
Write-Host ""

Start-Sleep -Seconds 3

Write-Host "5. Verificando estado..." -ForegroundColor Yellow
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

