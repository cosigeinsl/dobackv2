#!/bin/bash
# Script para configurar la base de datos en producción

echo "🗄️ CONFIGURACIÓN DE BASE DE DATOS"
echo "==================================="
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Por favor ejecuta como root (sudo su)"
    exit 1
fi

PROJECT_DIR="/root/dobacksoft"
BACKEND_DIR="$PROJECT_DIR/backend"

cd "$BACKEND_DIR"

# 1. Verificar que existe .env con DATABASE_URL
echo "1. Verificando configuración de base de datos..."
if [ ! -f "/root/dobacksoft/.env" ]; then
    echo "❌ Error: No se encontró /root/dobacksoft/.env"
    echo "   Crea el archivo .env con DATABASE_URL"
    exit 1
fi

source /root/dobacksoft/.env
if [ -z "$DATABASE_URL" ]; then
    echo "❌ Error: DATABASE_URL no está configurado en .env"
    exit 1
fi

echo "✅ DATABASE_URL configurado"
echo ""

# 2. Verificar conexión a PostgreSQL
echo "2. Verificando conexión a PostgreSQL..."
if command -v psql &> /dev/null; then
    # Extraer información de conexión
    DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
    DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
    DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
    DB_PORT=$(echo $DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')
    
    echo "   Base de datos: $DB_NAME"
    echo "   Usuario: $DB_USER"
    echo "   Host: $DB_HOST"
    echo "   Puerto: $DB_PORT"
    
    # Intentar conectar
    if PGPASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p') psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" > /dev/null 2>&1; then
        echo "✅ Conexión exitosa"
    else
        echo "⚠️ No se pudo verificar la conexión (puede ser normal si la BD no existe aún)"
    fi
else
    echo "⚠️ psql no está instalado, saltando verificación de conexión"
fi
echo ""

# 3. Generar Prisma Client
echo "3. Generando Prisma Client..."
if npx prisma generate > /dev/null 2>&1; then
    echo "✅ Prisma Client generado"
else
    echo "⚠️ Error al generar Prisma Client (puede ser normal si la BD no existe)"
fi
echo ""

# 4. Ejecutar migraciones
echo "4. Ejecutando migraciones de Prisma..."
echo "   Esto creará las tablas si no existen..."
if npx prisma migrate deploy; then
    echo "✅ Migraciones ejecutadas correctamente"
else
    echo "❌ Error al ejecutar migraciones"
    echo ""
    echo "💡 Si la base de datos no existe, créala primero:"
    echo "   sudo -u postgres psql"
    echo "   CREATE DATABASE dobacksoft;"
    echo "   \\q"
    exit 1
fi
echo ""

# 5. Verificar tablas creadas
echo "5. Verificando tablas creadas..."
if command -v psql &> /dev/null && [ ! -z "$DATABASE_URL" ]; then
    DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
    DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
    DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
    
    TABLE_COUNT=$(PGPASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p') psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')
    
    if [ ! -z "$TABLE_COUNT" ] && [ "$TABLE_COUNT" -gt "0" ]; then
        echo "✅ Se encontraron $TABLE_COUNT tablas en la base de datos"
    else
        echo "⚠️ No se pudieron contar las tablas"
    fi
else
    echo "⚠️ No se pudo verificar las tablas (psql no disponible)"
fi
echo ""

# 6. Verificar si hay datos
echo "6. Verificando datos iniciales..."
if command -v psql &> /dev/null && [ ! -z "$DATABASE_URL" ]; then
    DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
    DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
    DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
    
    USER_COUNT=$(PGPASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p') psql -h "$DB_HOST" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM \"User\";" 2>/dev/null | tr -d ' ')
    
    if [ ! -z "$USER_COUNT" ]; then
        if [ "$USER_COUNT" -gt "0" ]; then
            echo "✅ Se encontraron $USER_COUNT usuarios en la base de datos"
        else
            echo "⚠️ No hay usuarios en la base de datos"
            echo "   Necesitas crear un usuario administrador desde la aplicación"
        fi
    else
        echo "⚠️ No se pudo verificar usuarios"
    fi
else
    echo "⚠️ No se pudo verificar datos (psql no disponible)"
fi
echo ""

echo "✅ Configuración de base de datos completada!"
echo ""
echo "📋 Próximos pasos:"
echo "   1. Si no hay usuarios, crea uno desde: http://31.97.54.148/register"
echo "   2. O importa datos desde un backup si tienes uno"
echo "   3. Verifica que el backend puede conectarse: pm2 logs dobacksoft-backend"
echo ""
