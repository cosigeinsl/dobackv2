#!/bin/bash
# Script para verificar y corregir imports de Prisma en el servidor

echo "🔍 Verificando y corrigiendo imports de Prisma..."
echo ""

PROJECT_DIR="/root/dobacksoft"
BACKEND_DIR="$PROJECT_DIR/backend"
LIB_PRISMA="$BACKEND_DIR/src/lib/prisma.ts"

# Verificar que el archivo existe
if [ ! -f "$LIB_PRISMA" ]; then
    echo "❌ Error: No se encontró $LIB_PRISMA"
    exit 1
fi

# Verificar si hay imports incorrectos
if grep -q "config/prisma" "$LIB_PRISMA"; then
    echo "⚠️ Encontrado import de config/prisma en lib/prisma.ts"
    echo "Primeras 20 líneas del archivo:"
    head -20 "$LIB_PRISMA"
    echo ""
    echo "❌ El archivo necesita ser corregido"
    exit 1
else
    echo "✅ No se encontraron imports de config/prisma en lib/prisma.ts"
fi

# Verificar que el archivo tiene los imports correctos
if ! grep -q "from '@prisma/client'" "$LIB_PRISMA"; then
    echo "⚠️ El archivo no tiene el import correcto de @prisma/client"
    exit 1
fi

echo "✅ El archivo lib/prisma.ts está correcto"
echo ""

# Buscar otros archivos que puedan tener imports incorrectos
echo "🔍 Buscando otros archivos con imports de config/prisma..."
FILES_WITH_IMPORT=$(grep -r "from.*config/prisma" "$BACKEND_DIR/src" --include="*.ts" 2>/dev/null | grep -v "node_modules" | grep -v ".git" || true)

if [ -n "$FILES_WITH_IMPORT" ]; then
    echo "⚠️ Encontrados archivos con imports de config/prisma:"
    echo "$FILES_WITH_IMPORT"
    echo ""
    echo "❌ Estos archivos necesitan ser corregidos"
    exit 1
else
    echo "✅ No se encontraron otros archivos con imports de config/prisma"
fi

echo ""
echo "✅ Verificación completada - Todos los imports están correctos"
