#!/bin/bash
# Script para verificar qué tablas faltan

echo "🔍 VERIFICANDO TABLAS FALTANTES"
echo "==============================="
echo ""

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

# 1. Listar todas las tablas
echo "1. Tablas en la base de datos '$DB_NAME':"
echo ""
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;" 2>/dev/null || sudo -u postgres psql -d "$DB_NAME" -c "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;"
echo ""

# 2. Contar tablas
TABLE_COUNT=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')

if [ -z "$TABLE_COUNT" ]; then
    unset PGPASSWORD
    TABLE_COUNT=$(sudo -u postgres psql -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
fi

echo "2. Total de tablas: $TABLE_COUNT"
echo ""

# 3. Verificar tablas importantes que deberían existir
echo "3. Verificando tablas importantes:"
echo ""

check_table() {
    local table=$1
    local exists=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = '$table');" 2>/dev/null | tr -d ' ')
    
    if [ -z "$exists" ]; then
        unset PGPASSWORD
        exists=$(sudo -u postgres psql -d "$DB_NAME" -t -c "SELECT EXISTS (SELECT FROM information_schema.tables WHERE table_schema = 'public' AND table_name = '$table');" 2>/dev/null | tr -d ' ')
    fi
    
    if [ "$exists" == "t" ]; then
        echo "   ✅ $table"
    else
        echo "   ❌ $table (FALTA)"
    fi
}

check_table "User"
check_table "Vehicle"
check_table "Session"
check_table "Organization"
check_table "Event"
check_table "Geofence"
check_table "Park"
check_table "Zone"
check_table "OperationalKey"
check_table "_prisma_migrations"
echo ""

unset PGPASSWORD

echo "✅ Verificación completada"
echo ""
echo "💡 Si faltan tablas:"
echo "   1. Ejecuta migraciones: cd /root/dobacksoft/backend && npx prisma migrate deploy"
echo "   2. O verifica que el backup esté completo"
echo ""
