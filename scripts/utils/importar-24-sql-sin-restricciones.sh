#!/bin/bash
# Script para importar 24.sql ignorando restricciones y errores menores

DB_NAME="dobacksoft"
SQL_FILE="/home/doback/Desktop/24.sql"
BACKUP_DIR="/root/dobacksoft/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "========================================"
echo "  IMPORTAR 24.SQL (SIN RESTRICCIONES)"
echo "========================================"
echo ""

source /root/dobacksoft/.env
DB_PASSWORD=$(echo "$DATABASE_URL" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_USER=$(echo "$DATABASE_URL" | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_HOST=$(echo "$DATABASE_URL" | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=$(echo "$DATABASE_URL" | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p')

export PGPASSWORD="$DB_PASSWORD"

# Crear script temporal sin líneas \restrict y reemplazando \copy con COPY
echo "1. Procesando archivo SQL (eliminando restricciones)..."
TEMP_SCRIPT="/tmp/import_24_sql_processed.sql"

# Eliminar líneas \restrict y comentarios relacionados
# Reemplazar \copy con COPY (formato estándar)
sed -e '/^\\restrict/d' \
    -e 's/^\\copy /COPY /' \
    -e 's/ FROM stdin;/ FROM STDIN;/' \
    "$SQL_FILE" > "$TEMP_SCRIPT"

echo "   Archivo procesado: $TEMP_SCRIPT"
echo "   Tamaño original: $(du -h "$SQL_FILE" | cut -f1)"
echo "   Tamaño procesado: $(du -h "$TEMP_SCRIPT" | cut -f1)"
echo ""

# 2. Terminar conexiones y recrear base de datos
echo "2. Preparando base de datos..."
PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" 2>/dev/null || true
PGPASSWORD="$DB_PASSWORD" dropdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME" 2>/dev/null || true
PGPASSWORD="$DB_PASSWORD" createdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME"
echo "   Base de datos recreada"
echo ""

# 3. Importar con ON_ERROR_STOP=0 para continuar a pesar de errores
echo "3. Importando archivo SQL..."
echo "   Esto puede tardar varios minutos..."
echo "   (Los errores menores seran ignorados)"
echo ""

PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" \
    -v ON_ERROR_STOP=0 \
    -f "$TEMP_SCRIPT" > /tmp/import_24_sql_processed.log 2>&1

IMPORT_EXIT_CODE=$?

# 4. Contar errores vs éxito
ERROR_COUNT=$(grep -c "ERROR:" /tmp/import_24_sql_processed.log 2>/dev/null || echo "0")
SUCCESS_COUNT=$(grep -c "CREATE\|INSERT\|COPY" /tmp/import_24_sql_processed.log 2>/dev/null || echo "0")

echo "   Errores encontrados: $ERROR_COUNT"
echo "   Comandos exitosos: $SUCCESS_COUNT"
echo ""

# 5. Verificar importación
echo "4. Verificando importacion..."
TABLE_COUNT=$(PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
DB_SIZE=$(PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT pg_size_pretty(pg_database_size('$DB_NAME'));" 2>/dev/null | tr -d ' ')

echo "   Tablas encontradas: ${TABLE_COUNT:-0}"
echo "   Tamano de la base de datos: ${DB_SIZE:-0}"
echo ""

# 6. Limpiar script temporal
rm -f "$TEMP_SCRIPT"

# 7. Resumen
echo "========================================"
echo "  IMPORTACION COMPLETA"
echo "========================================"
echo "  Tablas: ${TABLE_COUNT:-0}"
echo "  Tamano: ${DB_SIZE:-0}"
echo "  Errores: $ERROR_COUNT"
echo "  Log: /tmp/import_24_sql_processed.log"
echo ""

unset PGPASSWORD

