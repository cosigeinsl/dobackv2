#!/usr/bin/env bash
# Backup de la BD en el VPS en texto plano (.sql) para comparar con la local.
# Ejecutar EN EL VPS desde la raíz del proyecto: ./scripts/backup/backup-bbdd-en-vps.sh
# Crea backups/dobacksoft_backup_YYYYMMDD_HHMMSS.sql

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(cd "$SCRIPT_DIR/../.." && pwd)"
cd "$PROJECT_ROOT"

mkdir -p backups

# Intentar leer DATABASE_URL del .env (raíz o backend)
DB_USER="postgres"
DB_PASS=""
DB_HOST="localhost"
DB_PORT="5432"
DB_NAME="dobacksoft"

if [ -f .env ]; then
  export $(grep -E '^DATABASE_URL=' .env | head -1 | xargs)
fi
if [ -f backend/.env ]; then
  export $(grep -E '^DATABASE_URL=' backend/.env | head -1 | xargs)
fi

if [ -n "$DATABASE_URL" ]; then
  if [[ "$DATABASE_URL" =~ postgres(ql)?://([^:]+):([^@]+)@([^:]+):([0-9]+)/(.+)$ ]]; then
    DB_USER="${BASH_REMATCH[2]}"
    DB_PASS="${BASH_REMATCH[3]}"
    DB_HOST="${BASH_REMATCH[4]}"
    DB_PORT="${BASH_REMATCH[5]}"
    DB_NAME="${BASH_REMATCH[6]}"
  fi
fi

TIMESTAMP=$(date +%Y%m%d_%H%M%S)
OUTPUT_FILE="backups/dobacksoft_backup_vps_${TIMESTAMP}.sql"

echo "========================================"
echo "  BACKUP BD EN VPS (texto plano)"
echo "========================================"
echo "  Host: $DB_HOST | Puerto: $DB_PORT | BD: $DB_NAME"
echo "  Salida: $OUTPUT_FILE"
echo ""

export PGPASSWORD="$DB_PASS"
pg_dump -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" --no-owner --no-privileges -F p -f "$OUTPUT_FILE"
unset PGPASSWORD

SIZE=$(du -h "$OUTPUT_FILE" | cut -f1)
echo "  Backup creado: $PROJECT_ROOT/$OUTPUT_FILE"
echo "  Tamaño: $SIZE"
echo "========================================"
echo ""
echo "Para bajar a tu PC (desde Windows PowerShell):"
echo "  scp usuario@vps:$PROJECT_ROOT/$OUTPUT_FILE .\backups\"
echo ""
