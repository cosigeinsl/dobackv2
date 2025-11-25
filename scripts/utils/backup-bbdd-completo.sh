#!/bin/bash
# Script para hacer backup completo de la base de datos
# Ubicación: /root/dobacksoft/scripts/utils/backup-bbdd-completo.sh

DB_NAME="dobacksoft"
BACKUP_DIR="/root/dobacksoft/backups"
TIMESTAMP=$(date +%Y%m%d_%H%M%S)
BACKUP_FILE="$BACKUP_DIR/dobacksoft_backup_${TIMESTAMP}.sql"
BACKUP_FILE_COMPRESSED="${BACKUP_FILE}.gz"

echo "========================================"
echo "  BACKUP COMPLETO DE BASE DE DATOS"
echo "========================================"
echo ""

# Verificar que estamos como root
if [ "$EUID" -ne 0 ]; then 
    echo "Este script debe ejecutarse como root"
    exit 1
fi

# 1. Verificar DATABASE_URL
echo "1. Verificando DATABASE_URL..."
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

# 2. Crear directorio de backups
echo "2. Creando directorio de backups..."
mkdir -p "$BACKUP_DIR"
echo "   Directorio: $BACKUP_DIR"
echo ""

# 3. Extraer credenciales de DATABASE_URL
# Formato: postgresql://usuario:password@host:puerto/database
DB_USER=$(echo "$DATABASE_URL" | sed -n 's|.*://\([^:]*\):.*|\1|p')
DB_PASSWORD=$(echo "$DATABASE_URL" | sed -n 's|.*://[^:]*:\([^@]*\)@.*|\1|p')
DB_HOST=$(echo "$DATABASE_URL" | sed -n 's|.*@\([^:]*\):.*|\1|p')
DB_PORT=$(echo "$DATABASE_URL" | sed -n 's|.*@[^:]*:\([^/]*\)/.*|\1|p')

if [ -z "$DB_USER" ] || [ -z "$DB_PASSWORD" ]; then
    echo "   ERROR: No se pudieron extraer credenciales de DATABASE_URL"
    exit 1
fi

echo "   Usuario: $DB_USER"
echo "   Host: ${DB_HOST:-localhost}"
echo "   Puerto: ${DB_PORT:-5432}"
echo "   Base de datos: $DB_NAME"
echo ""

# 4. Verificar que la base de datos existe
echo "3. Verificando que la base de datos existe..."
export PGPASSWORD="$DB_PASSWORD"
if psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -lqt | cut -d \| -f 1 | grep -qw "$DB_NAME"; then
    echo "   Base de datos $DB_NAME encontrada"
else
    echo "   ERROR: Base de datos $DB_NAME no existe"
    exit 1
fi
echo ""

# 5. Verificar tamaño de la base de datos antes del backup
echo "4. Verificando tamano de la base de datos..."
DB_SIZE=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT pg_size_pretty(pg_database_size('$DB_NAME'));" 2>/dev/null | tr -d ' ')
TABLE_COUNT=$(psql -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema = 'public';" 2>/dev/null | tr -d ' ')

if [ ! -z "$DB_SIZE" ]; then
    echo "   Tamano de la base de datos: $DB_SIZE"
fi
if [ ! -z "$TABLE_COUNT" ]; then
    echo "   Numero de tablas: $TABLE_COUNT"
fi
echo ""

# 6. Hacer backup completo
echo "5. Creando backup completo..."
echo "   Esto puede tardar varios minutos dependiendo del tamano de la base de datos..."
echo ""

# Backup con formato SQL plano - SIN --create para evitar problemas
# Usar --data-only NO, queremos esquema + datos
# Usar --schema-only NO, queremos todo
pg_dump -h "${DB_HOST:-localhost}" -p "${DB_PORT:-5432}" -U "$DB_USER" -d "$DB_NAME" \
    --verbose \
    --clean \
    --if-exists \
    --no-owner \
    --no-privileges \
    --format=plain \
    --file="$BACKUP_FILE" 2>&1 | tee /tmp/backup_${TIMESTAMP}.log

BACKUP_EXIT_CODE=$?

if [ $BACKUP_EXIT_CODE -eq 0 ]; then
    echo ""
    echo "   Backup SQL creado: $BACKUP_FILE"
    
    # Obtener tamaño del archivo
    BACKUP_SIZE=$(du -h "$BACKUP_FILE" | cut -f1)
    echo "   Tamano: $BACKUP_SIZE"
    echo ""
    
    # 7. Comprimir backup
    echo "6. Comprimiendo backup..."
    gzip -c "$BACKUP_FILE" > "$BACKUP_FILE_COMPRESSED"
    if [ $? -eq 0 ]; then
        COMPRESSED_SIZE=$(du -h "$BACKUP_FILE_COMPRESSED" | cut -f1)
        echo "   Backup comprimido: $BACKUP_FILE_COMPRESSED"
        echo "   Tamano comprimido: $COMPRESSED_SIZE"
        
        # Calcular ratio de compresión
        ORIGINAL_SIZE_BYTES=$(stat -f%z "$BACKUP_FILE" 2>/dev/null || stat -c%s "$BACKUP_FILE" 2>/dev/null)
        COMPRESSED_SIZE_BYTES=$(stat -f%z "$BACKUP_FILE_COMPRESSED" 2>/dev/null || stat -c%s "$BACKUP_FILE_COMPRESSED" 2>/dev/null)
        if [ ! -z "$ORIGINAL_SIZE_BYTES" ] && [ ! -z "$COMPRESSED_SIZE_BYTES" ] && [ "$ORIGINAL_SIZE_BYTES" -gt 0 ]; then
            RATIO=$(echo "scale=1; (1 - $COMPRESSED_SIZE_BYTES / $ORIGINAL_SIZE_BYTES) * 100" | bc 2>/dev/null || echo "N/A")
            echo "   Ratio de compresion: ${RATIO}%"
        fi
        
        # Eliminar archivo sin comprimir para ahorrar espacio
        rm -f "$BACKUP_FILE"
        echo "   Archivo sin comprimir eliminado (ahorro de espacio)"
    else
        echo "   ADVERTENCIA: No se pudo comprimir el backup"
    fi
    echo ""
    
    # 8. Verificar integridad del backup
    echo "7. Verificando integridad del backup..."
    if [ -f "$BACKUP_FILE_COMPRESSED" ]; then
        if gzip -t "$BACKUP_FILE_COMPRESSED" 2>/dev/null; then
            echo "   Backup comprimido valido"
        else
            echo "   ERROR: Backup comprimido corrupto"
        fi
    elif [ -f "$BACKUP_FILE" ]; then
        echo "   Backup SQL valido"
    fi
    echo ""
    
    # 9. Listar backups disponibles
    echo "8. Backups disponibles en $BACKUP_DIR:"
    ls -lth "$BACKUP_DIR"/*.sql* 2>/dev/null | head -10 | awk '{print "   " $9 " (" $5 ")"}'
    echo ""
    
    echo "========================================"
    echo "  BACKUP COMPLETADO"
    echo "========================================"
    echo ""
    echo "Archivo de backup:"
    if [ -f "$BACKUP_FILE_COMPRESSED" ]; then
        echo "  $BACKUP_FILE_COMPRESSED"
        echo "  Tamano: $COMPRESSED_SIZE"
    else
        echo "  $BACKUP_FILE"
        echo "  Tamano: $BACKUP_SIZE"
    fi
    echo ""
    echo "Para restaurar este backup:"
    echo "  gunzip -c $BACKUP_FILE_COMPRESSED | psql -h localhost -U $DB_USER -d $DB_NAME"
    echo ""
    echo "O usar el script de importacion:"
    echo "  bash scripts/utils/importar-backup-sql.sh"
    echo ""
    
else
    echo ""
    echo "   ERROR: El backup fallo (codigo: $BACKUP_EXIT_CODE)"
    echo ""
    echo "   Revisando logs..."
    tail -20 /tmp/backup_${TIMESTAMP}.log
    echo ""
    exit 1
fi

unset PGPASSWORD

