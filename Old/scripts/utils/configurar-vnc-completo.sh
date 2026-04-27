#!/bin/bash
# Script para configurar VNC completo en Ubuntu siguiendo las mejores prácticas
# Basado en la guía de DigitalOcean para Ubuntu 20.04

VNC_USER="doback"
VNC_PASSWORD="cosigein2025?"
VNC_DISPLAY=":2"
VNC_GEOMETRY="1366x768"
VNC_DEPTH="24"

echo "========================================"
echo "  CONFIGURACIÓN COMPLETA DE VNC"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "⚠️ Este script debe ejecutarse como root"
    exit 1
fi

# 1. Verificar que XFCE está instalado
echo "1. Verificando instalación de XFCE..."
if ! dpkg -l | grep -q xfce4; then
    echo "   Instalando XFCE4..."
    apt update
    apt install -y xfce4 xfce4-goodies
else
    echo "   ✅ XFCE4 ya está instalado"
fi
echo ""

# 2. Verificar que TigerVNC está instalado
echo "2. Verificando instalación de TigerVNC..."
if ! command -v vncserver &> /dev/null; then
    echo "   Instalando TigerVNC..."
    apt install -y tigervnc-standalone-server tigervnc-common
else
    echo "   ✅ TigerVNC ya está instalado"
fi
echo ""

# 3. Crear directorio .vnc para el usuario
echo "3. Configurando directorio .vnc para $VNC_USER..."
su - "$VNC_USER" -c "mkdir -p ~/.vnc"
echo "   ✅ Directorio ~/.vnc creado"
echo ""

# 4. Establecer contraseña VNC
echo "4. Estableciendo contraseña VNC..."
su - "$VNC_USER" -c "printf '%s\n%s\n' '$VNC_PASSWORD' '$VNC_PASSWORD' | vncpasswd"
su - "$VNC_USER" -c "chmod 600 ~/.vnc/passwd"
echo "   ✅ Contraseña VNC establecida"
echo ""

# 5. Detener cualquier sesión VNC existente
echo "5. Deteniendo sesiones VNC existentes..."
su - "$VNC_USER" -c "vncserver -kill $VNC_DISPLAY 2>/dev/null || true"
sleep 2
echo "   ✅ Sesiones anteriores detenidas"
echo ""

# 6. Crear archivo xstartup para XFCE
echo "6. Creando archivo xstartup para XFCE..."
su - "$VNC_USER" -c "
cat > ~/.vnc/xstartup << 'EOF'
#!/bin/bash
unset SESSION_MANAGER
unset DBUS_SESSION_BUS_ADDRESS
[ -x /etc/vnc/xstartup ] && exec /etc/vnc/xstartup
[ -r \$HOME/.Xresources ] && xrdb \$HOME/.Xresources
x-window-manager &
startxfce4 &
EOF
"
su - "$VNC_USER" -c "chmod +x ~/.vnc/xstartup"
echo "   ✅ Archivo xstartup creado"
echo ""

# 7. Crear servicio systemd para VNC
echo "7. Creando servicio systemd para VNC..."
cat > /etc/systemd/system/vncserver@.service << EOF
[Unit]
Description=Start TigerVNC server at startup
After=syslog.target network.target

[Service]
Type=forking
User=$VNC_USER
Group=$VNC_USER
WorkingDirectory=/home/$VNC_USER

Environment="USER=$VNC_USER"
Environment="HOME=/home/$VNC_USER"
PIDFile=/home/$VNC_USER/.vnc/%H:%i.pid
ExecStartPre=/bin/sh -c '/usr/bin/vncserver -kill :%i > /dev/null 2>&1 || :'
ExecStart=/bin/su - $VNC_USER -c "/usr/bin/vncserver -depth $VNC_DEPTH -geometry $VNC_GEOMETRY -localhost :%i"
ExecStop=/bin/sh -c '/usr/bin/vncserver -kill :%i > /dev/null 2>&1 || :'

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
echo "   ✅ Servicio systemd creado"
echo ""

# 8. Habilitar y iniciar el servicio VNC
echo "8. Habilitando servicio VNC para display $VNC_DISPLAY..."
SERVICE_NAME="vncserver@${VNC_DISPLAY#:}.service"
systemctl enable "$SERVICE_NAME"
systemctl start "$SERVICE_NAME"
echo "   ✅ Servicio VNC iniciado"
echo ""

# 9. Verificar estado del servicio
echo "9. Verificando estado del servicio..."
if systemctl is-active --quiet "$SERVICE_NAME"; then
    echo "   ✅ Servicio VNC está corriendo"
    systemctl status "$SERVICE_NAME" --no-pager -l | head -10
else
    echo "   ⚠️ El servicio VNC no está corriendo. Revisa los logs:"
    echo "      journalctl -u $SERVICE_NAME -n 50"
fi
echo ""

# 10. Verificar procesos VNC
echo "10. Verificando procesos VNC..."
VNC_PROCESSES=$(ps aux | grep -E "[X]tigervnc|vncserver" | grep "$VNC_USER" | wc -l)
if [ "$VNC_PROCESSES" -gt 0 ]; then
    echo "   ✅ Procesos VNC encontrados: $VNC_PROCESSES"
    ps aux | grep -E "[X]tigervnc|vncserver" | grep "$VNC_USER" | head -3
else
    echo "   ⚠️ No se encontraron procesos VNC activos"
fi
echo ""

# 11. Verificar puertos
echo "11. Verificando puertos VNC..."
VNC_PORT=$((5900 + ${VNC_DISPLAY#:}))
if netstat -tlnp 2>/dev/null | grep -q ":$VNC_PORT " || ss -tlnp 2>/dev/null | grep -q ":$VNC_PORT "; then
    echo "   ✅ Puerto $VNC_PORT está escuchando (localhost)"
else
    echo "   ⚠️ Puerto $VNC_PORT no está escuchando"
fi
echo ""

echo "========================================"
echo "  CONFIGURACIÓN COMPLETA"
echo "========================================"
echo ""
echo "📋 Información de conexión:"
echo "   Usuario: $VNC_USER"
echo "   Display: $VNC_DISPLAY"
echo "   Puerto: $VNC_PORT (5900 + ${VNC_DISPLAY#:})"
echo "   Contraseña: $VNC_PASSWORD"
echo ""
echo "🔒 IMPORTANTE: VNC está configurado con -localhost"
echo "   Para conectarte, DEBES usar un túnel SSH:"
echo ""
echo "   Desde Windows (PowerShell):"
echo "   ssh -L 59000:localhost:$VNC_PORT $VNC_USER@31.97.54.148"
echo ""
echo "   Luego conecta tu cliente VNC a: localhost:59000"
echo ""
echo "📝 Comandos útiles:"
echo "   Ver estado: systemctl status $SERVICE_NAME"
echo "   Ver logs: journalctl -u $SERVICE_NAME -f"
echo "   Reiniciar: systemctl restart $SERVICE_NAME"
echo "   Detener: systemctl stop $SERVICE_NAME"
echo ""

