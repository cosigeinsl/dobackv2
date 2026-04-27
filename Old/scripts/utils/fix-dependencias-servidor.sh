#!/bin/bash

# Script para instalar dependencias faltantes en el servidor

echo "========================================"
echo "  INSTALANDO DEPENDENCIAS FALTANTES"
echo "========================================"
echo ""

BACKEND_DIR="/root/dobacksoft/backend"

if [ ! -d "$BACKEND_DIR" ]; then
    echo "❌ Error: No se encontró $BACKEND_DIR"
    exit 1
fi

cd "$BACKEND_DIR" || exit 1

echo "1. Actualizando package.json desde GitHub..."
git checkout -- package.json 2>/dev/null || echo "   ⚠️  No se pudo restaurar desde git"

echo ""
echo "2. Deteniendo PM2 para evitar bucle infinito..."
pm2 stop dobacksoft-backend 2>/dev/null || echo "   ⚠️  PM2 no estaba corriendo"

echo ""
echo "3. Instalando dependencias faltantes..."
echo "   Instalando zod..."
npm install zod@^3.22.4 --save

echo "   Instalando ws..."
npm install ws@^8.16.0 --save

echo "   Instalando redis..."
npm install redis@^4.6.12 --save

echo ""
echo "4. Verificando instalación..."
if [ -d "node_modules/zod" ]; then
    echo "   ✅ zod instalado"
else
    echo "   ❌ zod NO instalado"
fi

if [ -d "node_modules/ws" ]; then
    echo "   ✅ ws instalado"
else
    echo "   ❌ ws NO instalado"
fi

if [ -d "node_modules/redis" ]; then
    echo "   ✅ redis instalado"
else
    echo "   ❌ redis NO instalado"
fi

echo ""
echo "5. Reiniciando backend..."
pm2 restart dobacksoft-backend --update-env

# Esperar un poco para ver si inicia correctamente
sleep 5

# Verificar estado
PM2_STATUS=$(pm2 list | grep "dobacksoft-backend" | awk '{print $10}' 2>/dev/null || echo "unknown")
if [ "$PM2_STATUS" == "online" ]; then
    echo "   ✅ Backend iniciado correctamente"
else
    echo "   ⚠️  Backend puede tener problemas, revisa los logs"
fi

echo ""
echo "✅ Proceso completado"
echo ""
echo "Verifica los logs con:"
echo "  pm2 logs dobacksoft-backend --lines 50"

