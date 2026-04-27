#!/bin/bash
# Script para diagnosticar y corregir problemas de VNC

VNC_USER="doback"
VNC_DISPLAY=":2"

echo "========================================"
echo "  DIAGNOSTICO Y CORRECCION DE VNC"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Verificar logs del servicio
echo "1. Verificando logs del servicio VNC..."
journalctl -u vncserver@2.service -n 50 --no-pager
echo ""

# 2. Verificar archivo xstartup
echo "2. Verificando archivo xstartup..."
if [ -f "/home/$VNC_USER/.vnc/xstartup" ]; then
    echo "   Archivo xstartup existe"
    ls -la /home/$VNC_USER/.vnc/xstartup
    echo ""
    echo "   Contenido:"
    cat /home/$VNC_USER/.vnc/xstartup
else
    echo "   ERROR: Archivo xstartup no existe"
fi
echo ""

# 3. Verificar permisos
echo "3. Verificando permisos..."
ls -la /home/$VNC_USER/.vnc/
echo ""

# 4. Intentar iniciar manualmente
echo "4. Intentando iniciar VNC manualmente..."
su - "$VNC_USER" -c "vncserver -kill $VNC_DISPLAY 2>/dev/null || true"
sleep 2
su - "$VNC_USER" -c "vncserver $VNC_DISPLAY -geometry 1366x768 -depth 24 -localhost"
sleep 3

# 5. Verificar si está corriendo
echo ""
echo "5. Verificando si VNC está corriendo..."
if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
    echo "   VNC está corriendo manualmente"
    ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep "$VNC_USER"
else
    echo "   ERROR: VNC no está corriendo"
fi
echo ""

# 6. Verificar puerto
echo "6. Verificando puerto..."
VNC_PORT=$((5900 + ${VNC_DISPLAY#:}))
if ss -tlnp 2>/dev/null | grep -q ":$VNC_PORT " || netstat -tlnp 2>/dev/null | grep -q ":$VNC_PORT "; then
    echo "   Puerto $VNC_PORT está escuchando"
    ss -tlnp 2>/dev/null | grep ":$VNC_PORT " || netstat -tlnp 2>/dev/null | grep ":$VNC_PORT "
else
    echo "   ERROR: Puerto $VNC_PORT no está escuchando"
fi
echo ""

echo "========================================"
echo "  RECOMENDACIONES"
echo "========================================"
echo ""
echo "Si VNC funciona manualmente pero no como servicio:"
echo "  1. El servicio systemd puede tener problemas de permisos"
echo "  2. Usa: su - doback -c 'vncserver :2 -geometry 1366x768 -depth 24 -localhost'"
echo ""
echo "Si VNC no funciona en absoluto:"
echo "  1. Verifica los logs: journalctl -u vncserver@2.service -f"
echo "  2. Verifica permisos: ls -la /home/doback/.vnc/"
echo "  3. Recrea xstartup si es necesario"
echo ""

