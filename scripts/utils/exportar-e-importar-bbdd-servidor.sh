#!/bin/bash
# Script para exportar e importar la base de datos completa en el servidor

DB_NAME="dobacksoft"
BACKUP_DIR="/root/dobacksoft/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/dobacksoft_completo_$TIMESTAMP.sql"

echo "========================================"
echo "  EXPORTAR E IMPORTAR BBDD COMPLETA"
echo "========================================"
echo ""

source /root/dobacksoft/.env
DB_PASSWORD=$(echo "$DATABASE_URL" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_USER=$(echo "$DATABASE_URL" | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_HOST=$(echo "$DATABASE_URL" | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=$(echo "$DATABASE_URL" | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p')

export PGPASSWORD="$DB_PASSWORD"

# 1. Crear directorio de backups
mkdir -p "$BACKUP_DIR"
echo "1. Directorio de backups: $BACKUP_DIR"
echo ""

# 2. Exportar base de datos completa
echo "2. Exportando base de datos completa..."
echo "   Esto puede tardar varios minutos..."
echo ""

pg_dump -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" \
    --no-owner \
    --no-privileges \
    --format=plain \
    --verbose \
    > "$BACKUP_FILE" 2>&1

EXPORT_EXIT=$?

if [ $EXPORT_EXIT -eq 0 ]; then
    BACKUP_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo "   Exportación exitosa: $BACKUP_FILE"
    echo "   Tamaño: $BACKUP_SIZE"
else
    echo "   ERROR en la exportación (código: $EXPORT_EXIT)"
    echo "   Revisando últimos errores:"
    tail -20 "$BACKUP_FILE" 2>/dev/null | grep -i error | head -5
    exit 1
fi
echo ""

# 3. Verificar que el archivo tiene contenido
echo "3. Verificando archivo exportado..."
LINE_COUNT=$(wc -l < "$BACKUP_FILE" 2>/dev/null || echo "0")
if [ "$LINE_COUNT" -lt 10 ]; then
    echo "   ERROR: El archivo exportado parece estar vacío o corrupto"
    echo "   Líneas: $LINE_COUNT"
    exit 1
fi
echo "   Líneas en el archivo: $LINE_COUNT"
echo ""

# 4. Preparar base de datos para importación
echo "4. Preparando base de datos para importación..."
echo "   Terminando conexiones activas..."
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" 2>/dev/null || true

echo "   Eliminando base de datos existente..."
dropdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME" 2>/dev/null || true

echo "   Creando nueva base de datos..."
createdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME"

if [ $? -ne 0 ]; then
    echo "   ERROR: No se pudo crear la base de datos"
    exit 1
fi
echo "   Base de datos recreada"
echo ""

# 5. Importar archivo
echo "5. Importando archivo SQL..."
echo "   Esto puede tardar varios minutos..."
echo ""

psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" \
    -v ON_ERROR_STOP=0 \
    -f "$BACKUP_FILE" > /tmp/import_bbdd_completo_$TIMESTAMP.log 2>&1

IMPORT_EXIT=$?

# 6. Verificar importación
echo ""
echo "6. Verificando importación..."
TABLE_COUNT=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
DB_SIZE=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT pg_size_pretty(pg_database_size('$DB_NAME'));" 2>/dev/null | tr -d ' ')

echo "   Tablas encontradas: ${TABLE_COUNT:-0}"
echo "   Tamaño de la base de datos: ${DB_SIZE:-0}"
echo ""

# 7. Mostrar algunas tablas si se importaron
if [ ! -z "$TABLE_COUNT" ] && [ "$TABLE_COUNT" -gt 0 ]; then
    echo "   Primeras tablas importadas:"
    psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT tablename FROM information_schema.tables WHERE table_schema = 'public' ORDER BY tablename LIMIT 10;" 2>/dev/null | sed 's/^/     - /'
    echo ""
fi

# 8. Resumen final
echo "========================================"
echo "  PROCESO COMPLETADO"
echo "========================================"
echo ""
echo "Resumen:"
echo "  Archivo exportado: $BACKUP_FILE"
echo "  Tamaño del archivo: $BACKUP_SIZE"
echo "  Tablas importadas: ${TABLE_COUNT:-0}"
echo "  Tamaño de la base de datos: ${DB_SIZE:-0}"
echo "  Código de salida: $IMPORT_EXIT"
echo "  Log de importación: /tmp/import_bbdd_completo_$TIMESTAMP.log"
echo ""

if [ ! -z "$TABLE_COUNT" ] && [ "$TABLE_COUNT" -gt 0 ]; then
    echo "   Importación exitosa!" -ForegroundColor Green
    echo ""
    echo "Para descargar el backup a Windows:"
    echo "  scp root@31.97.54.148:\"$BACKUP_FILE\" ."
    echo ""
else
    echo "   ERROR: No se importaron tablas"
    echo ""
    echo "Revisando últimos errores del log:"
    tail -30 /tmp/import_bbdd_completo_$TIMESTAMP.log 2>/dev/null | grep -i error | head -10 | sed 's/^/   /'
    echo ""
fi

unset PGPASSWORD

