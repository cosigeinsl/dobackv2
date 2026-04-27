#!/bin/bash
# Script mejorado para importar 24.sql manejando restricciones correctamente

DB_NAME="dobacksoft"
SQL_FILE="/home/doback/Desktop/doback.sql"
BACKUP_DIR="/root/dobacksoft/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)

echo "========================================"
echo "  IMPORTAR DOBACK.SQL (MEJORADO)"
echo "========================================"
echo ""

source /root/dobacksoft/.env
DB_PASSWORD=$(echo "$DATABASE_URL" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_USER=$(echo "$DATABASE_URL" | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_HOST=$(echo "$DATABASE_URL" | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=$(echo "$DATABASE_URL" | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p')

export PGPASSWORD="$DB_PASSWORD"

# 1. Verificar si el archivo es formato custom de pg_dump
echo "1. Verificando formato del archivo..."
FILE_TYPE=$(file "$SQL_FILE" | grep -o "ASCII\|PostgreSQL\|custom")

if echo "$FILE_TYPE" | grep -q "custom\|PostgreSQL"; then
    echo "   Archivo parece ser formato custom de pg_dump"
    echo "   Intentando con pg_restore..."
    
    # Terminar conexiones
    PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" 2>/dev/null || true
    PGPASSWORD="$DB_PASSWORD" dropdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME" 2>/dev/null || true
    PGPASSWORD="$DB_PASSWORD" createdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME"
    
    # Intentar con pg_restore
    PGPASSWORD="$DB_PASSWORD" pg_restore -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" --verbose --no-owner --no-privileges "$SQL_FILE" > /tmp/import_doback_restore.log 2>&1
    RESTORE_EXIT=$?
    
    if [ $RESTORE_EXIT -eq 0 ]; then
        echo "   Importacion exitosa con pg_restore"
        IMPORT_EXIT_CODE=0
    else
        echo "   pg_restore fallo, intentando con psql..."
        IMPORT_EXIT_CODE=1
    fi
else
    echo "   Archivo es SQL plano, procesando..."
    IMPORT_EXIT_CODE=1
fi

# 2. Si pg_restore falló o es SQL plano, procesar con psql
if [ $IMPORT_EXIT_CODE -ne 0 ]; then
    echo ""
    echo "2. Procesando archivo SQL..."
    TEMP_SCRIPT="/tmp/import_doback_sql_fixed.sql"
    
    # Procesar el archivo de manera más agresiva
    # Eliminar líneas con \restrict
    # Eliminar líneas con \unrestrict (ya no son necesarias)
    # Reemplazar \copy con COPY estándar
    # Eliminar líneas problemáticas con FROM stdin
    awk '
    /^\\restrict/ { next }
    /^\\unrestrict/ { next }
    /^\\copy/ {
        # Reemplazar \copy con COPY estándar
        gsub(/^\\copy /, "COPY ")
        gsub(/ FROM stdin;/, " FROM STDIN;")
        print
        next
    }
    /^\.$/ {
        # Línea de terminación de COPY, mantenerla
        print
        next
    }
    { print }
    ' "$SQL_FILE" > "$TEMP_SCRIPT"
    
    echo "   Archivo procesado: $TEMP_SCRIPT"
    echo "   Tamaño: $(du -h "$TEMP_SCRIPT" | cut -f1)"
    echo ""
    
    # 3. Preparar base de datos
    echo "3. Preparando base de datos..."
    PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" 2>/dev/null || true
    PGPASSWORD="$DB_PASSWORD" dropdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME" 2>/dev/null || true
    PGPASSWORD="$DB_PASSWORD" createdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME"
    echo "   Base de datos recreada"
    echo ""
    
    # 4. Importar
    echo "4. Importando archivo SQL..."
    echo "   Esto puede tardar varios minutos..."
    echo ""
    
    PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" \
        -v ON_ERROR_STOP=0 \
        -f "$TEMP_SCRIPT" > /tmp/import_doback_sql_fixed.log 2>&1
    
    IMPORT_EXIT_CODE=$?
    
    # Limpiar
    rm -f "$TEMP_SCRIPT"
fi

# 5. Verificar importación
echo ""
echo "5. Verificando importacion..."
TABLE_COUNT=$(PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
DB_SIZE=$(PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT pg_size_pretty(pg_database_size('$DB_NAME'));" 2>/dev/null | tr -d ' ')

echo "   Tablas encontradas: ${TABLE_COUNT:-0}"
echo "   Tamano de la base de datos: ${DB_SIZE:-0}"
echo ""

# 6. Mostrar algunas tablas si se importaron
if [ ! -z "$TABLE_COUNT" ] && [ "$TABLE_COUNT" -gt 0 ]; then
    echo "   Primeras tablas importadas:"
    PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT tablename FROM information_schema.tables WHERE table_schema = 'public' ORDER BY tablename LIMIT 10;" 2>/dev/null | sed 's/^/     - /'
    echo ""
fi

# 7. Resumen
echo "========================================"
echo "  IMPORTACION COMPLETA"
echo "========================================"
echo "  Tablas: ${TABLE_COUNT:-0}"
echo "  Tamano: ${DB_SIZE:-0}"
echo "  Codigo de salida: $IMPORT_EXIT_CODE"
if [ $IMPORT_EXIT_CODE -ne 0 ]; then
    echo "  Log de errores: /tmp/import_doback_sql_fixed.log"
    echo ""
    echo "  Ultimos errores:"
    tail -10 /tmp/import_doback_sql_fixed.log 2>/dev/null | head -5 | sed 's/^/    /'
fi
echo ""

unset PGPASSWORD

