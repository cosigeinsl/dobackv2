#!/bin/bash

# =============================================================================
# DOBACKSOFT - EXPORTAR BASE DE DATOS
# =============================================================================
# Exporta la base de datos para compartir con el equipo
# Uso: ./exportar-bbdd.sh [local|remota]
# =============================================================================

set -e

# Colores
VERDE='\033[0;32m'
AZUL='\033[0;34m'
AMARILLO='\033[1;33m'
ROJO='\033[0;31m'
NC='\033[0m'

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
BACKUP_DIR="$( cd "$SCRIPT_DIR/../backups" && pwd )"
TIPO="${1:-local}"

echo -e "${AZUL}============================================${NC}"
echo -e "${AZUL}  DOBACKSOFT - EXPORTAR BASE DE DATOS${NC}"
echo -e "${AZUL}============================================${NC}"
echo ""

mkdir -p "$BACKUP_DIR"

if [ "$TIPO" = "local" ]; then
    # Exportar desde Docker local
    echo -e "${AMARILLO}Exportando desde Docker local...${NC}"
    
    if ! docker ps --format '{{.Names}}' | grep -q "dobacksoft-db-dev"; then
        echo -e "${ROJO}Error: dobacksoft-db-dev no está corriendo${NC}"
        echo "  Ejecuta: docker compose -f docker-compose.dev.yml up -d"
        exit 1
    fi
    
    TIMESTAMP=$(date +%Y%m%d)
    BACKUP_FILE="$BACKUP_DIR/dobacksoft-local-$TIMESTAMP.dump"
    
    echo "  Contenedor: dobacksoft-db-dev"
    echo "  Base de datos: dobacksoft"
    echo "  Destino: $BACKUP_FILE"
    echo ""
    
    docker exec -i dobacksoft-db-dev pg_dump -U postgres -Fc -d dobacksoft > "$BACKUP_FILE"
    
elif [ "$TIPO" = "remota" ] || [ "$TIPO" = "prod" ]; then
    # Exportar desde servidor remoto (production)
    echo -e "${AMARILLO}Exportando desde servidor remoto (PRODUCCIÓN)...${NC}"
    
    # Cargar credenciales del .env
    if [ -f "$SCRIPT_DIR/../../.env" ]; then
        source "$SCRIPT_DIR/../../.env"
    fi
    
    # Extraer credenciales de DATABASE_URL
    DB_URL="${DATABASE_URL:-postgresql://postgres:cosigein@100.85.131.14:5432/dobacksoft_prod_1}"
    DB_HOST=$(echo "$DB_URL" | sed -E 's|.*@([^:]+):([0-9]+)/.*|\1|')
    DB_PORT=$(echo "$DB_URL" | sed -E 's|.*@([^:]+):([0-9]+)/.*|\2|')
    DB_USER=$(echo "$DB_URL" | sed -E 's|.*://([^:]+):.*|\1|')
    DB_PASS=$(echo "$DB_URL" | sed -E 's|.*://[^:]+:([^@]+)@.*|\1|')
    DB_NAME=$(echo "$DB_URL" | sed -E 's|.*/([^?]+).*|\1|')
    
    TIMESTAMP=$(date +%Y%m%d)
    BACKUP_FILE="$BACKUP_DIR/dobacksoft-prod-1-$TIMESTAMP.dump"
    
    echo "  Servidor: $DB_HOST:$DB_PORT"
    echo "  Base de datos: $DB_NAME"
    echo "  Destino: $BACKUP_FILE"
    echo ""
    echo -e "${ROJO}ADVERTENCIA: Estás exportando PRODUCCIÓN${NC}"
    echo ""
    
    PGPASSWORD="$DB_PASS" pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -Fc -d "$DB_NAME" -f "$BACKUP_FILE"
    
else
    echo -e "${ROJO}Uso: $0 [local|remota]${NC}"
    echo "  local  - Exportar desde Docker local"
    echo "  remota - Exportar desde servidor de producción"
    exit 1
fi

echo ""
if [ -f "$BACKUP_FILE" ]; then
    SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo -e "${VERDE}✓ Exportación completa: $BACKUP_FILE${NC}"
    echo "  Tamaño: $SIZE"
else
    echo -e "${ROJO}✗ Error al exportar${NC}"
    exit 1
fi

echo ""
echo -e "${AZUL}Para compartir:${NC}"
echo "  1. Copia el archivo .dump a .start/backups/"
echo "  2. Los compañeros podrán importarlo con:"
echo "     ./importar-bbdd.sh"
echo ""
