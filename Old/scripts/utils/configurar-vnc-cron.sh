#!/bin/bash
# Configurar VNC para iniciar automáticamente usando cron
# Más simple y confiable que systemd para VNC

VNC_USER="doback"

echo "========================================"
echo "  CONFIGURAR VNC AUTO-INICIO (CRON)"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Crear script de inicio
echo "1. Creando script de inicio..."
cat > /home/$VNC_USER/iniciar-vnc.sh << 'EOF'
#!/bin/bash
# Script para iniciar VNC al arrancar (sin timeout)
sleep 10
export USER=doback
export HOME=/home/doback
cd /home/doback

# Configurar screensaver deshabilitado en xstartup
if [ -f ~/.vnc/xstartup ]; then
    if ! grep -q "xset s off" ~/.vnc/xstartup; then
        sed -i '/xsetroot -solid grey/a xset s off\nxset -dpms\nxset s noblank' ~/.vnc/xstartup
    fi
fi

vncserver -kill :2 2>/dev/null || true
sleep 2
# Iniciar VNC sin timeout y con acceso directo (sin -localhost)
vncserver :2 -geometry 1366x768 -depth 24 -IdleTimeout 0 -MaxIdleTime 0 -localhost no > /tmp/vnc-startup.log 2>&1
EOF

chmod +x /home/$VNC_USER/iniciar-vnc.sh
chown doback:doback /home/$VNC_USER/iniciar-vnc.sh
echo "   Script creado: /home/$VNC_USER/iniciar-vnc.sh"
echo ""

# 2. Configurar cron para el usuario doback
echo "2. Configurando cron para auto-inicio..."
# Eliminar entrada existente si existe
su - $VNC_USER -c "crontab -l 2>/dev/null | grep -v iniciar-vnc.sh | crontab -" 2>/dev/null || true

# Agregar nueva entrada
su - $VNC_USER -c "(crontab -l 2>/dev/null; echo '@reboot /home/doback/iniciar-vnc.sh') | crontab -"
echo "   Cron configurado"
echo ""

# 3. Verificar configuración
echo "3. Verificando configuración cron..."
su - $VNC_USER -c "crontab -l"
echo ""

# 4. Probar el script manualmente
echo "4. Probando inicio de VNC..."
su - $VNC_USER -c "bash /home/doback/iniciar-vnc.sh"
sleep 5

# 5. Verificar que está corriendo
echo "5. Verificando estado..."
if ps aux | grep -E "[X]tigervnc.*:2" | grep -q "$VNC_USER"; then
    echo "   VNC está corriendo correctamente"
    ps aux | grep -E "[X]tigervnc.*:2" | grep "$VNC_USER" | head -1
    echo ""
    echo "========================================"
    echo "  CONFIGURACION COMPLETA"
    echo "========================================"
    echo ""
    echo "VNC se iniciara automaticamente al reiniciar el servidor."
    echo ""
    echo "Para iniciar manualmente:"
    echo "  su - doback -c 'bash /home/doback/iniciar-vnc.sh'"
    echo ""
    echo "Para ver logs:"
    echo "  cat /tmp/vnc-startup.log"
else
    echo "   ERROR: VNC NO está corriendo"
    echo ""
    echo "   Revisando logs..."
    cat /tmp/vnc-startup.log 2>/dev/null || echo "No hay logs disponibles"
fi
echo ""

