#!/bin/bash
# Script para configurar VNC como servicio systemd (inicio automático)
# Ejecutar una sola vez para configurar el inicio automático

VNC_USER="doback"
VNC_DISPLAY=":2"
VNC_GEOMETRY="1366x768"
VNC_DEPTH="24"

echo "========================================"
echo "  CONFIGURAR VNC AUTO-INICIO"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Crear servicio systemd
echo "1. Creando servicio systemd..."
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
ExecStart=/usr/bin/vncserver -depth $VNC_DEPTH -geometry $VNC_GEOMETRY -localhost :%i
ExecStop=/bin/sh -c '/usr/bin/vncserver -kill :%i > /dev/null 2>&1 || :'
TimeoutStartSec=120
Restart=on-failure
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
echo "   Servicio systemd creado"
echo ""

# 2. Habilitar servicio
echo "2. Habilitando servicio para auto-inicio..."
SERVICE_NAME="vncserver@${VNC_DISPLAY#:}.service"
systemctl enable "$SERVICE_NAME"
echo "   Servicio habilitado"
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
    echo "3. Archivo xstartup ya existe"
fi
echo ""

# 4. Iniciar servicio
echo "4. Iniciando servicio VNC..."
systemctl start "$SERVICE_NAME"
sleep 3

# 5. Verificar estado
echo "5. Verificando estado del servicio..."
if systemctl is-active --quiet "$SERVICE_NAME"; then
    echo "   Servicio VNC está activo"
    systemctl status "$SERVICE_NAME" --no-pager -l | head -10
    echo ""
    echo "========================================"
    echo "  CONFIGURACION COMPLETA"
    echo "========================================"
    echo ""
    echo "VNC se iniciara automaticamente al reiniciar el servidor."
    echo ""
    echo "Comandos utiles:"
    echo "  Ver estado: systemctl status $SERVICE_NAME"
    echo "  Ver logs: journalctl -u $SERVICE_NAME -f"
    echo "  Reiniciar: systemctl restart $SERVICE_NAME"
    echo "  Detener: systemctl stop $SERVICE_NAME"
else
    echo "   ERROR: Servicio VNC NO está activo"
    echo ""
    echo "   Revisando logs..."
    journalctl -u "$SERVICE_NAME" -n 20 --no-pager
fi
echo ""

