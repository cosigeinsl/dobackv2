#!/bin/bash
# Script para reconstruir el frontend en producción con configuración correcta

echo "🔧 RECONSTRUYENDO FRONTEND EN PRODUCCIÓN"
echo "========================================"
echo ""

# Colores para output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo -e "${RED}❌ Por favor ejecuta como root (sudo su)${NC}"
    exit 1
fi

PROJECT_DIR="/root/dobacksoft"
FRONTEND_DIR="$PROJECT_DIR/frontend"
BACKEND_DIR="$PROJECT_DIR/backend"

# 1. Actualizar código
echo "1. Actualizando código desde GitHub..."
cd "$PROJECT_DIR"
git pull origin main
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Error al actualizar código${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Código actualizado${NC}"
echo ""

# 2. Instalar dependencias del frontend
echo "2. Instalando dependencias del frontend..."
cd "$FRONTEND_DIR"
npm install
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Error al instalar dependencias${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Dependencias instaladas${NC}"
echo ""

# 3. Construir frontend (sin VITE_API_URL para usar rutas relativas)
echo "3. Construyendo frontend..."
echo "   (Usando rutas relativas para producción)"
npm run build
if [ $? -ne 0 ]; then
    echo -e "${RED}❌ Error al construir frontend${NC}"
    exit 1
fi
echo -e "${GREEN}✅ Frontend construido${NC}"
echo ""

# 4. Copiar frontend a /var/www/html
echo "4. Copiando frontend a /var/www/html..."
if [ -d "$FRONTEND_DIR/dist" ]; then
    rm -rf /var/www/html/*
    cp -r "$FRONTEND_DIR/dist"/* /var/www/html/
    echo -e "${GREEN}✅ Frontend copiado${NC}"
else
    echo -e "${RED}❌ Error: No se encontró $FRONTEND_DIR/dist${NC}"
    exit 1
fi
echo ""

# 5. Corregir permisos
echo "5. Corrigiendo permisos..."
chown -R www-data:www-data /var/www/html/
find /var/www/html/ -type d -exec chmod 755 {} \;
find /var/www/html/ -type f -exec chmod 644 {} \;
echo -e "${GREEN}✅ Permisos corregidos${NC}"
echo ""

# 6. Reiniciar Apache2
echo "6. Reiniciando Apache2..."
systemctl restart apache2
if [ $? -eq 0 ]; then
    echo -e "${GREEN}✅ Apache2 reiniciado${NC}"
else
    echo -e "${RED}❌ Error al reiniciar Apache2${NC}"
    exit 1
fi
echo ""

# 7. Verificar backend
echo "7. Verificando backend..."
sleep 2
if curl -s http://localhost:9998/health > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Backend responde en localhost:9998${NC}"
else
    echo -e "${YELLOW}⚠️ Backend NO responde. Reiniciando...${NC}"
    cd "$BACKEND_DIR"
    pm2 restart dobacksoft-backend
    sleep 3
    if curl -s http://localhost:9998/health > /dev/null 2>&1; then
        echo -e "${GREEN}✅ Backend responde después del reinicio${NC}"
    else
        echo -e "${RED}❌ Backend NO responde después del reinicio${NC}"
    fi
fi
echo ""

# 8. Verificar frontend
echo "8. Verificando frontend..."
sleep 2
if curl -s http://localhost/ > /dev/null 2>&1; then
    echo -e "${GREEN}✅ Frontend responde en localhost${NC}"
else
    echo -e "${RED}❌ Frontend NO responde${NC}"
fi
echo ""

echo "========================================"
echo -e "${GREEN}  FRONTEND RECONSTRUIDO${NC}"
echo "========================================"
echo ""
echo "🌐 URLs de acceso:"
echo "   Frontend: http://31.97.54.148"
echo "   Backend API: http://31.97.54.148/api"
echo "   Health Check: http://31.97.54.148/health"
echo ""
echo "📋 Notas:"
echo "   - El frontend ahora usa rutas relativas (/api) en producción"
echo "   - No necesita configuración de VITE_API_URL"
echo "   - El proxy de Apache2 manejará las peticiones a /api"
echo ""
