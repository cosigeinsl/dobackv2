#!/bin/bash
# Script para diagnosticar por qué VNC se cierra automáticamente

VNC_USER="doback"
VNC_DISPLAY=":2"

echo "========================================"
echo "  DIAGNOSTICO: VNC SE CIERRA"
echo "========================================"
echo ""

# 1. Verificar si VNC está corriendo
echo "1. Verificando si VNC está corriendo..."
if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
    echo "   VNC está corriendo:"
    ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep "$VNC_USER"
    VNC_PID=$(ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep "$VNC_USER" | awk '{print $2}')
    echo "   PID: $VNC_PID"
else
    echo "   VNC NO está corriendo"
fi
echo ""

# 2. Verificar logs recientes
echo "2. Revisando logs recientes..."
LOG_FILE=$(ls -t /home/$VNC_USER/.vnc/*${VNC_DISPLAY}.log 2>/dev/null | head -1)
if [ -f "$LOG_FILE" ]; then
    echo "   Archivo de log: $LOG_FILE"
    echo "   Últimas 50 líneas:"
    tail -50 "$LOG_FILE"
else
    echo "   No se encontró archivo de log"
fi
echo ""

# 3. Verificar xstartup
echo "3. Verificando archivo xstartup..."
if [ -f "/home/$VNC_USER/.vnc/xstartup" ]; then
    echo "   Archivo xstartup existe"
    echo "   Contenido:"
    cat /home/$VNC_USER/.vnc/xstartup
    echo ""
    echo "   Verificando si tiene 'wait' al final..."
    if tail -1 /home/$VNC_USER/.vnc/xstartup | grep -q "wait"; then
        echo "   ✅ Tiene 'wait' al final (correcto)"
    else
        echo "   ⚠️ NO tiene 'wait' al final (puede causar cierre)"
    fi
else
    echo "   ERROR: Archivo xstartup no existe"
fi
echo ""

# 4. Verificar procesos relacionados
echo "4. Verificando procesos relacionados..."
ps aux | grep -E "(xfce|Xorg|Xvnc)" | grep -v grep
echo ""

# 5. Verificar memoria y recursos
echo "5. Verificando recursos del sistema..."
free -h
echo ""
df -h / | tail -1
echo ""

# 6. Verificar si hay algún servicio systemd que lo esté matando
echo "6. Verificando servicios systemd relacionados..."
systemctl list-units | grep vnc || echo "   No hay servicios systemd de VNC"
echo ""

# 7. Verificar cron jobs
echo "7. Verificando cron jobs..."
su - $VNC_USER -c "crontab -l 2>/dev/null" || echo "   No hay cron jobs"
echo ""

# 8. Verificar si hay algún script que lo esté matando
echo "8. Verificando scripts de inicio..."
if [ -f "/home/$VNC_USER/iniciar-vnc.sh" ]; then
    echo "   Script de inicio encontrado:"
    cat /home/$VNC_USER/iniciar-vnc.sh
fi
echo ""

echo "========================================"
echo "  RECOMENDACIONES"
echo "========================================"
echo ""
echo "Si VNC se cierra automáticamente:"
echo "1. Verifica que xstartup termine con 'wait'"
echo "2. Verifica los logs arriba para ver el error exacto"
echo "3. Verifica que no haya falta de memoria"
echo "4. Reinicia VNC manualmente:"
echo "   su - doback -c 'vncserver -kill :2 && vncserver :2 -geometry 1366x768 -depth 24 -IdleTimeout 0 -MaxIdleTime 0 -localhost=no'"
echo ""

