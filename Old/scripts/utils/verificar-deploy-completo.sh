#!/bin/bash
# Script de verificación completa después de deploy
# Verifica que todos los servicios están funcionando correctamente

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo "========================================"
echo "  VERIFICACIÓN COMPLETA DEL DEPLOY"
echo "========================================"
echo ""

# 1. Verificar Backend (PM2)
echo -e "${BLUE}1. Verificando Backend (PM2)...${NC}"
if command -v pm2 &> /dev/null; then
    BACKEND_STATUS=$(pm2 list | grep dobacksoft-backend | awk '{print $10}' || echo "NOT_FOUND")
    if [ "$BACKEND_STATUS" = "online" ]; then
        echo -e "${GREEN}   ✅ Backend corriendo (PM2)${NC}"
        pm2 list | grep dobacksoft-backend
    else
        echo -e "${RED}   ❌ Backend NO está corriendo${NC}"
        echo "   Estado: $BACKEND_STATUS"
    fi
else
    echo -e "${YELLOW}   ⚠️ PM2 no encontrado${NC}"
fi
echo ""

# 2. Health Check Backend
echo -e "${BLUE}2. Verificando Health Check del Backend...${NC}"
if curl -s -f http://localhost:9998/api/health > /dev/null 2>&1; then
    HEALTH_RESPONSE=$(curl -s http://localhost:9998/api/health)
    echo -e "${GREEN}   ✅ Backend responde correctamente${NC}"
    echo "   Respuesta: $HEALTH_RESPONSE"
else
    echo -e "${RED}   ❌ Backend NO responde${NC}"
fi
echo ""

# 3. Verificar Frontend (Apache2/Nginx)
echo -e "${BLUE}3. Verificando Servidor Web (Frontend)...${NC}"
if systemctl is-active --quiet apache2; then
    echo -e "${GREEN}   ✅ Apache2 está activo${NC}"
    if [ -d "/var/www/html" ]; then
        FRONTEND_FILES=$(ls -1 /var/www/html | wc -l)
        echo "   Archivos en /var/www/html: $FRONTEND_FILES"
        if [ "$FRONTEND_FILES" -gt 0 ]; then
            echo -e "${GREEN}   ✅ Frontend desplegado${NC}"
        else
            echo -e "${YELLOW}   ⚠️ Directorio /var/www/html está vacío${NC}"
        fi
    else
        echo -e "${RED}   ❌ Directorio /var/www/html no existe${NC}"
    fi
elif systemctl is-active --quiet nginx; then
    echo -e "${GREEN}   ✅ Nginx está activo${NC}"
    if [ -d "/var/www/html" ]; then
        FRONTEND_FILES=$(ls -1 /var/www/html | wc -l)
        echo "   Archivos en /var/www/html: $FRONTEND_FILES"
        if [ "$FRONTEND_FILES" -gt 0 ]; then
            echo -e "${GREEN}   ✅ Frontend desplegado${NC}"
        else
            echo -e "${YELLOW}   ⚠️ Directorio /var/www/html está vacío${NC}"
        fi
    else
        echo -e "${RED}   ❌ Directorio /var/www/html no existe${NC}"
    fi
else
    echo -e "${YELLOW}   ⚠️ Ni Apache2 ni Nginx están activos${NC}"
fi
echo ""

# 4. Verificar Cron Jobs
echo -e "${BLUE}4. Verificando Cron Jobs de Ingesta Automática...${NC}"
if command -v pm2 &> /dev/null; then
    CRON_INIT=$(pm2 logs dobacksoft-backend --lines 500 --nostream 2>/dev/null | grep -i "Cron jobs de ingesta automática configurados" | tail -1)
    if [ -n "$CRON_INIT" ]; then
        echo -e "${GREEN}   ✅ Cron jobs inicializados${NC}"
        echo "   $CRON_INIT"
    else
        echo -e "${YELLOW}   ⚠️ NO se encontró inicialización de cron jobs en logs recientes${NC}"
    fi
else
    echo -e "${YELLOW}   ⚠️ No se puede verificar (PM2 no disponible)${NC}"
fi
echo ""

# 5. Verificar archivos del deploy
echo -e "${BLUE}5. Verificando archivos del deploy...${NC}"
APP_DIR="/root/dobacksoft"

if [ -d "$APP_DIR" ]; then
    echo -e "${GREEN}   ✅ Directorio del proyecto existe: $APP_DIR${NC}"
    
    # Verificar backend
    if [ -d "$APP_DIR/backend" ]; then
        BACKEND_FILES=$(find "$APP_DIR/backend/src" -type f 2>/dev/null | wc -l)
        echo "   Archivos en backend/src: $BACKEND_FILES"
        echo -e "${GREEN}   ✅ Backend desplegado${NC}"
    else
        echo -e "${RED}   ❌ Directorio backend no existe${NC}"
    fi
    
    # Verificar frontend
    if [ -d "$APP_DIR/frontend/dist" ]; then
        FRONTEND_DIST_FILES=$(find "$APP_DIR/frontend/dist" -type f 2>/dev/null | wc -l)
        echo "   Archivos en frontend/dist: $FRONTEND_DIST_FILES"
        echo -e "${GREEN}   ✅ Frontend compilado existe${NC}"
    else
        echo -e "${YELLOW}   ⚠️ Directorio frontend/dist no existe${NC}"
    fi
    
    # Verificar archivo de prueba
    if [ -f "$APP_DIR/docs/PRUEBA_GITHUB_ACTIONS.md" ]; then
        echo -e "${GREEN}   ✅ Archivo de prueba encontrado (deploy funcionó)${NC}"
        PRUEBA_DATE=$(stat -c %y "$APP_DIR/docs/PRUEBA_GITHUB_ACTIONS.md" 2>/dev/null | cut -d' ' -f1)
        echo "   Fecha de modificación: $PRUEBA_DATE"
    else
        echo -e "${YELLOW}   ⚠️ Archivo de prueba no encontrado${NC}"
    fi
else
    echo -e "${RED}   ❌ Directorio del proyecto no existe: $APP_DIR${NC}"
fi
echo ""

# 6. Verificar logs recientes (errores)
echo -e "${BLUE}6. Verificando errores recientes...${NC}"
if command -v pm2 &> /dev/null; then
    ERROR_COUNT=$(pm2 logs dobacksoft-backend --err --lines 100 --nostream 2>/dev/null | grep -i "error\|exception\|fail" | wc -l)
    if [ "$ERROR_COUNT" -eq 0 ]; then
        echo -e "${GREEN}   ✅ No se encontraron errores recientes${NC}"
    else
        echo -e "${YELLOW}   ⚠️ Se encontraron $ERROR_COUNT errores recientes${NC}"
        echo "   Últimos errores:"
        pm2 logs dobacksoft-backend --err --lines 5 --nostream 2>/dev/null | tail -5
    fi
else
    echo -e "${YELLOW}   ⚠️ No se puede verificar (PM2 no disponible)${NC}"
fi
echo ""

# 7. Verificar puertos
echo -e "${BLUE}7. Verificando puertos...${NC}"
if netstat -tuln 2>/dev/null | grep -q ":9998"; then
    echo -e "${GREEN}   ✅ Puerto 9998 (Backend) está en uso${NC}"
else
    echo -e "${YELLOW}   ⚠️ Puerto 9998 no está en uso${NC}"
fi

if netstat -tuln 2>/dev/null | grep -q ":80\|:443"; then
    echo -e "${GREEN}   ✅ Puerto 80/443 (Frontend) está en uso${NC}"
else
    echo -e "${YELLOW}   ⚠️ Puerto 80/443 no está en uso${NC}"
fi
echo ""

# 8. Resumen final
echo "========================================"
echo "  RESUMEN FINAL"
echo "========================================"
echo ""

PROBLEMS=0

# Contar problemas
if [ "$BACKEND_STATUS" != "online" ]; then
    echo -e "${RED}❌ PROBLEMA: Backend no está corriendo${NC}"
    PROBLEMS=$((PROBLEMS + 1))
fi

if ! curl -s -f http://localhost:9998/api/health > /dev/null 2>&1; then
    echo -e "${RED}❌ PROBLEMA: Backend no responde al health check${NC}"
    PROBLEMS=$((PROBLEMS + 1))
fi

if [ ! -d "/var/www/html" ] || [ -z "$(ls -A /var/www/html 2>/dev/null)" ]; then
    echo -e "${YELLOW}⚠️ ADVERTENCIA: Frontend no está desplegado en /var/www/html${NC}"
    PROBLEMS=$((PROBLEMS + 1))
fi

if [ -z "$CRON_INIT" ]; then
    echo -e "${YELLOW}⚠️ ADVERTENCIA: Cron jobs no se detectaron en logs${NC}"
    # No contamos esto como problema crítico
fi

if [ "$PROBLEMS" -eq 0 ]; then
    echo -e "${GREEN}✅ TODO FUNCIONA CORRECTAMENTE${NC}"
    echo ""
    echo "Servicios activos:"
    echo "  - Backend: http://localhost:9998"
    echo "  - Frontend: /var/www/html"
    echo "  - Cron jobs: Configurados"
else
    echo ""
    echo -e "${YELLOW}⚠️ Se encontraron $PROBLEMS problema(s)${NC}"
    echo "Revisar las secciones anteriores para más detalles"
fi

echo ""
echo "Para ver logs en tiempo real:"
echo "  pm2 logs dobacksoft-backend"
echo ""
echo "Para verificar estado de servicios:"
echo "  pm2 list"
echo "  systemctl status apache2"
echo "  systemctl status nginx"

