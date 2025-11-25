#!/bin/bash
# Script para borrar la base de datos actual e importar 24.sql
# Ubicación: /root/dobacksoft/scripts/utils/importar-24-sql.sh

DB_NAME="dobacksoft"
SQL_FILE="/home/doback/Desktop/24.sql"
BACKUP_DIR="/root/dobacksoft/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/dobacksoft_backup_$TIMESTAMP.sql"

echo "========================================"
echo "  IMPORTAR 24.SQL"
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
    echo "   Verifica que el archivo existe en el escritorio de doback"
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

# 3. Crear directorio de backups
echo "3. Creando directorio de backups..."
mkdir -p "$BACKUP_DIR"
echo "   Directorio creado: $BACKUP_DIR"
echo ""

# 4. Hacer backup de la base de datos actual
echo "4. Haciendo backup de la base de datos actual..."
if PGPASSWORD=$(echo "$DATABASE_URL" | sed -n 's/.*:\([^@]*\)@.*/\1/p') psql -h localhost -U postgres -lqt | cut -d \| -f 1 | grep -qw "$DB_NAME"; then
    echo "   Base de datos $DB_NAME existe, creando backup..."
    PGPASSWORD=$(echo "$DATABASE_URL" | sed -n 's/.*:\([^@]*\)@.*/\1/p') pg_dump -h localhost -U postgres -d "$DB_NAME" > "$BACKUP_FILE" 2>&1
    if [ $? -eq 0 ]; then
        echo "   Backup creado: $BACKUP_FILE"
        ls -lh "$BACKUP_FILE"
    else
        echo "   ADVERTENCIA: No se pudo crear el backup, pero continuando..."
    fi
else
    echo "   La base de datos $DB_NAME no existe, no se necesita backup"
fi
echo ""

# 5. Confirmar acción destructiva
echo "========================================"
echo "  ADVERTENCIA"
echo "========================================"
echo ""
echo "Este proceso va a:"
echo "  1. ELIMINAR la base de datos actual: $DB_NAME"
echo "  2. Crear una nueva base de datos vacia"
echo "  3. Importar el archivo: $SQL_FILE"
echo ""
if [ -f "$BACKUP_FILE" ]; then
    echo "   Backup guardado en: $BACKUP_FILE"
    echo ""
fi
read -p "¿Continuar? (escribe 'SI' para confirmar): " confirmacion

if [ "$confirmacion" != "SI" ]; then
    echo ""
    echo "Operacion cancelada"
    exit 0
fi
echo ""

# 6. Terminar conexiones activas
echo "5. Terminando conexiones activas a la base de datos..."
PGPASSWORD=$(echo "$DATABASE_URL" | sed -n 's/.*:\([^@]*\)@.*/\1/p') psql -h localhost -U postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" 2>/dev/null || true
sleep 2
echo "   Conexiones terminadas"
echo ""

# 7. Eliminar base de datos existente
echo "6. Eliminando base de datos existente..."
PGPASSWORD=$(echo "$DATABASE_URL" | sed -n 's/.*:\([^@]*\)@.*/\1/p') dropdb -h localhost -U postgres "$DB_NAME" 2>/dev/null || echo "   Base de datos no existia o ya fue eliminada"
echo "   Base de datos eliminada"
echo ""

# 8. Crear nueva base de datos
echo "7. Creando nueva base de datos..."
PGPASSWORD=$(echo "$DATABASE_URL" | sed -n 's/.*:\([^@]*\)@.*/\1/p') createdb -h localhost -U postgres "$DB_NAME" 2>/dev/null
if [ $? -eq 0 ]; then
    echo "   Base de datos creada"
else
    echo "   ERROR: No se pudo crear la base de datos"
    exit 1
fi
echo ""

# 9. Importar archivo SQL
echo "8. Importando archivo SQL..."
echo "   Esto puede tardar varios minutos..."
PGPASSWORD=$(echo "$DATABASE_URL" | sed -n 's/.*:\([^@]*\)@.*/\1/p') psql -h localhost -U postgres -d "$DB_NAME" -f "$SQL_FILE" > /tmp/import_24_sql.log 2>&1
IMPORT_EXIT_CODE=$?

if [ $IMPORT_EXIT_CODE -eq 0 ]; then
    echo "   Importacion completada"
else
    echo "   ADVERTENCIA: La importacion tuvo errores (codigo: $IMPORT_EXIT_CODE)"
    echo "   Revisa el log: /tmp/import_24_sql.log"
    echo ""
    echo "   Ultimas lineas del log:"
    tail -20 /tmp/import_24_sql.log
    echo ""
    read -p "¿Continuar con Prisma migrations? (S/N): " continuar
    if [ "$continuar" != "S" ] && [ "$continuar" != "s" ]; then
        echo "   Operacion cancelada"
        exit 1
    fi
fi
echo ""

# 10. Verificar importación
echo "9. Verificando importacion..."
TABLE_COUNT=$(PGPASSWORD=$(echo "$DATABASE_URL" | sed -n 's/.*:\([^@]*\)@.*/\1/p') psql -h localhost -U postgres -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
if [ ! -z "$TABLE_COUNT" ]; then
    echo "   Tablas encontradas: $TABLE_COUNT"
else
    echo "   ADVERTENCIA: No se pudieron contar las tablas"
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
    echo "  Backup guardado en: $BACKUP_FILE"
fi
echo "  Base de datos: $DB_NAME"
if [ ! -z "$TABLE_COUNT" ]; then
    echo "  Tablas: $TABLE_COUNT"
fi
echo "  Archivo importado: $SQL_FILE"
echo ""
echo "Logs disponibles:"
echo "  Importacion SQL: /tmp/import_24_sql.log"
echo "  Prisma migrations: /tmp/prisma_migrate.log"
echo "  Prisma generate: /tmp/prisma_generate.log"
echo ""
echo "Para verificar la base de datos:"
echo "  psql -h localhost -U postgres -d $DB_NAME -c '\dt'"
echo ""

