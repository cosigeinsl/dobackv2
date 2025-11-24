#!/bin/bash
# Script para iniciar DobackSoft en producción
# Ubicación: /home/doback/Desktop/iniciar-dobacksoft.sh

echo "========================================"
echo "  DOBACKSOFT - INICIO EN PRODUCCIÓN"
echo "========================================"
echo ""

# Colores para output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Verificar que estamos como root o con sudo
if [ "$EUID" -ne 0 ]; then 
    echo -e "${YELLOW}⚠️ Necesitas permisos de root. Ejecutando con sudo...${NC}"
    exec sudo bash "$0" "$@"
    exit $?
fi

# Directorio del proyecto
PROJECT_DIR="/root/dobacksoft"
BACKEND_DIR="$PROJECT_DIR/backend"

echo "1. Verificando directorio del proyecto..."
if [ ! -d "$PROJECT_DIR" ]; then
    echo -e "${RED}❌ Error: No se encontró el directorio $PROJECT_DIR${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Directorio encontrado${NC}"
echo ""

# 2. Actualizar código automáticamente (sin preguntar)
echo "2. Actualizando código desde GitHub..."
cd "$PROJECT_DIR"
if git pull origin main > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Código actualizado${NC}"
else
    echo "   ⚠️ No se pudo actualizar (puede ser normal si no hay cambios)"
fi
echo ""

# 3. Detener servicios existentes (reinicio completo)
echo "3. Deteniendo servicios existentes..."
cd "$BACKEND_DIR"

# Verificar si PM2 está instalado
if ! command -v pm2 &> /dev/null; then
    echo -e "${RED}❌ PM2 no está instalado${NC}"
    exit 1
fi

# Detener backend si está corriendo
pm2_status=$(pm2 list | grep dobacksoft-backend | awk '{print $10}' 2>/dev/null || echo "stopped")

if [ "$pm2_status" == "online" ] || [ "$pm2_status" == "restarting" ]; then
    echo -e "${YELLOW}⚠️ Backend está corriendo. Deteniendo...${NC}"
    pm2 stop dobacksoft-backend 2>/dev/null || true
    pm2 delete dobacksoft-backend 2>/dev/null || true
    sleep 2
    echo -e "${GREEN}✅ Backend detenido${NC}"
else
    echo "   Backend no estaba corriendo"
fi
echo ""

# 4. Iniciar backend con PM2
echo "4. Iniciando backend (PM2)..."
cd "$BACKEND_DIR"

# Verificar que existe el archivo de inicio
if [ ! -f "$BACKEND_DIR/src/index.ts" ]; then
    echo -e "${RED}❌ Error: No se encontró src/index.ts${NC}"
    exit 1
fi

# Iniciar backend con PM2
pm2 start ts-node --name dobacksoft-backend -- --transpile-only src/index.ts
pm2 save

echo -e "${GREEN}✅ Backend iniciado${NC}"
sleep 3
echo ""

# 5. Reiniciar Apache2
echo "5. Reiniciando Apache2..."
if systemctl is-active --quiet apache2; then
    echo "   Apache2 está corriendo. Reiniciando..."
    systemctl restart apache2
else
    echo "   Apache2 no está corriendo. Iniciando..."
    systemctl start apache2
fi

sleep 2
if systemctl is-active --quiet apache2; then
    echo -e "${GREEN}✅ Apache2 reiniciado${NC}"
else
    echo -e "${RED}❌ Error al reiniciar Apache2${NC}"
    systemctl status apache2 --no-pager | head -10
fi
echo ""

# 6. Verificar frontend
echo "6. Verificando frontend..."
if [ -f "/var/www/html/index.html" ]; then
    echo -e "${GREEN}✅ Frontend encontrado en /var/www/html${NC}"
else
    echo -e "${YELLOW}⚠️ Frontend no encontrado. Copiando desde dist/...${NC}"
    if [ -d "$PROJECT_DIR/frontend/dist" ]; then
        sudo cp -r "$PROJECT_DIR/frontend/dist"/* /var/www/html/
        echo -e "${GREEN}✅ Frontend copiado${NC}"
    else
        echo -e "${RED}❌ Error: No se encontró frontend/dist${NC}"
    fi
fi
echo ""

# 7. Verificar health checks
echo "7. Verificando servicios..."
sleep 2

# Backend health check
if curl -s http://localhost:9998/health > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Backend responde en localhost:9998${NC}"
else
    echo -e "${RED}❌ Backend NO responde${NC}"
fi

# Frontend health check
if curl -s http://localhost/ > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Frontend responde en localhost${NC}"
else
    echo -e "${RED}❌ Frontend NO responde${NC}"
fi
echo ""

# 8. Mostrar estado final
echo "========================================"
echo -e "${GREEN}  SISTEMA REINICIADO${NC}"
echo "========================================"
echo ""
echo "📊 Estado de servicios:"
pm2 list | grep dobacksoft-backend || echo "   Backend: No encontrado en PM2"
echo ""
systemctl status apache2 --no-pager | head -3
echo ""
echo "🌐 URLs de acceso:"
echo "   Frontend: http://31.97.54.148"
echo "   Backend API: http://31.97.54.148/api"
echo "   Health Check: http://31.97.54.148/health"
echo ""
echo "📋 Comandos útiles:"
echo "   Ver logs backend: pm2 logs dobacksoft-backend"
echo "   Reiniciar backend: pm2 restart dobacksoft-backend"
echo "   Estado Apache2: systemctl status apache2"
echo ""

# 9. Abrir terminales para monitorear logs
echo "9. Abriendo terminales para monitorear logs..."
echo ""

# Detectar el emulador de terminal disponible
TERMINAL_CMD=""
if command -v gnome-terminal &> /dev/null; then
    TERMINAL_CMD="gnome-terminal"
elif command -v xterm &> /dev/null; then
    TERMINAL_CMD="xterm"
elif command -v x-terminal-emulator &> /dev/null; then
    TERMINAL_CMD="x-terminal-emulator"
fi

if [ -n "$TERMINAL_CMD" ]; then
    # Terminal 1: Logs del Backend (PM2)
    echo "   Abriendo terminal para logs del Backend..."
    if [ "$TERMINAL_CMD" == "gnome-terminal" ]; then
        gnome-terminal --title="DobackSoft - Backend Logs" -- bash -c "echo '========================================'; echo '  DOBACKSOFT BACKEND - LOGS'; echo '========================================'; echo ''; echo 'Puerto: http://localhost:9998'; echo 'Health: http://localhost:9998/health'; echo ''; echo 'Presiona Ctrl+C para cerrar'; echo ''; pm2 logs dobacksoft-backend --lines 50; exec bash" 2>/dev/null &
    elif [ "$TERMINAL_CMD" == "xterm" ]; then
        xterm -title "DobackSoft - Backend Logs" -e bash -c "echo '========================================'; echo '  DOBACKSOFT BACKEND - LOGS'; echo '========================================'; echo ''; echo 'Puerto: http://localhost:9998'; echo 'Health: http://localhost:9998/health'; echo ''; echo 'Presiona Ctrl+C para cerrar'; echo ''; pm2 logs dobacksoft-backend --lines 50; exec bash" 2>/dev/null &
    else
        $TERMINAL_CMD -e bash -c "echo '========================================'; echo '  DOBACKSOFT BACKEND - LOGS'; echo '========================================'; echo ''; echo 'Puerto: http://localhost:9998'; echo 'Health: http://localhost:9998/health'; echo ''; echo 'Presiona Ctrl+C para cerrar'; echo ''; pm2 logs dobacksoft-backend --lines 50; exec bash" 2>/dev/null &
    fi
    
    sleep 1
    
    # Terminal 2: Logs del Frontend/Apache2
    echo "   Abriendo terminal para logs del Frontend/Apache2..."
    if [ "$TERMINAL_CMD" == "gnome-terminal" ]; then
        gnome-terminal --title="DobackSoft - Frontend/Apache2 Logs" -- bash -c "echo '========================================'; echo '  DOBACKSOFT FRONTEND/APACHE2 - LOGS'; echo '========================================'; echo ''; echo 'URL: http://31.97.54.148'; echo 'Logs de Apache2:'; echo ''; echo 'Presiona Ctrl+C para cerrar'; echo ''; tail -f /var/log/apache2/dobacksoft_access.log /var/log/apache2/dobacksoft_error.log 2>/dev/null || tail -f /var/log/apache2/access.log /var/log/apache2/error.log 2>/dev/null || echo 'No se pudieron leer los logs de Apache2'; exec bash" 2>/dev/null &
    elif [ "$TERMINAL_CMD" == "xterm" ]; then
        xterm -title "DobackSoft - Frontend/Apache2 Logs" -e bash -c "echo '========================================'; echo '  DOBACKSOFT FRONTEND/APACHE2 - LOGS'; echo '========================================'; echo ''; echo 'URL: http://31.97.54.148'; echo 'Logs de Apache2:'; echo ''; echo 'Presiona Ctrl+C para cerrar'; echo ''; tail -f /var/log/apache2/dobacksoft_access.log /var/log/apache2/dobacksoft_error.log 2>/dev/null || tail -f /var/log/apache2/access.log /var/log/apache2/error.log 2>/dev/null || echo 'No se pudieron leer los logs de Apache2'; exec bash" 2>/dev/null &
    else
        $TERMINAL_CMD -e bash -c "echo '========================================'; echo '  DOBACKSOFT FRONTEND/APACHE2 - LOGS'; echo '========================================'; echo ''; echo 'URL: http://31.97.54.148'; echo 'Logs de Apache2:'; echo ''; echo 'Presiona Ctrl+C para cerrar'; echo ''; tail -f /var/log/apache2/dobacksoft_access.log /var/log/apache2/dobacksoft_error.log 2>/dev/null || tail -f /var/log/apache2/access.log /var/log/apache2/error.log 2>/dev/null || echo 'No se pudieron leer los logs de Apache2'; exec bash" 2>/dev/null &
    fi
    
    echo -e "${GREEN}✅ Terminales abiertas${NC}"
    echo ""
    echo "   Terminal 1: Logs del Backend (PM2)"
    echo "   Terminal 2: Logs del Frontend/Apache2"
    echo ""
else
    echo -e "${YELLOW}⚠️ No se encontró emulador de terminal (gnome-terminal, xterm, etc.)${NC}"
    echo "   Los logs están disponibles con:"
    echo "   - Backend: pm2 logs dobacksoft-backend"
    echo "   - Apache2: tail -f /var/log/apache2/dobacksoft_access.log"
    echo ""
fi

echo "✅ Proceso completado. La ventana se cerrará en 5 segundos..."
sleep 5
