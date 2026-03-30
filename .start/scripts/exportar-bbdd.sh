#!/bin/bash

# =============================================================================
# DOBACKSOFT - EXPORTAR BASE DE DATOS
# =============================================================================
# Este script exporta la base de datos para compartir con el equipo
# =============================================================================

set -e

BACKUP_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && cd .. && pwd )/backups"
TIMESTAMP=$(date +%Y%m%d-%H%M%S)
BACKUP_FILE="$BACKUP_DIR/dobacksoft-$TIMESTAMP.sql"

echo "============================================"
echo "  DOBACKSOFT - EXPORTAR BASE DE DATOS"
echo "============================================"
echo ""

# Crear carpeta si no existe
mkdir -p "$BACKUP_DIR"

echo "[1/2] Exportando base de datos..."
echo "  Destino: $BACKUP_FILE"

# Exportar usando Docker
docker exec -i dobacksoft-postgres pg_dump -U postgres dobacksoft > "$BACKUP_FILE"

echo "✓ Base de datos exportada"
echo ""

# Comprimir si es grande
if [ -f "$BACKUP_FILE" ]; then
    SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo "  Tamaño: $SIZE"
    
    # Comprimir
    echo "[2/2] Comprimiendo..."
    gzip "$BACKUP_FILE"
    echo "✓ Exportación completa: ${BACKUP_FILE}.gz"
fi

echo ""
echo "============================================"
echo "  Para compartir:"
echo "  1. Copia el archivo .gz a .start/backups/"
echo "  2. Los compañeros podrán importarlo con:"
echo "     gunzip < backup.sql.gz | docker exec -i dobacksoft-postgres psql -U postgres dobacksoft"
echo "============================================"
