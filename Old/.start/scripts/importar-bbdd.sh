#!/bin/bash

# =============================================================================
# DOBACKSOFT - IMPORTAR BASE DE DATOS
# =============================================================================
# Restaura la base de datos desde un backup
# Uso: ./importar-bbdd.sh [archivo.backup]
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

echo -e "${AZUL}============================================${NC}"
echo -e "${AZUL}  DOBACKSOFT - IMPORTAR BASE DE DATOS${NC}"
echo -e "${AZUL}============================================${NC}"
echo ""

# Buscar archivo de backup
if [ -n "$1" ]; then
    BACKUP_FILE="$1"
elif [ -f "$BACKUP_DIR/dobacksoft-prod-1-$(date +%Y%m%d).dump" ]; then
    BACKUP_FILE="$BACKUP_DIR/dobacksoft-prod-1-$(date +%Y%m%d).dump"
elif [ -f "$BACKUP_DIR/dobacksoft-prod-1-latest.dump" ]; then
    BACKUP_FILE="$BACKUP_DIR/dobacksoft-prod-1-latest.dump"
else
    echo -e "${ROJO}No se encontró archivo de backup${NC}"
    echo ""
    echo "Backups disponibles:"
    ls -lh "$BACKUP_DIR"/*.dump "$BACKUP_DIR"/*.sql 2>/dev/null || echo "  (ninguno)"
    echo ""
    echo "Uso: $0 [archivo.backup]"
    exit 1
fi

echo -e "${AMARILLO}[1/3] Backup encontrado:${NC}"
echo "  $BACKUP_FILE"
echo ""

# Verificar que Docker esté corriendo
echo -e "${AMARILLO}[2/3] Verificando Docker...${NC}"
if ! docker ps --format '{{.Names}}' | grep -q "dobacksoft-db-dev"; then
    echo -e "${ROJO}Contenedor dobacksoft-db-dev no está corriendo${NC}"
    echo "  Ejecuta: docker compose -f docker-compose.dev.yml up -d"
    exit 1
fi
echo -e "${VERDE}✓ Docker corriendo${NC}"

# Limpiar base de datos antes de importar
echo "  Limpiando base de datos..."
docker exec dobacksoft-db-dev psql -U postgres -d dobacksoft -c "DROP SCHEMA public CASCADE; CREATE SCHEMA public;" 2>/dev/null || true
echo ""

# Importar
echo -e "${AMARILLO}[3/3] Importando base de datos...${NC}"
echo "  Esto puede tardar varios minutos..."

# Verificar formato y restaurar
# Primero crear las extensiones necesarias
echo "  Creando extensiones..."
docker exec dobacksoft-db-dev psql -U postgres -d dobacksoft -c "
    CREATE EXTENSION IF NOT EXISTS pgcrypto;
    CREATE EXTENSION IF NOT EXISTS postgis;
    CREATE EXTENSION IF NOT EXISTS postgis_topology;
" 2>/dev/null || true

# Luego restaurar
echo "  Restaurando base de datos..."

if file "$BACKUP_FILE" | grep -q "gzip"; then
    # Formato custom comprimido
    gunzip -c "$BACKUP_FILE" | docker exec -i dobacksoft-db-dev pg_restore -U postgres -d dobacksoft --no-owner --no-acl 2>&1 || true
elif file "$BACKUP_FILE" | grep -q "PostgreSQL custom"; then
    # Copiar archivo al contenedor para evitar problemas de pipe
    docker cp "$BACKUP_FILE" dobacksoft-db-dev:/tmp/backup.dump
    docker exec dobacksoft-db-dev pg_restore -U postgres -d dobacksoft --no-owner --no-acl /tmp/backup.dump 2>&1 || true
else
    # SQL plano
    docker exec -i dobacksoft-db-dev psql -U postgres -d dobacksoft < "$BACKUP_FILE" 2>&1 || true
fi

echo -e "${VERDE}✓ Base de datos importada${NC}"
echo ""

# Verificar
TABLAS=$(docker exec dobacksoft-db-dev psql -U postgres -d dobacksoft -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public';" 2>/dev/null | xargs)
echo -e "${VERDE}Tablas importadas: $TABLAS${NC}"
echo ""

echo -e "${AZUL}============================================${NC}"
echo -e "${AZUL}  Importación completada${NC}"
echo -e "${AZUL}============================================${NC}"
