# Script para corregir xstartup e iniciar VNC

$SERVER_IP = "31.97.54.148"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  CORREGIR Y INICIAR VNC" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Deteniendo VNC..." -ForegroundColor Yellow
ssh root@${SERVER_IP} "su - doback -c 'vncserver -kill :2 2>/dev/null || true'"
Start-Sleep -Seconds 2
Write-Host "   VNC detenido" -ForegroundColor Green
Write-Host ""

Write-Host "2. Recreando archivo xstartup..." -ForegroundColor Yellow
$xstartupContent = @'
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
export XKL_XMODMAP_DISABLE=1
[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup
[ -r $HOME/.Xresources ] && xrdb $HOME/.Xresources
xsetroot -solid grey
vncconfig -iconic &
x-terminal-emulator -geometry 80x24+10+10 -ls -title "$VNCDESKTOP Desktop" &
x-window-manager &
startxfce4 &
'@

# Guardar contenido en archivo temporal
$xstartupContent | Out-File -FilePath "$env:TEMP\xstartup_temp.txt" -Encoding ASCII -NoNewline

# Copiar al servidor
scp "$env:TEMP\xstartup_temp.txt" root@${SERVER_IP}:/tmp/xstartup_content.txt

# Crear script temporal en el servidor
$fixScript = @'
#!/bin/bash
cat > /home/doback/.vnc/xstartup << 'XEOF'
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
export XKL_XMODMAP_DISABLE=1
[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup
[ -r $HOME/.Xresources ] && xrdb $HOME/.Xresources
xsetroot -solid grey
vncconfig -iconic &
x-terminal-emulator -geometry 80x24+10+10 -ls -title "$VNCDESKTOP Desktop" &
x-window-manager &
startxfce4 &
XEOF
chmod +x /home/doback/.vnc/xstartup
chown doback:doback /home/doback/.vnc/xstartup
echo "Archivo xstartup recreado correctamente"
'@

$fixScript | Out-File -FilePath "$env:TEMP\fix_xstartup.sh" -Encoding ASCII
scp "$env:TEMP\fix_xstartup.sh" root@${SERVER_IP}:/tmp/
ssh root@${SERVER_IP} "chmod +x /tmp/fix_xstartup.sh && bash /tmp/fix_xstartup.sh"

Write-Host "   Archivo xstartup recreado" -ForegroundColor Green
Write-Host ""

Write-Host "3. Iniciando VNC..." -ForegroundColor Yellow
$vncOutput = ssh root@${SERVER_IP} "su - doback -c 'vncserver :2 -geometry 1366x768 -depth 24 -localhost 2>&1'"
Write-Host $vncOutput
Write-Host ""

Start-Sleep -Seconds 3

Write-Host "4. Verificando estado..." -ForegroundColor Yellow
$vncProcess = ssh root@${SERVER_IP} "ps aux | grep -E '[X]tigervnc.*:2' | grep doback"
$vncPort = ssh root@${SERVER_IP} "ss -tlnp 2>/dev/null | grep 5902 || netstat -tlnp 2>/dev/null | grep 5902"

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
    $logs = ssh root@${SERVER_IP} "tail -20 /home/doback/.vnc/*:2.log 2>/dev/null"
    Write-Host $logs
}
Write-Host ""

