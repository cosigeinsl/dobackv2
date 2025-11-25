# Solucion simple para VNC - crea script bash en el servidor

$SERVER_IP = "31.97.54.148"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  SOLUCION SIMPLE VNC" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

Write-Host "1. Creando script bash en el servidor..." -ForegroundColor Yellow

# Crear script bash que se ejecutara en el servidor
$bashScript = @'
#!/bin/bash
# Script para corregir xstartup e iniciar VNC

# Eliminar xstartup corrupto
rm -f /home/doback/.vnc/xstartup

# Crear nuevo xstartup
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

# Dar permisos
chmod +x /home/doback/.vnc/xstartup
chown doback:doback /home/doback/.vnc/xstartup

# Verificar
echo "Archivo xstartup creado:"
ls -la /home/doback/.vnc/xstartup
echo ""
echo "Primeras lineas:"
head -5 /home/doback/.vnc/xstartup
echo ""

# Detener VNC
su - doback -c 'vncserver -kill :2 2>/dev/null || true'
sleep 2

# Iniciar VNC
echo "Iniciando VNC..."
su - doback -c 'vncserver :2 -geometry 1366x768 -depth 24 -localhost 2>&1'
sleep 3

# Verificar
echo ""
echo "Verificando procesos VNC:"
ps aux | grep -E '[X]tigervnc.*:2' | grep doback || echo "VNC NO esta corriendo"

echo ""
echo "Verificando puerto 5902:"
ss -tlnp 2>/dev/null | grep 5902 || netstat -tlnp 2>/dev/null | grep 5902 || echo "Puerto 5902 NO esta escuchando"
'@

# Crear script directamente en el servidor usando heredoc
Write-Host "   Creando script directamente en el servidor..." -ForegroundColor Cyan

# Crear el script usando un comando SSH con heredoc
$sshCommand = @"
cat > /tmp/fix_vnc.sh << 'SCRIPT_EOF'
#!/bin/bash
rm -f /home/doback/.vnc/xstartup
cat > /home/doback/.vnc/xstartup << 'XEOF'
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
export XKL_XMODMAP_DISABLE=1
[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup
[ -r \$HOME/.Xresources ] && xrdb \$HOME/.Xresources
xsetroot -solid grey
vncconfig -iconic &
x-terminal-emulator -geometry 80x24+10+10 -ls -title "\$VNCDESKTOP Desktop" &
x-window-manager &
startxfce4 &
XEOF
chmod +x /home/doback/.vnc/xstartup
chown doback:doback /home/doback/.vnc/xstartup
ls -la /home/doback/.vnc/xstartup
head -5 /home/doback/.vnc/xstartup
su - doback -c 'vncserver -kill :2 2>/dev/null || true'
sleep 2
su - doback -c 'vncserver :2 -geometry 1366x768 -depth 24 -localhost 2>&1'
sleep 3
ps aux | grep -E '[X]tigervnc.*:2' | grep doback || echo "VNC NO esta corriendo"
ss -tlnp 2>/dev/null | grep 5902 || echo "Puerto 5902 NO esta escuchando"
SCRIPT_EOF
chmod +x /tmp/fix_vnc.sh
bash /tmp/fix_vnc.sh
"@

Write-Host "   Script creado" -ForegroundColor Green
Write-Host ""

Write-Host "2. Ejecutando script en el servidor..." -ForegroundColor Yellow
$output = ssh root@${SERVER_IP} $sshCommand
Write-Host $output
Write-Host ""

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  RESULTADO" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

if ($output -match "VNC NO esta corriendo") {
    Write-Host "ERROR: VNC NO se inicio correctamente" -ForegroundColor Red
    Write-Host ""
    Write-Host "Revisando logs..." -ForegroundColor Yellow
    $logs = ssh root@${SERVER_IP} "tail -20 /home/doback/.vnc/*:2.log 2>/dev/null"
    Write-Host $logs
} elseif ($output -match "Puerto 5902 NO esta escuchando") {
    Write-Host "ERROR: Puerto 5902 NO esta escuchando" -ForegroundColor Red
} else {
    Write-Host "VNC deberia estar corriendo" -ForegroundColor Green
    Write-Host ""
    Write-Host "Para conectarte:" -ForegroundColor Yellow
    Write-Host "1. Ejecuta: .\conectar-vnc-tunel.ps1" -ForegroundColor White
    Write-Host "2. Abre tu cliente VNC y conectate a: localhost:59000" -ForegroundColor White
    Write-Host "3. Contrasena VNC: cosigein2025?" -ForegroundColor White
}
Write-Host ""

