#!/bin/bash

# Script completo de diagnóstico y corrección para producción

echo "========================================"
echo "  DIAGNÓSTICO COMPLETO PRODUCCIÓN"
echo "========================================"
echo ""

PROJECT_DIR="/root/dobacksoft"
BACKEND_DIR="$PROJECT_DIR/backend"
FRONTEND_DIR="$PROJECT_DIR/frontend"
FRONTEND_DIST="$FRONTEND_DIR/dist"
APACHE_HTML="/var/www/html"

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo "1. Verificando error de Prisma..."
echo ""

PRISMA_FILE="$BACKEND_DIR/src/lib/prisma.ts"
if [ -f "$PRISMA_FILE" ]; then
    if grep -q "config/prisma" "$PRISMA_FILE"; then
        echo -e "${RED}❌ Error: lib/prisma.ts tiene referencias a config/prisma${NC}"
        echo "   Contenido problemático:"
        grep -n "config/prisma" "$PRISMA_FILE"
        echo ""
        echo "   Corrigiendo..."
        # El archivo debería estar correcto en el repo, solo necesitamos actualizar
        cd "$PROJECT_DIR"
        git checkout -- "$PRISMA_FILE" 2>/dev/null || echo "   ⚠️  No se pudo restaurar desde git"
    else
        echo -e "${GREEN}✅ lib/prisma.ts está correcto${NC}"
    fi
else
    echo -e "${RED}❌ Error: No se encontró lib/prisma.ts${NC}"
fi

echo ""
echo "2. Verificando configuración de trust proxy..."
echo ""

SERVER_FILE="$BACKEND_DIR/src/config/server.ts"
if [ -f "$SERVER_FILE" ]; then
    if grep -q "trust proxy" "$SERVER_FILE"; then
        echo -e "${GREEN}✅ trust proxy configurado${NC}"
    else
        echo -e "${YELLOW}⚠️  trust proxy NO configurado${NC}"
    fi
else
    echo -e "${RED}❌ Error: No se encontró server.ts${NC}"
fi

echo ""
echo "3. Verificando frontend..."
echo ""

if [ -d "$FRONTEND_DIST" ]; then
    if [ -f "$FRONTEND_DIST/index.html" ]; then
        FRONTEND_DATE=$(stat -c "%Y" "$FRONTEND_DIST/index.html" 2>/dev/null || echo "0")
        echo "   Fecha de build: $(stat -c "%y" "$FRONTEND_DIST/index.html" 2>/dev/null || echo 'N/A')"
        
        # Verificar si hay referencias a upload
        if grep -q "upload\|subida" "$FRONTEND_DIST/index.html" -i 2>/dev/null; then
            echo -e "${GREEN}   ✅ Referencias a upload encontradas${NC}"
        else
            echo -e "${YELLOW}   ⚠️  No se encontraron referencias a upload${NC}"
        fi
    else
        echo -e "${RED}   ❌ index.html NO existe en dist${NC}"
    fi
else
    echo -e "${RED}   ❌ Directorio dist NO existe${NC}"
fi

echo ""
echo "4. Verificando frontend en Apache2..."
echo ""

if [ -d "$APACHE_HTML" ]; then
    if [ -f "$APACHE_HTML/index.html" ]; then
        APACHE_DATE=$(stat -c "%Y" "$APACHE_HTML/index.html" 2>/dev/null || echo "0")
        echo "   Fecha de archivo: $(stat -c "%y" "$APACHE_HTML/index.html" 2>/dev/null || echo 'N/A')"
        
        if [ "$FRONTEND_DATE" -gt "$APACHE_DATE" ] 2>/dev/null; then
            echo -e "${YELLOW}   ⚠️  Frontend en Apache2 está DESACTUALIZADO${NC}"
            echo "   Ejecuta: cp -r $FRONTEND_DIST/* $APACHE_HTML/"
        else
            echo -e "${GREEN}   ✅ Frontend en Apache2 está actualizado${NC}"
        fi
    else
        echo -e "${RED}   ❌ index.html NO existe en /var/www/html${NC}"
    fi
else
    echo -e "${RED}   ❌ Directorio /var/www/html NO existe${NC}"
fi

echo ""
echo "5. Verificando código actualizado..."
echo ""

cd "$PROJECT_DIR" || exit 1
CURRENT_COMMIT=$(git rev-parse HEAD 2>/dev/null || echo "unknown")
REMOTE_COMMIT=$(git ls-remote origin main | cut -f1 2>/dev/null || echo "unknown")

echo "   Commit local: ${CURRENT_COMMIT:0:8}"
echo "   Commit remoto: ${REMOTE_COMMIT:0:8}"

if [ "$CURRENT_COMMIT" != "$REMOTE_COMMIT" ] && [ "$REMOTE_COMMIT" != "unknown" ]; then
    echo -e "${YELLOW}   ⚠️  Código local está desactualizado${NC}"
    echo "   Ejecuta: git pull origin main"
else
    echo -e "${GREEN}   ✅ Código está actualizado${NC}"
fi

echo ""
echo "6. Verificando PM2..."
echo ""

PM2_STATUS=$(pm2 list | grep "dobacksoft-backend" | awk '{print $10}' 2>/dev/null || echo "unknown")
if [ "$PM2_STATUS" == "online" ]; then
    echo -e "${GREEN}   ✅ Backend está corriendo${NC}"
else
    echo -e "${RED}   ❌ Backend NO está corriendo${NC}"
fi

echo ""
echo "========================================"
echo "  RESUMEN Y ACCIONES RECOMENDADAS"
echo "========================================"
echo ""
echo "Para corregir todos los problemas, ejecuta:"
echo ""
echo "  cd $PROJECT_DIR"
echo "  git pull origin main"
echo "  cd $BACKEND_DIR"
echo "  npm install"
echo "  pm2 restart dobacksoft-backend --update-env"
echo "  cd $FRONTEND_DIR"
echo "  npm install"
echo "  npm run build"
echo "  cp -r dist/* $APACHE_HTML/"
echo "  chown -R www-data:www-data $APACHE_HTML"
echo "  systemctl restart apache2"
echo ""

