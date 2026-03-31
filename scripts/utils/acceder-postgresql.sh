#!/bin/bash
# Script para acceder a PostgreSQL fácilmente

echo "🗄️ ACCESO A POSTGRESQL"
echo "======================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "⚠️ Ejecutando con sudo..."
    exec sudo bash "$0" "$@"
    exit $?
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

echo "📋 Configuración de conexión:"
echo "   Host: ${DB_HOST:-localhost}"
echo "   Puerto: ${DB_PORT:-5432}"
echo "   Base de datos: $DB_NAME"
echo "   Usuario: $DB_USER"
echo ""

# Intentar conectar
echo "🔌 Conectando a PostgreSQL..."
echo ""

# Si hay contraseña, usarla
if [ ! -z "$DB_PASSWORD" ] && [ "$DB_PASSWORD" != "postgres" ]; then
    export PGPASSWORD="$DB_PASSWORD"
    psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME"
else
    # Intentar sin contraseña (peer auth)
    sudo -u postgres psql -d "$DB_NAME"
fi

unset PGPASSWORD
