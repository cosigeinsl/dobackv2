#!/bin/bash
# Script para importar backup SQL a la base de datos

echo "📥 IMPORTAR BACKUP SQL"
echo "======================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "❌ Por favor ejecuta como root (sudo su)"
    exit 1
fi

PROJECT_DIR="/root/dobacksoft"
BACKUP_FILE="$PROJECT_DIR/plano2411.sql"

# 1. Verificar que existe el archivo de backup
echo "1. Verificando archivo de backup..."
if [ ! -f "$BACKUP_FILE" ]; then
    echo "❌ Error: No se encontró el archivo $BACKUP_FILE"
    echo ""
    echo "💡 Archivos .sql encontrados en la raíz:"
    ls -lh /root/dobacksoft/*.sql 2>/dev/null || echo "   No se encontraron archivos .sql"
    exit 1
fi

echo "✅ Archivo encontrado: $BACKUP_FILE"
echo "   Tamaño: $(du -h "$BACKUP_FILE" | cut -f1)"
echo ""

# 2. Verificar configuración de base de datos
echo "2. Verificando configuración de base de datos..."
if [ ! -f "/root/dobacksoft/.env" ]; then
    echo "❌ Error: No se encontró /root/dobacksoft/.env"
    exit 1
fi

source /root/dobacksoft/.env
if [ -z "$DATABASE_URL" ]; then
    echo "❌ Error: DATABASE_URL no está configurado en .env"
    exit 1
fi

# Extraer información de conexión
DB_NAME=$(echo $DATABASE_URL | sed -n 's/.*\/\([^?]*\).*/\1/p')
DB_USER=$(echo $DATABASE_URL | sed -n 's/.*:\/\/\([^:]*\):.*/\1/p')
DB_PASSWORD=$(echo $DATABASE_URL | sed -n 's/.*:\/\/[^:]*:\([^@]*\)@.*/\1/p')
DB_HOST=$(echo $DATABASE_URL | sed -n 's/.*@\([^:]*\):.*/\1/p')
DB_PORT=$(echo $DATABASE_URL | sed -n 's/.*:\([0-9]*\)\/.*/\1/p')

if [ -z "$DB_NAME" ] || [ -z "$DB_USER" ]; then
    echo "❌ Error: No se pudo extraer información de DATABASE_URL"
    echo "   DATABASE_URL debe tener formato: postgresql://usuario:password@host:puerto/database"
    exit 1
fi

echo "✅ Configuración encontrada:"
echo "   Base de datos: $DB_NAME"
echo "   Usuario: $DB_USER"
echo "   Host: ${DB_HOST:-localhost}"
echo "   Puerto: ${DB_PORT:-5432}"
echo ""

# 3. Verificar que PostgreSQL está instalado
echo "3. Verificando PostgreSQL..."
if ! command -v psql &> /dev/null; then
    echo "❌ Error: psql no está instalado"
    echo "   Instala con: sudo apt install postgresql-client"
    exit 1
fi
echo "✅ PostgreSQL cliente instalado"
echo ""

# 4. Verificar conexión
echo "4. Verificando conexión a la base de datos..."
export PGPASSWORD="$DB_PASSWORD"
if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" > /dev/null 2>&1; then
    echo "✅ Conexión exitosa"
else
    echo "⚠️ No se pudo conectar a la base de datos"
    echo "   Verifica que:"
    echo "   1. PostgreSQL está corriendo: sudo systemctl status postgresql"
    echo "   2. La base de datos existe: sudo -u postgres psql -c '\\l'"
    echo "   3. El usuario tiene permisos"
    read -p "   ¿Continuar de todas formas? (s/n): " continue_import
    if [[ ! $continue_import =~ ^[Ss]$ ]]; then
        exit 1
    fi
fi
echo ""

# 5. Hacer backup de la base de datos actual (si existe)
echo "5. Haciendo backup de la base de datos actual..."
BACKUP_DIR="/root/dobacksoft/backups"
mkdir -p "$BACKUP_DIR"
BACKUP_TIMESTAMP=$(date +%Y%m%d_%H%M%S)
CURRENT_BACKUP="$BACKUP_DIR/backup_antes_import_$BACKUP_TIMESTAMP.sql"

if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" > /dev/null 2>&1; then
    echo "   Creando backup de la base de datos actual..."
    if pg_dump -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" > "$CURRENT_BACKUP" 2>/dev/null; then
        echo "✅ Backup creado: $CURRENT_BACKUP"
    else
        echo "⚠️ No se pudo crear backup (puede ser que la BD esté vacía)"
    fi
else
    echo "⚠️ No se pudo crear backup (BD no existe o no se puede conectar)"
fi
echo ""

# 6. Confirmar importación
echo "6. ¿Estás seguro de importar el backup?"
echo "   Esto SOBRESCRIBIRÁ todos los datos actuales en la base de datos"
echo "   Archivo: $BACKUP_FILE"
read -p "   ¿Continuar? (s/n): " confirm_import

if [[ ! $confirm_import =~ ^[Ss]$ ]]; then
    echo "❌ Importación cancelada"
    exit 0
fi
echo ""

# 7. Importar backup
echo "7. Importando backup..."
echo "   Esto puede tardar varios minutos..."
echo ""

# Configurar variables de entorno para psql
export PGPASSWORD="$DB_PASSWORD"

# Importar el backup
if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -f "$BACKUP_FILE" > /tmp/import_log.txt 2>&1; then
    echo "✅ Backup importado correctamente"
    echo ""
    echo "📊 Resumen de la importación:"
    tail -20 /tmp/import_log.txt
else
    echo "❌ Error al importar el backup"
    echo ""
    echo "📋 Últimas líneas del log:"
    tail -30 /tmp/import_log.txt
    echo ""
    echo "💡 Revisa el log completo en: /tmp/import_log.txt"
    exit 1
fi
echo ""

# 8. Verificar datos importados
echo "8. Verificando datos importados..."
if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"User\";" > /tmp/user_count.txt 2>&1; then
    USER_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/user_count.txt | tr -d ' ')
    if [ ! -z "$USER_COUNT" ]; then
        echo "✅ Se encontraron $USER_COUNT usuarios"
    fi
fi

if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"Vehicle\";" > /tmp/vehicle_count.txt 2>&1; then
    VEHICLE_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/vehicle_count.txt | tr -d ' ')
    if [ ! -z "$VEHICLE_COUNT" ]; then
        echo "✅ Se encontraron $VEHICLE_COUNT vehículos"
    fi
fi

if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -c "SELECT COUNT(*) FROM \"Session\";" > /tmp/session_count.txt 2>&1; then
    SESSION_COUNT=$(grep -E '^[[:space:]]*[0-9]+' /tmp/session_count.txt | tr -d ' ')
    if [ ! -z "$SESSION_COUNT" ]; then
        echo "✅ Se encontraron $SESSION_COUNT sesiones"
    fi
fi
echo ""

# 9. Ejecutar migraciones de Prisma (por si hay cambios en el schema)
echo "9. Ejecutando migraciones de Prisma (por si hay cambios)..."
cd "$PROJECT_DIR/backend"
if npx prisma migrate deploy > /dev/null 2>&1; then
    echo "✅ Migraciones ejecutadas"
else
    echo "⚠️ Algunas migraciones pueden haber fallado (puede ser normal)"
fi
echo ""

# 10. Regenerar Prisma Client
echo "10. Regenerando Prisma Client..."
if npx prisma generate > /dev/null 2>&1; then
    echo "✅ Prisma Client regenerado"
else
    echo "⚠️ Error al regenerar Prisma Client"
fi
echo ""

echo "✅ Importación completada!"
echo ""
echo "📋 Próximos pasos:"
echo "   1. Reiniciar el backend: pm2 restart dobacksoft-backend"
echo "   2. Verificar que funciona: curl http://localhost:9998/api/health"
echo "   3. Acceder a la aplicación: http://31.97.54.148"
echo ""
echo "💾 Backup anterior guardado en: $CURRENT_BACKUP"
echo ""
