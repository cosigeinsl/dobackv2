#!/usr/bin/env bash
# Restaurar backup de PostgreSQL en el contenedor db (docker-compose)
# Uso: ./restore-backup-en-docker.sh ./backups/dobacksoft_backup_20260130.sql.gz
# O: bash scripts/backup/restore-backup-en-docker.sh ./backups/archivo.sql

set -e

if [ -z "$1" ]; then
    echo "Uso: $0 <archivo_backup.sql o .sql.gz>"
    exit 1
fi

BACKUP_FILE="$1"
if [ ! -f "$BACKUP_FILE" ]; then
    echo "ERROR: Archivo no encontrado: $BACKUP_FILE"
    exit 1
fi

# Raíz del proyecto (donde está docker-compose)
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$PROJECT_ROOT"

# Compose en uso (dev o prod)
COMPOSE_FILE=""
for f in docker-compose.dev.yml docker-compose.yml; do
    if [ -f "$f" ]; then
        if docker compose -f "$f" ps -q db 2>/dev/null | head -1 | grep -q .; then
            COMPOSE_FILE="$f"
            break
        fi
    fi
done

if [ -z "$COMPOSE_FILE" ]; then
    echo "ERROR: Contenedor 'db' no está corriendo. Levanta primero:"
    echo "  docker compose -f docker-compose.dev.yml up -d"
    echo "  o: docker compose up -d"
    exit 1
fi

# Usuario y BD desde .env o por defecto
PG_USER="postgres"
PG_DB="dobacksoft"
if [ -f .env ]; then
    export $(grep -E '^POSTGRES_USER=|^POSTGRES_DB=' .env | xargs)
    [ -n "$POSTGRES_USER" ] && PG_USER="$POSTGRES_USER"
    [ -n "$POSTGRES_DB" ] && PG_DB="$POSTGRES_DB"
fi

echo "========================================"
echo "  RESTAURAR BACKUP EN DOCKER"
echo "========================================"
echo "  Archivo: $BACKUP_FILE"
echo "  Compose: $COMPOSE_FILE"
echo "  BD: $PG_DB | Usuario: $PG_USER"
echo ""

# Crear BD si no existe
EXISTS=$(docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$PG_USER" -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname='$PG_DB'" 2>/dev/null || true)
if [ "$EXISTS" != "1" ]; then
    echo "Creando base de datos '$PG_DB' si no existe..."
    docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$PG_USER" -d postgres -c "CREATE DATABASE $PG_DB;" 2>/dev/null || true
fi

if [[ "$BACKUP_FILE" == *.gz ]]; then
    echo "Restaurando (descomprimiendo y aplicando)..."
    gunzip -c "$BACKUP_FILE" | docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$PG_USER" -d "$PG_DB"
else
    echo "Restaurando..."
    docker compose -f "$COMPOSE_FILE" exec -T db psql -U "$PG_USER" -d "$PG_DB" < "$BACKUP_FILE"
fi

echo ""
echo "  Restauración completada."
echo "========================================"
echo ""
