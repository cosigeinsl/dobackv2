#!/bin/bash
# Script para actualizar backend desde GitHub y reiniciar con limpieza de caché
# Uso: bash scripts/utils/actualizar-backend.sh

set -e  # Salir si hay algún error

# Colores para output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

echo "=========================================="
echo "  ACTUALIZACIÓN DE BACKEND DOBACKSOFT"
echo "=========================================="
echo ""

# 1. Ir al directorio del proyecto
echo "📁 1. Cambiando al directorio del proyecto..."
cd /root/dobacksoft || {
    echo -e "${RED}❌ Error: No se encontró el directorio /root/dobacksoft${NC}"
    exit 1
}
echo -e "${GREEN}✅ Directorio: $(pwd)${NC}"
echo ""

# 2. Guardar cambios locales en stash
echo "💾 2. Guardando cambios locales en stash..."
if git diff --quiet && git diff --cached --quiet; then
    echo -e "${YELLOW}⚠️  No hay cambios locales para guardar${NC}"
else
    git stash save "Cambios locales antes de pull - $(date +%Y-%m-%d_%H:%M:%S)"
    echo -e "${GREEN}✅ Cambios guardados en stash${NC}"
fi
echo ""

# 3. Hacer pull de los cambios nuevos
echo "⬇️  3. Descargando cambios desde GitHub..."
git pull origin main || {
    echo -e "${RED}❌ Error al hacer git pull${NC}"
    exit 1
}
echo -e "${GREEN}✅ Código actualizado${NC}"
echo ""

# 4. Verificar commit más reciente
echo "📋 4. Verificando commit más reciente..."
LATEST_COMMIT=$(git log --oneline -1)
echo -e "${GREEN}   ${LATEST_COMMIT}${NC}"
echo ""

# 5. Detener PM2
echo "🛑 5. Deteniendo backend (PM2)..."
cd /root/dobacksoft/backend
pm2 stop dobacksoft-backend || {
    echo -e "${YELLOW}⚠️  Backend no estaba corriendo${NC}"
}
echo -e "${GREEN}✅ Backend detenido${NC}"
echo ""

# 6. Limpiar caché de ts-node
echo "🧹 6. Limpiando caché de ts-node..."
rm -rf node_modules/.cache 2>/dev/null || true
rm -rf ~/.ts-node 2>/dev/null || true
echo -e "${GREEN}✅ Caché limpiado${NC}"
echo ""

# 7. Reiniciar backend con nuevas variables de entorno
echo "🚀 7. Reiniciando backend con PM2..."
pm2 restart dobacksoft-backend --update-env || {
    echo -e "${RED}❌ Error al reiniciar backend${NC}"
    echo -e "${YELLOW}💡 Intentando iniciar desde cero...${NC}"
    pm2 start ts-node --name dobacksoft-backend -- --transpile-only src/index.ts
    pm2 save
}
echo -e "${GREEN}✅ Backend reiniciado${NC}"
echo ""

# 8. Verificar estado
echo "🔍 8. Verificando estado del backend..."
sleep 2
pm2 list | grep dobacksoft-backend || {
    echo -e "${RED}❌ Backend no está corriendo${NC}"
    exit 1
}
echo ""

# 9. Ver logs recientes
echo "📋 9. Últimos logs del backend:"
echo "----------------------------------------"
pm2 logs dobacksoft-backend --lines 10 --nostream
echo "----------------------------------------"
echo ""

# 10. Health check
echo "🏥 10. Verificando health check..."
sleep 3
HEALTH_CHECK=$(curl -s http://localhost:9998/api/health || echo "ERROR")
if echo "$HEALTH_CHECK" | grep -q '"status":"ok"'; then
    echo -e "${GREEN}✅ Backend saludable: $HEALTH_CHECK${NC}"
else
    echo -e "${YELLOW}⚠️  Backend puede estar iniciando aún: $HEALTH_CHECK${NC}"
fi
echo ""

echo "=========================================="
echo -e "${GREEN}✅ ACTUALIZACIÓN COMPLETADA${NC}"
echo "=========================================="
echo ""
echo "📝 Comandos útiles:"
echo "   Ver logs: pm2 logs dobacksoft-backend --lines 50"
echo "   Ver estado: pm2 list"
echo "   Ver stash: git stash list"
echo "   Recuperar cambios: git stash pop"
echo ""

