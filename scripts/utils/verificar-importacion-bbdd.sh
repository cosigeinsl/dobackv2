#!/bin/bash
# Script para verificar la importación de la base de datos

echo "🔍 VERIFICANDO IMPORTACIÓN DE BASE DE DATOS"
echo "============================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Por favor ejecuta como root (sudo su)"
    exit 1
fi

# Cargar configuración
if [ -f "/root/dobacksoft/.env" ]; then
    source /root/dobacksoft/.env
    DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
    DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
    DB_PASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
    DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
    DB_PORT=$(echo $DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
else
    DB_NAME="dobacksoft"
    DB_USER="postgres"
    DB_PASSWORD="${PGPASSWORD:?Error: set PGPASSWORD or DATABASE_URL}"
    DB_HOST="localhost"
    DB_PORT="5432"
fi

export PGPASSWORD="$DB_PASSWORD"

# 1. Listar todas las bases de datos
echo "1. Bases de datos existentes en PostgreSQL:"
echo ""
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d postgres -c "\l" 2>/dev/null || sudo -u postgres psql -c "\l"
echo ""

# 2. Verificar tamaño de la base de datos
echo "2. Tamaño de la base de datos '$DB_NAME':"
echo ""
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d postgres -c "SELECT pg_size_pretty(pg_database_size('$DB_NAME')) as size;" 2>/dev/null || sudo -u postgres psql -c "SELECT pg_size_pretty(pg_database_size('$DB_NAME')) as size;"
echo ""

# 3. Contar registros en tablas principales
echo "3. Registros en tablas principales de '$DB_NAME':"
echo ""

# Función para contar registros
count_records() {
    local table=$1
    local count=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM \"$table\";" 2>/dev/null | tr -d ' ')
    if [ ! -z "$count" ] && [ "$count" != "ERROR" ]; then
        echo "   $table: $count registros"
    else
        # Intentar sin contraseña
        count=$(sudo -u postgres psql -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM \"$table\";" 2>/dev/null | tr -d ' ')
        if [ ! -z "$count" ]; then
            echo "   $table: $count registros"
        else
            echo "   $table: No se pudo contar"
        fi
    fi
}

count_records "User"
count_records "Vehicle"
count_records "Session"
count_records "Organization"
count_records "Event"
echo ""

# 4. Verificar fecha de última modificación
echo "4. Fecha de última sesión (si existe):"
echo ""
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT MAX(\"createdAt\") as ultima_sesion FROM \"Session\";" 2>/dev/null || sudo -u postgres psql -d "$DB_NAME" -c "SELECT MAX(\"createdAt\") as ultima_sesion FROM \"Session\";" 2>/dev/null || echo "   No se pudo obtener"
echo ""

# 5. Verificar si hay múltiples bases de datos con nombres similares
echo "5. Buscando bases de datos con nombres similares:"
echo ""
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d postgres -c "SELECT datname FROM pg_database WHERE datname LIKE '%doback%' ORDER BY datname;" 2>/dev/null || sudo -u postgres psql -c "SELECT datname FROM pg_database WHERE datname LIKE '%doback%' ORDER BY datname;" 2>/dev/null
echo ""

# 6. Verificar archivo de backup
echo "6. Verificando archivo de backup:"
if [ -f "/root/dobacksoft/plano2411.sql" ]; then
    BACKUP_SIZE=$(du -h /root/dobacksoft/plano2411.sql | cut -f1)
    BACKUP_DATE=$(stat -c %y /root/dobacksoft/plano2411.sql | cut -d' ' -f1)
    echo "   ✅ Archivo encontrado: plano2411.sql"
    echo "   Tamaño: $BACKUP_SIZE"
    echo "   Fecha: $BACKUP_DATE"
else
    echo "   ❌ Archivo plano2411.sql no encontrado"
fi
echo ""

# 7. Verificar cuándo se importó (si hay tabla de migraciones)
echo "7. Verificando migraciones de Prisma:"
echo ""
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY finished_at DESC LIMIT 5;" 2>/dev/null || sudo -u postgres psql -d "$DB_NAME" -c "SELECT migration_name, finished_at FROM _prisma_migrations ORDER BY finished_at DESC LIMIT 5;" 2>/dev/null || echo "   No se encontró tabla de migraciones"
echo ""

unset PGPASSWORD

echo "✅ Verificación completada"
echo ""
echo "💡 Si ves datos antiguos:"
echo "   1. Verifica que estás conectado a la base de datos correcta"
echo "   2. Verifica que la importación se completó: bash scripts/utils/importar-backup-con-password.sh"
echo "   3. Si hay múltiples bases de datos, elimina la antigua: sudo -u postgres dropdb dobacksoft_old"
echo ""
