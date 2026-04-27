#!/bin/bash
# Script para importar 24.sql automáticamente (sin confirmación)
# Versión automática del script de importación

DB_NAME="dobacksoft"
SQL_FILE="/home/doback/Desktop/24.sql"
BACKUP_DIR="/root/dobacksoft/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/dobacksoft_backup_antes_import_${TIMESTAMP}.sql"

echo "========================================"
echo "  IMPORTAR 24.SQL (AUTOMATICO)"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Verificar que el archivo SQL existe
echo "1. Verificando archivo SQL..."
if [ ! -f "$SQL_FILE" ]; then
    echo "   ERROR: No se encontro el archivo $SQL_FILE"
    exit 1
fi
echo "   Archivo encontrado: $SQL_FILE"
ls -lh "$SQL_FILE"
echo ""

# 2. Verificar DATABASE_URL
echo "2. Verificando DATABASE_URL..."
if [ ! -f "/root/dobacksoft/.env" ]; then
    echo "   ERROR: No se encontro el archivo .env"
    exit 1
fi

source /root/dobacksoft/.env
if [ -z "$DATABASE_URL" ]; then
    echo "   ERROR: DATABASE_URL no esta definido en .env"
    exit 1
fi
echo "   DATABASE_URL encontrado"
echo ""

# 3. Extraer credenciales
DB_PASSWORD=$(echo "$DATABASE_URL" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_USER=$(echo "$DATABASE_URL" | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_HOST=$(echo "$DATABASE_URL" | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=$(echo "$DATABASE_URL" | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p')

export PGPASSWORD="$DB_PASSWORD"

# 4. Crear directorio de backups
echo "3. Creando directorio de backups..."
mkdir -p "$BACKUP_DIR"
echo "   Directorio: $BACKUP_DIR"
echo ""

# 5. Hacer backup de la base de datos actual
echo "4. Haciendo backup de la base de datos actual..."
if PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -lqt | cut -d \| -f 1 | grep -qw "$DB_NAME"; then
    echo "   Base de datos $DB_NAME existe, creando backup..."
    PGPASSWORD="$DB_PASSWORD" pg_dump -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" > "$BACKUP_FILE" 2>&1
    if [ $? -eq 0 ]; then
        BACKUP_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
        echo "   Backup creado: $BACKUP_FILE ($BACKUP_SIZE)"
    else
        echo "   ADVERTENCIA: No se pudo crear el backup, pero continuando..."
    fi
else
    echo "   La base de datos $DB_NAME no existe, no se necesita backup"
fi
echo ""

# 6. Terminar conexiones activas
echo "5. Terminando conexiones activas a la base de datos..."
PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" 2>/dev/null || true
sleep 2
echo "   Conexiones terminadas"
echo ""

# 7. Eliminar base de datos existente
echo "6. Eliminando base de datos existente..."
PGPASSWORD="$DB_PASSWORD" dropdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME" 2>/dev/null || echo "   Base de datos no existia o ya fue eliminada"
echo "   Base de datos eliminada"
echo ""

# 8. Crear nueva base de datos
echo "7. Creando nueva base de datos..."
PGPASSWORD="$DB_PASSWORD" createdb -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" "$DB_NAME" 2>/dev/null
if [ $? -eq 0 ]; then
    echo "   Base de datos creada"
else
    echo "   ERROR: No se pudo crear la base de datos"
    exit 1
fi
echo ""

# 9. Importar archivo SQL
echo "8. Importando archivo SQL..."
echo "   Esto puede tardar varios minutos (archivo de 26MB)..."
echo "   Nota: El archivo tiene restricciones, intentando desactivarlas..."

# Extraer la clave de restricción del archivo (buscar en las primeras 20 líneas)
RESTRICT_KEY=$(head -20 "$SQL_FILE" | grep -oP '^\\restrict\s+\K[^\s]+' | head -1)

# Si no se encuentra con ese patrón, intentar otro
if [ -z "$RESTRICT_KEY" ]; then
    RESTRICT_KEY=$(head -20 "$SQL_FILE" | grep -E 'restrict' | head -1 | awk '{print $2}')
fi

echo "   Clave de restriccion encontrada: ${RESTRICT_KEY:-NO}"

# Crear script temporal que primero ejecute \unrestrict y luego el contenido del archivo
TEMP_SCRIPT="/tmp/import_24_sql_temp.sql"

if [ ! -z "$RESTRICT_KEY" ] && [ "$RESTRICT_KEY" != "NO" ]; then
    echo "   Desactivando restricciones con clave: $RESTRICT_KEY"
    # Crear script con \unrestrict seguido del contenido del archivo
    {
        echo "\\unrestrict $RESTRICT_KEY"
        cat "$SQL_FILE"
    } > "$TEMP_SCRIPT"
else
    echo "   No se encontro clave de restriccion, intentando importar directamente..."
    # Intentar usar PGOPTIONS para desactivar restricciones
    export PGOPTIONS="-c statement_timeout=0"
    cp "$SQL_FILE" "$TEMP_SCRIPT"
fi

# Importar usando el script temporal con variables de entorno para desactivar restricciones
PGPASSWORD="$DB_PASSWORD" PGOPTIONS="-c statement_timeout=0" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -f "$TEMP_SCRIPT" > /tmp/import_24_sql.log 2>&1
IMPORT_EXIT_CODE=$?

# Limpiar script temporal
rm -f "$TEMP_SCRIPT"

if [ $IMPORT_EXIT_CODE -eq 0 ]; then
    echo "   Importacion completada"
else
    echo "   ADVERTENCIA: La importacion tuvo errores (codigo: $IMPORT_EXIT_CODE)"
    echo "   Revisa el log: /tmp/import_24_sql.log"
    echo ""
    echo "   Ultimas lineas del log:"
    tail -20 /tmp/import_24_sql.log
    echo ""
fi
echo ""

# 10. Verificar importación
echo "9. Verificando importacion..."
TABLE_COUNT=$(PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
DB_SIZE=$(PGPASSWORD="$DB_PASSWORD" psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT pg_size_pretty(pg_database_size('$DB_NAME'));" 2>/dev/null | tr -d ' ')

if [ ! -z "$TABLE_COUNT" ]; then
    echo "   Tablas encontradas: $TABLE_COUNT"
fi
if [ ! -z "$DB_SIZE" ]; then
    echo "   Tamano de la base de datos: $DB_SIZE"
fi
echo ""

# 11. Ejecutar Prisma migrations
echo "10. Ejecutando Prisma migrations..."
cd /root/dobacksoft/backend
set -a
source /root/dobacksoft/.env
set +a

npx prisma migrate deploy 2>&1 | tee /tmp/prisma_migrate.log
if [ ${PIPESTATUS[0]} -eq 0 ]; then
    echo "   Migrations completadas"
else
    echo "   ADVERTENCIA: Las migrations tuvieron problemas"
    echo "   Revisa el log: /tmp/prisma_migrate.log"
fi
echo ""

# 12. Generar Prisma Client
echo "11. Generando Prisma Client..."
npx prisma generate > /tmp/prisma_generate.log 2>&1
if [ $? -eq 0 ]; then
    echo "   Prisma Client generado"
else
    echo "   ADVERTENCIA: Error al generar Prisma Client"
fi
echo ""

echo "========================================"
echo "  IMPORTACION COMPLETA"
echo "========================================"
echo ""
echo "Resumen:"
if [ -f "$BACKUP_FILE" ]; then
    echo "  Backup anterior guardado en: $BACKUP_FILE"
fi
echo "  Base de datos: $DB_NAME"
if [ ! -z "$TABLE_COUNT" ]; then
    echo "  Tablas: $TABLE_COUNT"
fi
if [ ! -z "$DB_SIZE" ]; then
    echo "  Tamano: $DB_SIZE"
fi
echo "  Archivo importado: $SQL_FILE"
echo ""

unset PGPASSWORD

