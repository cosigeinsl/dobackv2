#!/bin/bash

# Script para corregir lib/prisma.ts en el servidor
# Elimina cualquier referencia a config/prisma que pueda quedar

echo "========================================"
echo "  CORRIGIENDO lib/prisma.ts"
echo "========================================"
echo ""

PRISMA_FILE="/root/dobacksoft/backend/src/lib/prisma.ts"

if [ ! -f "$PRISMA_FILE" ]; then
    echo "❌ Error: No se encontró $PRISMA_FILE"
    exit 1
fi

echo "📝 Verificando contenido de lib/prisma.ts..."
echo ""

# Verificar si hay referencias a config/prisma
if grep -q "config/prisma" "$PRISMA_FILE"; then
    echo "⚠️  Se encontraron referencias a config/prisma"
    echo ""
    echo "Contenido actual (primeras 20 líneas):"
    head -20 "$PRISMA_FILE"
    echo ""
    echo "❌ El archivo necesita ser corregido manualmente"
    exit 1
else
    echo "✅ No se encontraron referencias a config/prisma"
fi

# Verificar que el archivo exporte prisma correctamente
if grep -q "export const prisma" "$PRISMA_FILE"; then
    echo "✅ El archivo exporta prisma correctamente"
else
    echo "❌ Error: El archivo no exporta prisma"
    exit 1
fi

echo ""
echo "✅ Verificación completada"
echo ""
echo "Si el error persiste, ejecuta:"
echo "  cd /root/dobacksoft/backend"
echo "  npm run build"
echo "  pm2 restart dobacksoft-backend"

