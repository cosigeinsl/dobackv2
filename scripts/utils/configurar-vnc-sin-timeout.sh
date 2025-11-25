#!/bin/bash
# Script para configurar VNC sin timeout de desconexión

VNC_USER="doback"
VNC_DISPLAY=":2"

echo "========================================"
echo "  CONFIGURAR VNC SIN TIMEOUT"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Detener VNC si está corriendo
echo "1. Deteniendo VNC..."
su - "$VNC_USER" -c "vncserver -kill $VNC_DISPLAY 2>/dev/null || true"
sleep 2
echo "   VNC detenido"
echo ""

# 2. Crear archivo de configuración VNC
echo "2. Configurando VNC sin timeout..."
VNC_CONFIG_DIR="/home/$VNC_USER/.vnc"
mkdir -p "$VNC_CONFIG_DIR"

# Crear archivo de configuración para evitar timeout
cat > "$VNC_CONFIG_DIR/config" << 'EOF'
# Configuración VNC para evitar desconexión por timeout
# No cerrar conexiones por inactividad
IdleTimeout=0
MaxIdleTime=0
EOF

chown doback:doback "$VNC_CONFIG_DIR/config"
chmod 644 "$VNC_CONFIG_DIR/config"
echo "   Archivo de configuración creado: $VNC_CONFIG_DIR/config"
echo ""

# 3. Modificar xstartup para mantener sesión activa
echo "3. Verificando archivo xstartup..."
if [ -f "/home/$VNC_USER/.vnc/xstartup" ]; then
    # Agregar configuración para mantener sesión activa si no existe
    if ! grep -q "xset s off" /home/$VNC_USER/.vnc/xstartup; then
        sed -i '/xsetroot -solid grey/a xset s off\nxset -dpms\nxset s noblank' /home/$VNC_USER/.vnc/xstartup
        echo "   Configuración de screensaver deshabilitada en xstartup"
    else
        echo "   Configuración ya existe en xstartup"
    fi
else
    echo "   ADVERTENCIA: Archivo xstartup no existe"
fi
echo ""

# 4. Iniciar VNC con configuración sin timeout
echo "4. Iniciando VNC con configuración sin timeout..."
su - "$VNC_USER" -c "vncserver $VNC_DISPLAY -geometry 1366x768 -depth 24 -localhost -IdleTimeout 0 -MaxIdleTime 0 2>&1"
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
        echo "  CONFIGURACION COMPLETA"
        echo "========================================"
        echo ""
        echo "VNC configurado sin timeout de desconexión."
        echo ""
        echo "Para conectarte desde Windows:"
        echo "  1. Ejecuta: .\conectar-vnc-persistente.ps1"
        echo "  2. Abre tu cliente VNC y conectate a: localhost:59000"
        echo "  3. Contrasena: cosigein2025?"
        echo ""
        echo "La conexion se mantendra activa incluso sin actividad."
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

