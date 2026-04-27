#!/bin/bash
# Script para monitorear VNC y reiniciarlo si se cierra
# Ejecutar en segundo plano: nohup bash /root/monitorear-vnc.sh &

VNC_USER="doback"
VNC_DISPLAY=":2"
CHECK_INTERVAL=30  # Verificar cada 30 segundos

echo "========================================"
echo "  MONITOR VNC - REINICIO AUTOMATICO"
echo "========================================"
echo ""
echo "Monitoreando VNC cada $CHECK_INTERVAL segundos..."
echo "Presiona Ctrl+C para detener"
echo ""

while true; do
    # Verificar si VNC está corriendo
    if ! ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
        echo "$(date): VNC NO está corriendo, reiniciando..."
        
        # Reiniciar VNC
        su - "$VNC_USER" -c "vncserver -kill $VNC_DISPLAY 2>/dev/null || true"
        sleep 2
        su - "$VNC_USER" -c "vncserver $VNC_DISPLAY -geometry 1366x768 -depth 24 -IdleTimeout 0 -MaxIdleTime 0 -localhost=no 2>&1" | tee -a /tmp/vnc-monitor.log
        
        sleep 3
        
        # Verificar que se reinició correctamente
        if ps aux | grep -E "[X]tigervnc.*$VNC_DISPLAY" | grep -q "$VNC_USER"; then
            echo "$(date): VNC reiniciado correctamente"
        else
            echo "$(date): ERROR: VNC no se pudo reiniciar"
        fi
    else
        echo "$(date): VNC está corriendo correctamente"
    fi
    
    sleep $CHECK_INTERVAL
done

