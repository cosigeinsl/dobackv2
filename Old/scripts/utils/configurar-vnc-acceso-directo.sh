#!/bin/bash
# Script para configurar VNC con acceso directo (sin túnel SSH)
# Permite conexión directa desde fuera del servidor

VNC_USER="doback"
VNC_DISPLAY=":2"
VNC_GEOMETRY="1366x768"
VNC_DEPTH="24"
VNC_PORT=5902

echo "========================================"
echo "  CONFIGURAR VNC ACCESO DIRECTO"
echo "========================================"
echo ""
echo "Esta configuracion permite conectarse directamente a:"
echo "  31.97.54.148:2 (puerto 5902)"
echo ""
echo "ADVERTENCIA: Esto expone VNC a Internet."
echo "Asegurate de tener una contrasena segura."
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Configurar firewall para permitir puerto 5902
echo "1. Configurando firewall (ufw)..."
if command -v ufw &> /dev/null; then
    ufw allow 5902/tcp comment "VNC Server"
    echo "   Regla de firewall agregada para puerto $VNC_PORT"
else
    echo "   ADVERTENCIA: ufw no esta instalado, verifica el firewall manualmente"
fi
echo ""

# 2. Detener VNC si está corriendo
echo "2. Deteniendo VNC..."
su - "$VNC_USER" -c "vncserver -kill $VNC_DISPLAY 2>/dev/null || true"
sleep 2
echo "   VNC detenido"
echo ""

# 3. Verificar archivo xstartup
if [ ! -f "/home/$VNC_USER/.vnc/xstartup" ]; then
    echo "3. Creando archivo xstartup..."
    cat > /home/$VNC_USER/.vnc/xstartup << 'XEOF'
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
export XKL_XMODMAP_DISABLE=1
[ -r $HOME/.Xresources ] && xrdb $HOME/.Xresources
xsetroot -solid grey
xset s off
xset -dpms 2>/dev/null || true
xset s noblank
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
    echo "3. Archivo xstartup existe"
fi
echo ""

# 4. Iniciar VNC SIN -localhost (acceso directo)
echo "4. Iniciando VNC con acceso directo (sin -localhost)..."
su - "$VNC_USER" -c "vncserver $VNC_DISPLAY -geometry $VNC_GEOMETRY -depth $VNC_DEPTH -IdleTimeout 0 -MaxIdleTime 0 -localhost no 2>&1"
sleep 3
echo ""

# 5. Verificar que está corriendo
echo "5. Verificando estado..."
if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
    echo "   VNC está corriendo:"
    ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep "$VNC_USER" | head -1
    echo ""
    
    # Verificar que NO tiene -localhost
    if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "localhost"; then
        echo "   ADVERTENCIA: VNC todavía tiene -localhost activo"
    else
        echo "   VNC configurado para acceso directo (sin -localhost)"
    fi
    
    if ss -tlnp 2>/dev/null | grep -q ":$VNC_PORT " || netstat -tlnp 2>/dev/null | grep -q ":$VNC_PORT "; then
        echo "   Puerto $VNC_PORT está escuchando"
        ss -tlnp 2>/dev/null | grep ":$VNC_PORT " || netstat -tlnp 2>/dev/null | grep ":$VNC_PORT "
        echo ""
        echo "========================================"
        echo "  CONFIGURACION COMPLETA"
        echo "========================================"
        echo ""
        echo "VNC configurado para acceso directo."
        echo ""
        echo "Para conectarte:"
        echo "  1. Abre tu cliente VNC"
        echo "  2. Conectate directamente a: 31.97.54.148:2"
        echo "     (o 31.97.54.148:5902 dependiendo del cliente)"
        echo "  3. Contrasena: cosigein2025?"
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

