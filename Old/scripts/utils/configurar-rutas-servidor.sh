#!/bin/bash
# Script para configurar las rutas de datos en el servidor

ENV_FILE="/root/dobacksoft/.env"
BACKUP_FILE="/root/dobacksoft/.env.backup.$(date +%Y%m%d_%H%M%S)"

echo "========================================"
echo "  CONFIGURAR RUTAS DE DATOS"
echo "========================================"
echo ""

# 1. Backup del .env actual
if [ -f "$ENV_FILE" ]; then
    echo "1. Creando backup del .env actual..."
    cp "$ENV_FILE" "$BACKUP_FILE"
    echo "   Backup guardado en: $BACKUP_FILE"
else
    echo "1. Archivo .env no encontrado, se creará uno nuevo"
fi
echo ""

# 2. Agregar o actualizar DATA_DIR
echo "2. Configurando DATA_DIR..."
if grep -q "^DATA_DIR=" "$ENV_FILE" 2>/dev/null; then
    # Actualizar si ya existe
    sed -i 's|^DATA_DIR=.*|DATA_DIR=/home/doback/datosDoback/CMadrid|' "$ENV_FILE"
    echo "   DATA_DIR actualizado"
else
    # Agregar si no existe
    echo "" >> "$ENV_FILE"
    echo "# Rutas de datos" >> "$ENV_FILE"
    echo "DATA_DIR=/home/doback/datosDoback/CMadrid" >> "$ENV_FILE"
    echo "   DATA_DIR agregado"
fi
echo ""

# 3. Agregar o actualizar INGESTION_DATA_FOLDER
echo "3. Configurando INGESTION_DATA_FOLDER..."
if grep -q "^INGESTION_DATA_FOLDER=" "$ENV_FILE" 2>/dev/null; then
    # Actualizar si ya existe
    sed -i 's|^INGESTION_DATA_FOLDER=.*|INGESTION_DATA_FOLDER=/home/doback/datosDoback|' "$ENV_FILE"
    echo "   INGESTION_DATA_FOLDER actualizado"
else
    # Agregar si no existe
    echo "INGESTION_DATA_FOLDER=/home/doback/datosDoback" >> "$ENV_FILE"
    echo "   INGESTION_DATA_FOLDER agregado"
fi
echo ""

# 4. Mostrar configuración
echo "4. Configuración actual:"
echo ""
grep -E "^DATA_DIR=|^INGESTION_DATA_FOLDER=" "$ENV_FILE" 2>/dev/null || echo "   No se encontraron las variables"
echo ""

# 5. Verificar que las rutas existen
echo "5. Verificando rutas..."
if [ -d "/home/doback/datosDoback/CMadrid" ]; then
    echo "   ✅ /home/doback/datosDoback/CMadrid existe"
    FILE_COUNT=$(find /home/doback/datosDoback/CMadrid -type f 2>/dev/null | wc -l)
    echo "   Archivos encontrados: $FILE_COUNT"
else
    echo "   ⚠️ /home/doback/datosDoback/CMadrid NO existe"
    echo "   Creando directorio..."
    mkdir -p /home/doback/datosDoback/CMadrid
    chown -R doback:doback /home/doback/datosDoback
    echo "   ✅ Directorio creado"
fi
echo ""

echo "========================================"
echo "  CONFIGURACION COMPLETA"
echo "========================================"
echo ""
echo "Variables configuradas:"
echo "  DATA_DIR=/home/doback/datosDoback/CMadrid"
echo "  INGESTION_DATA_FOLDER=/home/doback/datosDoback"
echo ""
echo "Para aplicar los cambios, reinicia el backend:"
echo "  pm2 restart dobacksoft-backend"
echo ""

