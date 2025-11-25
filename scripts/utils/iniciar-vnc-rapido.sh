#!/bin/bash
# Script para iniciar VNC rápidamente después de un reinicio
# Ubicación: /root/dobacksoft/scripts/utils/iniciar-vnc-rapido.sh

VNC_USER="doback"
VNC_DISPLAY=":2"
VNC_GEOMETRY="1366x768"
VNC_DEPTH="24"

echo "========================================"
echo "  INICIAR VNC RAPIDO"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Verificar si VNC ya está corriendo
echo "1. Verificando si VNC está corriendo..."
if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
    echo "   VNC ya está corriendo"
    ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep "$VNC_USER" | head -1
    echo ""
    echo "   Para conectarte:"
    echo "   - Crea un tunel SSH: ssh -L 59000:localhost:5902 root@31.97.54.148"
    echo "   - Conecta tu cliente VNC a: localhost:59000"
    echo "   - Contrasena VNC: cosigein2025?"
    exit 0
fi
echo "   VNC NO está corriendo, iniciando..."
echo ""

# 2. Verificar que el archivo xstartup existe
if [ ! -f "/home/$VNC_USER/.vnc/xstartup" ]; then
    echo "2. Creando archivo xstartup..."
    cat > /home/$VNC_USER/.vnc/xstartup << 'XEOF'
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
export XKL_XMODMAP_DISABLE=1
[ -r $HOME/.Xresources ] && xrdb $HOME/.Xresources
xsetroot -solid grey
vncconfig -iconic &
sleep 1
if [ -x /usr/bin/startxfce4 ]; then
    /usr/bin/startxfce4 &
elif [ -x /usr/bin/xfce4-session ]; then
    /usr/bin/xfce4-session &
else
    x-terminal-emulator &
fi
wait
XEOF
    chmod +x /home/$VNC_USER/.vnc/xstartup
    chown doback:doback /home/$VNC_USER/.vnc/xstartup
    echo "   Archivo xstartup creado"
else
    echo "2. Archivo xstartup existe"
fi
echo ""

# 3. Detener cualquier sesión VNC existente
echo "3. Deteniendo sesiones VNC existentes..."
su - "$VNC_USER" -c "vncserver -kill $VNC_DISPLAY 2>/dev/null || true"
sleep 2
echo "   Sesiones detenidas"
echo ""

# 4. Iniciar VNC
echo "4. Iniciando VNC..."


su - "$VNC_USER" -c "vncserver $VNC_DISPLAY -geometry $VNC_GEOMETRY -depth $VNC_DEPTH -IdleTimeout 0 -MaxIdleTime 0 -localhost no 2>&1"
sleep 3
echo ""

# 5. Verificar que está corriendo
echo "5. Verificando estado..."
if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
    echo "   VNC está corriendo:"
    ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep "$VNC_USER" | head -1
    echo ""
    
    VNC_PORT=$((5900 + ${VNC_DISPLAY#:}))
    if ss -tlnp 2>/dev/null | grep -q ":$VNC_PORT " || netstat -tlnp 2>/dev/null | grep -q ":$VNC_PORT "; then
        echo "   Puerto $VNC_PORT está escuchando"
        echo ""
        echo "========================================"
        echo "  VNC INICIADO CORRECTAMENTE"
        echo "========================================"
        echo ""
        echo "Para conectarte:"
        echo "1. Abre tu cliente VNC"
        echo "2. Conectate directamente a: 31.97.54.148:2"
        echo "   (o 31.97.54.148:5902 dependiendo del cliente)"
        echo "3. Contrasena: cosigein2025?"
        echo ""
        echo "NO necesitas tunel SSH."
    else
        echo "   ERROR: Puerto $VNC_PORT NO está escuchando"
    fi
else
    echo "   ERROR: VNC NO está corriendo"
    echo ""
    echo "   Revisando logs..."
    tail -20 /home/$VNC_USER/.vnc/*${VNC_DISPLAY}.log 2>/dev/null | tail -10
fi
echo ""

