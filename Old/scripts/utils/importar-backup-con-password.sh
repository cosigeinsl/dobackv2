#!/bin/bash
# Script para importar backup SQL con contraseña específica

echo "📥 IMPORTAR BACKUP SQL (con contraseña)"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Por favor ejecuta como root (sudo su)"
    exit 1
fi

PROJECT_DIR="/root/dobacksoft"
BACKUP_FILE="$PROJECT_DIR/plano2411.sql"
ENV_FILE="$PROJECT_DIR/.env"

# 1. Verificar que existe el archivo de backup
echo "1. Verificando archivo de backup..."
if [ ! -f "$BACKUP_FILE" ]; then
    echo "❌ Error: No se encontró el archivo $BACKUP_FILE"
    exit 1
fi
echo "✅ Archivo encontrado: $BACKUP_FILE"
echo "   Tamaño: $(du -h "$BACKUP_FILE" | cut -f1)"
echo ""

# 2. Configurar DATABASE_URL con contraseña
echo "2. Configurando DATABASE_URL..."
DB_PASSWORD="${PGPASSWORD:-$(read -sp 'Password de PostgreSQL: ' pw && echo "$pw")}"
DB_NAME="dobacksoft"
DB_USER="postgres"
DB_HOST="localhost"
DB_PORT="5432"

DATABASE_URL="postgresql://${DB_USER}:${DB_PASSWORD}@${DB_HOST}:${DB_PORT}/${DB_NAME}"

# Actualizar .env si existe, o crear uno nuevo
if [ -f "$ENV_FILE" ]; then
    # Actualizar DATABASE_URL si existe, o añadirlo
    if grep -q "^DATABASE_URL=" "$ENV_FILE"; then
        sed -i "s|^DATABASE_URL=.*|DATABASE_URL=${DATABASE_URL}|" "$ENV_FILE"
        echo "✅ DATABASE_URL actualizado en .env"
    else
        echo "DATABASE_URL=${DATABASE_URL}" >> "$ENV_FILE"
        echo "✅ DATABASE_URL añadido a .env"
    fi
else
    echo "DATABASE_URL=${DATABASE_URL}" > "$ENV_FILE"
    echo "✅ Archivo .env creado"
fi

export DATABASE_URL
echo "   DATABASE_URL configurado"
echo ""

# 3. Verificar PostgreSQL
echo "3. Verificando PostgreSQL..."
if ! systemctl is-active --quiet postgresql; then
    echo "⚠️ PostgreSQL no está corriendo. Iniciando..."
    systemctl start postgresql
    sleep 2
fi

if systemctl is-active --quiet postgresql; then
    echo "✅ PostgreSQL está corriendo"
else
    echo "❌ Error: No se pudo iniciar PostgreSQL"
    exit 1
fi
echo ""

# 4. Verificar/Crear base de datos
echo "4. Verificando base de datos..."
export PGPASSWORD="$DB_PASSWORD"

if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" > /dev/null 2>&1; then
    echo "✅ Base de datos existe"
else
    echo "⚠️ Base de datos no existe. Creando..."
    if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d postgres -c "CREATE DATABASE $DB_NAME;" > /dev/null 2>&1; then
        echo "✅ Base de datos creada"
    else
        echo "❌ Error al crear la base de datos"
        echo "   Intentando sin contraseña (peer auth)..."
        unset PGPASSWORD
        if sudo -u postgres createdb "$DB_NAME" 2>/dev/null; then
            echo "✅ Base de datos creada con peer auth"
        else
            echo "❌ Error: No se pudo crear la base de datos"
            exit 1
        fi
    fi
fi
echo ""

# 5. Confirmar importación
echo "5. ¿Estás seguro de importar el backup?"
echo "   Esto SOBRESCRIBIRÁ todos los datos actuales en la base de datos"
echo "   Archivo: $BACKUP_FILE"
read -p "   ¿Continuar? (s/n): " confirm_import

if [[ ! $confirm_import =~ ^[Ss]$ ]]; then
    echo "❌ Importación cancelada"
    exit 0
fi
echo ""

# 6. Importar backup
echo "6. Importando backup..."
echo "   Esto puede tardar varios minutos..."
echo ""

# Configurar contraseña
export PGPASSWORD="$DB_PASSWORD"

# Intentar importar con contraseña
if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -f "$BACKUP_FILE" > /tmp/import_log.txt 2>&1; then
    echo "✅ Backup importado correctamente"
else
    # Si falla, intentar sin contraseña (peer auth)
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

# 7. Verificar datos importados
echo "7. Verificando datos importados..."
export PGPASSWORD="$DB_PASSWORD"

if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"User\";" > /tmp/user_count.txt 2>&1; then
    USER_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/user_count.txt | tr -d ' ')
    if [ ! -z "$USER_COUNT" ]; then
        echo "✅ Se encontraron $USER_COUNT usuarios"
    fi
fi

if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"Vehicle\";" > /tmp/vehicle_count.txt 2>&1; then
    VEHICLE_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/vehicle_count.txt | tr -d ' ')
    if [ ! -z "$VEHICLE_COUNT" ]; then
        echo "✅ Se encontraron $VEHICLE_COUNT vehículos"
    fi
fi

if psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"Session\";" > /tmp/session_count.txt 2>&1; then
    SESSION_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/session_count.txt | tr -d ' ')
    if [ ! -z "$SESSION_COUNT" ]; then
        echo "✅ Se encontraron $SESSION_COUNT sesiones"
    fi
fi
echo ""

# 8. Ejecutar migraciones de Prisma
echo "8. Ejecutando migraciones de Prisma..."
cd "$PROJECT_DIR/backend"
if npx prisma migrate deploy > /dev/null 2>&1; then
    echo "✅ Migraciones ejecutadas"
else
    echo "⚠️ Algunas migraciones pueden haber fallado (puede ser normal)"
fi
echo ""

# 9. Regenerar Prisma Client
echo "9. Regenerando Prisma Client..."
if npx prisma generate > /dev/null 2>&1; then
    echo "✅ Prisma Client regenerado"
else
    echo "⚠️ Error al regenerar Prisma Client"
fi
echo ""

unset PGPASSWORD

echo "✅ Importación completada!"
echo ""
echo "📋 Próximos pasos:"
echo "   1. Reiniciar el backend: pm2 restart dobacksoft-backend"
echo "   2. Verificar que funciona: curl http://localhost:9998/api/health"
echo "   3. Acceder a la aplicación: http://31.97.54.148"
echo ""
