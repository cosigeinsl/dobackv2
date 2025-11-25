#!/bin/bash
# Script para iniciar VNC y diagnosticar problemas

VNC_USER="doback"
VNC_DISPLAY=":2"
VNC_GEOMETRY="1366x768"
VNC_DEPTH="24"

echo "========================================"
echo "  INICIAR VNC Y DIAGNOSTICO"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Verificar si VNC está corriendo
echo "1. Verificando si VNC está corriendo..."
if su - "$VNC_USER" -c "vncserver -list" 2>/dev/null | grep -q "$VNC_DISPLAY"; then
    echo "   VNC ya está corriendo en $VNC_DISPLAY"
    su - "$VNC_USER" -c "vncserver -list"
else
    echo "   VNC NO está corriendo"
fi
echo ""

# 2. Detener sesiones existentes
echo "2. Deteniendo sesiones VNC existentes..."
su - "$VNC_USER" -c "vncserver -kill $VNC_DISPLAY 2>/dev/null || true"
sleep 2
echo "   Sesiones detenidas"
echo ""

# 3. Verificar archivo xstartup
echo "3. Verificando archivo xstartup..."
if [ -f "/home/$VNC_USER/.vnc/xstartup" ]; then
    echo "   Archivo xstartup existe"
    ls -la /home/$VNC_USER/.vnc/xstartup
    echo ""
    echo "   Contenido:"
    cat /home/$VNC_USER/.vnc/xstartup
else
    echo "   ERROR: Archivo xstartup no existe"
    echo "   Creando archivo xstartup..."
    su - "$VNC_USER" -c "cat > ~/.vnc/xstartup << 'EOF'
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
export XKL_XMODMAP_DISABLE=1
[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup
[ -r \$HOME/.Xresources ] && xrdb \$HOME/.Xresources
xsetroot -solid grey
vncconfig -iconic &
x-terminal-emulator -geometry 80x24+10+10 -ls -title \"\$VNCDESKTOP Desktop\" &
x-window-manager &
startxfce4 &
EOF
chmod +x ~/.vnc/xstartup"
    echo "   Archivo xstartup creado"
fi
echo ""

# 4. Verificar permisos
echo "4. Verificando permisos..."
ls -la /home/$VNC_USER/.vnc/
echo ""

# 5. Iniciar VNC
echo "5. Iniciando VNC..."
su - "$VNC_USER" -c "vncserver $VNC_DISPLAY -geometry $VNC_GEOMETRY -depth $VNC_DEPTH -localhost" 2>&1
sleep 3
echo ""

# 6. Verificar si está corriendo
echo "6. Verificando si VNC está corriendo..."
if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
    echo "   VNC está corriendo"
    ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep "$VNC_USER" | head -1
else
    echo "   ERROR: VNC NO está corriendo"
    echo ""
    echo "   Revisando logs..."
    LOG_FILE="/home/$VNC_USER/.vnc/$(hostname)${VNC_DISPLAY}.log"
    if [ -f "$LOG_FILE" ]; then
        echo "   Últimas 30 líneas del log:"
        tail -30 "$LOG_FILE"
    else
        echo "   No se encontró archivo de log"
    fi
fi
echo ""

# 7. Verificar puerto
echo "7. Verificando puerto..."
VNC_PORT=$((5900 + ${VNC_DISPLAY#:}))
if ss -tlnp 2>/dev/null | grep -q ":$VNC_PORT " || netstat -tlnp 2>/dev/null | grep -q ":$VNC_PORT "; then
    echo "   Puerto $VNC_PORT está escuchando"
    ss -tlnp 2>/dev/null | grep ":$VNC_PORT " || netstat -tlnp 2>/dev/null | grep ":$VNC_PORT "
else
    echo "   ERROR: Puerto $VNC_PORT NO está escuchando"
fi
echo ""

echo "========================================"
echo "  RESUMEN"
echo "========================================"
echo ""
if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
    echo "VNC está corriendo correctamente"
    echo "Display: $VNC_DISPLAY"
    echo "Puerto: $VNC_PORT"
    echo ""
    echo "Para conectarte:"
    echo "1. Crea un tunel SSH: ssh -L 59000:localhost:$VNC_PORT root@31.97.54.148"
    echo "2. Conecta tu cliente VNC a: localhost:59000"
    echo "3. Contrasena VNC: cosigein2025?"
else
    echo "VNC NO está corriendo. Revisa los logs arriba."
fi
echo ""

