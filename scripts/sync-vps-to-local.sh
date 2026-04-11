#!/bin/bash
###############################################################################
# SYNC: VPS -> LOCAL Daily
# 
# Sincroniza datos del VPS de producción al entorno local diariamente.
# Mantiene local = producción para testing y desarrollo.
#
# Usage: ./sync-vps-to-local.sh [dry-run]
#   dry-run: Solo muestra qué se haría sin ejecutar
#
# Cron: 0 6 * * * (6:00 AM daily)
###############################################################################

set -e

# Configuración
VPS_HOST="dobacksoft-vps"
VPS_DATA_DIR="/home/cosigein/datos"
LOCAL_DATA_DIR="/Users/antoniohermoso/repos/dobackv2/data/datosDoback"
LOG_FILE="/Users/antoniohermoso/repos/dobackv2/scripts/logs/sync-vps-$(date +%Y%m%d).log"

# Colors
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

log() {
    echo -e "[$(date '+%Y-%m-%d %H:%M:%S')] $1" | tee -a "$LOG_FILE"
}

warn() {
    echo -e "${YELLOW}[WARN]${NC} $1" | tee -a "$LOG_FILE"
}

error() {
    echo -e "${RED}[ERROR]${NC} $1" | tee -a "$LOG_FILE"
}

success() {
    echo -e "${GREEN}[OK]${NC} $1" | tee -a "$LOG_FILE"
}

# Verificar conexión SSH
check_connection() {
    log "Verificando conexión al VPS..."
    if ssh -o ConnectTimeout=10 $VPS_HOST "echo 'OK'" > /dev/null 2>&1; then
        success "Conexión al VPS establecida"
        return 0
    else
        error "No se puede conectar al VPS"
        return 1
    fi
}

# Verificar espacio en disco local
check_disk_space() {
    log "Verificando espacio en disco local..."
    local available=$(df -BG /Users/antoniohermoso | awk 'NR==2 {print $4}' | sed 's/G//')
    if [ "$available" -lt 50 ]; then
        warn "Espacio disponible bajo: ${available}GB"
        return 1
    fi
    success "Espacio disponible: ${available}GB"
    return 0
}

# Sincronizar datos de vehículos (carpetas)
sync_vehicle_data() {
    local dry_run=$1
    log "Sincronizando datos de vehículos..."
    
    local rsync_opts="-avz --progress --delete"
    if [ "$dry_run" = "dry-run" ]; then
        rsync_opts="$rsync_opts --dry-run"
        log "MODO DRY-RUN - No se realizará ninguna transferencia"
    fi
    
    # Sincronizar carpeta de datos
    if ssh $VPS_HOST "test -d $VPS_DATA_DIR" 2>/dev/null; then
        log "  → Sincronizando $VPS_DATA_DIR -> $LOCAL_DATA_DIR"
        rsync $rsync_opts \
            --exclude '.DS_Store' \
            --exclude '*.tmp' \
            $VPS_HOST:$VPS_DATA_DIR/ \
            $LOCAL_DATA_DIR/ 2>&1 | tee -a "$LOG_FILE"
        success "Datos de vehículos sincronizados"
    else
        warn "Carpeta de datos del VPS no existe o está vacía"
    fi
}

# Sincronizar base de datos (opcional - usar con cuidado)
sync_database() {
    local dry_run=$1
    log "ADVERTENCIA: Sincronización de DB deshabilitada por seguridad"
    log "  Para sincronizar DB, ejecutar manualmente:"
    log "  ssh dobacksoft-vps 'docker exec dobacksoft-db pg_dump -U postgres dobacksoft' > backup.sql"
    log "  psql -U postgres -d dobacksoft < backup.sql"
}

# Verificar integridad después de sync
verify_sync() {
    log "Verificando integridad de datos sincronizados..."
    
    local vehicle_count=$(find $LOCAL_DATA_DIR -maxdepth 1 -type d -name "doback*" | wc -l)
    local total_files=$(find $LOCAL_DATA_DIR -type f -name "*.txt" 2>/dev/null | wc -l)
    
    log "  → Vehículos encontrados: $vehicle_count"
    log "  → Archivos de datos: $total_files"
    
    if [ "$total_files" -gt 0 ]; then
        success "Verificación passed"
        return 0
    else
        warn "No se encontraron archivos de datos"
        return 1
    fi
}

# Generar reporte
generate_report() {
    local status=$1
    log "═══════════════════════════════════════════════════════════════"
    log "REPORTE DE SINCRONIZACIÓN"
    log "═══════════════════════════════════════════════════════════════"
    log "Fecha: $(date)"
    log "VPS: $VPS_HOST"
    log "Estado: $status"
    log "Datos locales: $LOCAL_DATA_DIR"
    log "═══════════════════════════════════════════════════════════════"
}

# Main
main() {
    local dry_run=""
    
    if [ "$1" = "dry-run" ]; then
        dry_run="dry-run"
        warn "Ejecutando en modo DRY-RUN"
    fi
    
    log "═══════════════════════════════════════════════════════════════"
    log "INICIO: SincRONIZACIÓN VPS -> LOCAL"
    log "═══════════════════════════════════════════════════════════════"
    
    # Verificaciones previas
    check_connection || { error "Falló verificación de conexión"; exit 1; }
    
    # Crear directorio de logs si no existe
    mkdir -p "$(dirname "$LOG_FILE")"
    
    # Ejecutar sync
    sync_vehicle_data "$dry_run"
    verify_sync
    
    generate_report "COMPLETADO"
    success "Sincronización finalizada"
}

main "$@"