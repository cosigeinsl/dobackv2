#!/bin/bash
# Script para reimportar el backup eliminando la base de datos antigua

echo "🔄 REIMPORTAR BACKUP COMPLETO"
echo "=============================="
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Por favor ejecuta como root (sudo su)"
    exit 1
fi

PROJECT_DIR="/root/dobacksoft"
BACKUP_FILE="$PROJECT_DIR/plano2411.sql"
ENV_FILE="$PROJECT_DIR/.env"

# 1. Verificar archivo de backup
echo "1. Verificando archivo de backup..."
if [ ! -f "$BACKUP_FILE" ]; then
    echo "❌ Error: No se encontró el archivo $BACKUP_FILE"
    exit 1
fi
echo "✅ Archivo encontrado: $BACKUP_FILE"
echo "   Tamaño: $(du -h "$BACKUP_FILE" | cut -f1)"
echo ""

# 2. Cargar configuración
echo "2. Cargando configuración..."
if [ -f "$ENV_FILE" ]; then
    source "$ENV_FILE"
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

echo "✅ Configuración:"
echo "   Base de datos: $DB_NAME"
echo "   Usuario: $DB_USER"
echo "   Host: ${DB_HOST:-localhost}"
echo "   Puerto: ${DB_PORT:-5432}"
echo ""

# 3. Verificar cuántas tablas tiene actualmente
echo "3. Verificando tablas actuales..."
export PGPASSWORD="$DB_PASSWORD"

TABLE_COUNT=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')

if [ -z "$TABLE_COUNT" ]; then
    # Intentar sin contraseña
    unset PGPASSWORD
    TABLE_COUNT=$(sudo -u postgres psql -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
fi

if [ ! -z "$TABLE_COUNT" ]; then
    echo "   Tablas actuales: $TABLE_COUNT"
    if [ "$TABLE_COUNT" -lt "50" ]; then
        echo "   ⚠️ Tiene pocas tablas (probablemente la base de datos antigua)"
    else
        echo "   ✅ Tiene suficientes tablas (probablemente ya está actualizada)"
    fi
else
    echo "   ⚠️ No se pudo contar las tablas"
    TABLE_COUNT="0"
fi
echo ""

# 4. Confirmar eliminación
echo "4. ⚠️ ADVERTENCIA: Esto eliminará la base de datos actual y creará una nueva"
echo "   Base de datos: $DB_NAME"
echo "   Tablas actuales: $TABLE_COUNT"
echo ""
read -p "¿Estás seguro de continuar? (escribe 'SI' para confirmar): " confirm_delete

if [ "$confirm_delete" != "SI" ]; then
    echo "❌ Operación cancelada"
    exit 0
fi
echo ""

# 5. Detener conexiones activas
echo "5. Deteniendo conexiones activas..."
export PGPASSWORD="$DB_PASSWORD"
psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" > /dev/null 2>&1 || sudo -u postgres psql -d postgres -c "SELECT pg_terminate_backend(pid) FROM pg_stat_activity WHERE datname = '$DB_NAME' AND pid <> pg_backend_pid();" > /dev/null 2>&1
echo "✅ Conexiones detenidas"
echo ""

# 6. Eliminar base de datos antigua
echo "6. Eliminando base de datos antigua..."
if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d postgres -c "DROP DATABASE IF EXISTS \"$DB_NAME\";" > /dev/null 2>&1; then
    echo "✅ Base de datos eliminada"
else
    # Intentar sin contraseña
    unset PGPASSWORD
    if sudo -u postgres psql -d postgres -c "DROP DATABASE IF EXISTS \"$DB_NAME\";" > /dev/null 2>&1; then
        echo "✅ Base de datos eliminada"
    else
        echo "❌ Error al eliminar la base de datos"
        exit 1
    fi
fi
echo ""

# 7. Crear base de datos nueva
echo "7. Creando base de datos nueva..."
export PGPASSWORD="$DB_PASSWORD"
if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d postgres -c "CREATE DATABASE \"$DB_NAME\";" > /dev/null 2>&1; then
    echo "✅ Base de datos creada"
else
    unset PGPASSWORD
    if sudo -u postgres psql -d postgres -c "CREATE DATABASE \"$DB_NAME\";" > /dev/null 2>&1; then
        echo "✅ Base de datos creada"
    else
        echo "❌ Error al crear la base de datos"
        exit 1
    fi
fi
echo ""

# 8. Importar backup
echo "8. Importando backup..."
echo "   Esto puede tardar varios minutos..."
echo ""

export PGPASSWORD="$DB_PASSWORD"

# Intentar importar con contraseña
if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -f "$BACKUP_FILE" > /tmp/import_log.txt 2>&1; then
    echo "✅ Backup importado correctamente"
else
    # Si falla, intentar sin contraseña
    echo "⚠️ Fallo con contraseña. Intentando con peer auth..."
    unset PGPASSWORD
    
    if sudo -u postgres psql -d "$DB_NAME" -f "$BACKUP_FILE" > /tmp/import_log.txt 2>&1; then
        echo "✅ Backup importado correctamente (peer auth)"
    else
        echo "❌ Error al importar el backup"
        echo ""
        echo "📋 Últimas líneas del log:"
        tail -30 /tmp/import_log.txt
        echo ""
        echo "💡 Revisa el log completo en: /tmp/import_log.txt"
        exit 1
    fi
fi
echo ""

# 9. Verificar tablas importadas
echo "9. Verificando tablas importadas..."
export PGPASSWORD="$DB_PASSWORD"

NEW_TABLE_COUNT=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')

if [ -z "$NEW_TABLE_COUNT" ]; then
    unset PGPASSWORD
    NEW_TABLE_COUNT=$(sudo -u postgres psql -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
fi

if [ ! -z "$NEW_TABLE_COUNT" ]; then
    echo "   Tablas después de importar: $NEW_TABLE_COUNT"
    if [ "$NEW_TABLE_COUNT" -ge "50" ]; then
        echo "   ✅ Importación exitosa (tiene $NEW_TABLE_COUNT tablas)"
    else
        echo "   ⚠️ Solo tiene $NEW_TABLE_COUNT tablas (esperábamos ~61)"
    fi
else
    echo "   ⚠️ No se pudo contar las tablas"
fi
echo ""

# 10. Verificar datos
echo "10. Verificando datos importados..."
export PGPASSWORD="$DB_PASSWORD"

if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"User\";" > /tmp/user_count.txt 2>&1; then
    USER_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/user_count.txt | tr -d ' ')
    if [ ! -z "$USER_COUNT" ]; then
        echo "   ✅ Usuarios: $USER_COUNT"
    fi
fi

if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"Vehicle\";" > /tmp/vehicle_count.txt 2>&1; then
    VEHICLE_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/vehicle_count.txt | tr -d ' ')
    if [ ! -z "$VEHICLE_COUNT" ]; then
        echo "   ✅ Vehículos: $VEHICLE_COUNT"
    fi
fi

if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"Session\";" > /tmp/session_count.txt 2>&1; then
    SESSION_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/session_count.txt | tr -d ' ')
    if [ ! -z "$SESSION_COUNT" ]; then
        echo "   ✅ Sesiones: $SESSION_COUNT"
    fi
fi
echo ""

# 11. Ejecutar migraciones de Prisma
echo "11. Ejecutando migraciones de Prisma..."
cd "$PROJECT_DIR/backend"
if npx prisma migrate deploy > /dev/null 2>&1; then
    echo "✅ Migraciones ejecutadas"
else
    echo "⚠️ Algunas migraciones pueden haber fallado (puede ser normal)"
fi
echo ""

# 12. Regenerar Prisma Client
echo "12. Regenerando Prisma Client..."
if npx prisma generate > /dev/null 2>&1; then
    echo "✅ Prisma Client regenerado"
else
    echo "⚠️ Error al regenerar Prisma Client"
fi
echo ""

unset PGPASSWORD

echo "✅ Reimportación completada!"
echo ""
echo "📋 Resumen:"
echo "   Tablas antes: $TABLE_COUNT"
echo "   Tablas después: $NEW_TABLE_COUNT"
echo ""
echo "📋 Próximos pasos:"
echo "   1. Reiniciar el backend: pm2 restart dobacksoft-backend"
echo "   2. Verificar que funciona: curl http://localhost:9998/api/health"
echo "   3. Acceder a la aplicación: http://31.97.54.148"
echo ""
