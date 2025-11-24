#!/bin/bash

# Script para verificar que el frontend esté actualizado en producción

echo "========================================"
echo "  VERIFICANDO FRONTEND EN PRODUCCIÓN"
echo "========================================"
echo ""

FRONTEND_DIST="/var/www/html"
FRONTEND_SOURCE="/root/dobacksoft/frontend/dist"

echo "1. Verificando archivos en $FRONTEND_DIST..."
if [ -d "$FRONTEND_DIST" ]; then
    echo "   ✅ Directorio existe"
    echo "   Archivos encontrados:"
    ls -la "$FRONTEND_DIST" | head -10
    echo ""
    
    if [ -f "$FRONTEND_DIST/index.html" ]; then
        echo "   ✅ index.html existe"
        echo "   Fecha de modificación:"
        stat -c "%y" "$FRONTEND_DIST/index.html"
    else
        echo "   ❌ index.html NO existe"
    fi
else
    echo "   ❌ Directorio NO existe"
fi

echo ""
echo "2. Verificando build del frontend en $FRONTEND_SOURCE..."
if [ -d "$FRONTEND_SOURCE" ]; then
    echo "   ✅ Directorio existe"
    echo "   Archivos encontrados:"
    ls -la "$FRONTEND_SOURCE" | head -10
    echo ""
    
    if [ -f "$FRONTEND_SOURCE/index.html" ]; then
        echo "   ✅ index.html existe"
        echo "   Fecha de modificación:"
        stat -c "%y" "$FRONTEND_SOURCE/index.html"
    else
        echo "   ❌ index.html NO existe"
    fi
else
    echo "   ❌ Directorio NO existe (frontend no compilado)"
fi

echo ""
echo "3. Comparando fechas..."
if [ -f "$FRONTEND_DIST/index.html" ] && [ -f "$FRONTEND_SOURCE/index.html" ]; then
    DIST_DATE=$(stat -c "%Y" "$FRONTEND_DIST/index.html")
    SOURCE_DATE=$(stat -c "%Y" "$FRONTEND_SOURCE/index.html")
    
    if [ "$SOURCE_DATE" -gt "$DIST_DATE" ]; then
        echo "   ⚠️  El frontend en /var/www/html está DESACTUALIZADO"
        echo "   Ejecuta: cp -r $FRONTEND_SOURCE/* $FRONTEND_DIST/"
    else
        echo "   ✅ El frontend está actualizado"
    fi
fi

echo ""
echo "4. Verificando rutas en index.html..."
if [ -f "$FRONTEND_DIST/index.html" ]; then
    if grep -q "upload\|ingestion\|subida" "$FRONTEND_DIST/index.html" -i; then
        echo "   ✅ Referencias a upload/ingestion encontradas"
    else
        echo "   ⚠️  No se encontraron referencias a upload/ingestion"
    fi
fi

echo ""
echo "========================================"
echo "  VERIFICACIÓN COMPLETADA"
echo "========================================"

