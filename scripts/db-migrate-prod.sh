#!/bin/bash
# =============================================================================
# Diagnóstico y utilidades para migraciones de Prisma en producción
# Uso: ./scripts/db-migrate-prod.sh [status|migrate|sync|diagnose]
# =============================================================================

set -euo pipefail

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuración
APP_DIR="/opt/dobacksoft"
TIMEOUT=600  # 10 minutos para migraciones pesadas

# Funciones
log_info() { echo -e "${BLUE}ℹ️  $1${NC}"; }
log_success() { echo -e "${GREEN}✅ $1${NC}"; }
log_warn() { echo -e "${YELLOW}⚠️  $1${NC}"; }
log_error() { echo -e "${RED}❌ $1${NC}"; }

check_prerequisites() {
    log_info "Verificando prerequisitos..."
    
    if [ ! -d "$APP_DIR" ]; then
        log_error "Directorio $APP_DIR no existe"
        exit 1
    fi
    
    cd "$APP_DIR"
    
    if [ ! -f "docker-compose.yml" ]; then
        log_error "docker-compose.yml no encontrado en $APP_DIR"
        exit 1
    fi
    
    # Verificar que los contenedores de infraestructura estén corriendo
    if ! docker compose ps | grep -q "dobacksoft-db"; then
        log_warn "La base de datos no está corriendo. Intentando levantarla..."
        docker compose up -d db redis
        sleep 5
    fi
    
    log_success "Prerequisitos OK"
}

show_status() {
    log_info "Estado de migraciones de Prisma:"
    echo ""
    cd "$APP_DIR"
    docker compose run --rm backend npx prisma@6 migrate status --schema=prisma/schema.prisma || true
    echo ""
    
    # Verificar conexión a la base de datos
    log_info "Verificando conexión a PostgreSQL:"
    docker compose exec -T db pg_isready -U postgres -d dobacksoft || log_error "PostgreSQL no responde"
    
    # Mostrar tamaño de la base de datos
    log_info "Tamaño de la base de datos:"
    docker compose exec -T db psql -U postgres -d dobacksoft -c "SELECT pg_size_pretty(pg_database_size('dobacksoft'));" || true
    
    # Mostrar tablas más grandes (pueden causar timeouts al crear índices)
    log_info "Tablas más grandes (pueden causar timeouts al crear índices):"
    docker compose exec -T db psql -U postgres -d dobacksoft -c "
        SELECT schemaname, tablename, pg_size_pretty(pg_total_relation_size(schemaname||'.'||tablename)) AS size
        FROM pg_tables
        WHERE schemaname = 'public'
        ORDER BY pg_total_relation_size(schemaname||'.'||tablename) DESC
        LIMIT 10;
    " || true
}

run_migrate() {
    log_info "Ejecutando migraciones de Prisma (timeout: ${TIMEOUT}s)..."
    cd "$APP_DIR"
    
    if timeout $TIMEOUT docker compose run --rm backend npx prisma@6 migrate deploy --schema=prisma/schema.prisma; then
        log_success "Migraciones aplicadas correctamente"
    else
        EXIT_CODE=$?
        if [ $EXIT_CODE -eq 124 ]; then
            log_error "TIMEOUT: Las migraciones tardaron más de $TIMEOUT segundos"
            log_info "Esto suele pasar al crear índices en tablas grandes."
            log_info "Puedes monitorear el progreso con: watch -n 2 'docker compose exec db psql -U postgres -d dobacksoft -c \"SELECT * FROM pg_stat_activity WHERE state = active;\"'"
        else
            log_error "Las migraciones fallaron con código $EXIT_CODE"
        fi
        exit 1
    fi
}

run_sync_migration() {
    log_info "Aplicando migración sync_production_schema (puede tardar varios minutos)..."
    log_warn "Esta migración crea índices que pueden tardar en tablas grandes"
    cd "$APP_DIR"
    
    if timeout $TIMEOUT docker compose run --rm backend npx prisma@6 db execute --file prisma/migrations/20260303160000_sync_production_schema/migration.sql --schema=prisma/schema.prisma; then
        log_success "Sync migration aplicada correctamente"
    else
        EXIT_CODE=$?
        if [ $EXIT_CODE -eq 124 ]; then
            log_error "TIMEOUT: La sync migration tardó más de $TIMEOUT segundos"
            log_info "Esto es normal al crear índices en tablas grandes."
        else
            log_error "Sync migration falló con código $EXIT_CODE"
        fi
        exit 1
    fi
}

diagnose() {
    log_info "Diagnóstico completo del sistema..."
    echo ""
    
    # Estado de contenedores
    log_info "Estado de contenedores:"
    cd "$APP_DIR"
    docker compose ps || true
    echo ""
    
    # Uso de recursos
    log_info "Uso de recursos del VPS:"
    free -h 2>/dev/null || echo "Memoria: $(docker system info 2>/dev/null | grep 'Total Memory' || echo 'N/A')"
    df -h /opt 2>/dev/null | tail -1 || true
    echo ""
    
    # Estado de migraciones
    show_status
    echo ""
    
    # Verificar si hay bloqueos en la base de datos
    log_info "Verificando bloqueos en PostgreSQL:"
    docker compose exec -T db psql -U postgres -d dobacksoft -c "
        SELECT blocked_locks.pid AS blocked_pid,
               blocked_activity.usename AS blocked_user,
               blocking_locks.pid AS blocking_pid,
               blocking_activity.usename AS blocking_user,
               blocked_activity.query AS blocked_statement,
               blocking_activity.query AS blocking_statement
        FROM pg_catalog.pg_locks blocked_locks
        JOIN pg_catalog.pg_stat_activity blocked_activity ON blocked_activity.pid = blocked_locks.pid
        JOIN pg_catalog.pg_locks blocking_locks ON blocking_locks.locktype = blocked_locks.locktype
            AND blocking_locks.relation = blocked_locks.relation
            AND blocking_locks.pid != blocked_locks.pid
        JOIN pg_catalog.pg_stat_activity blocking_activity ON blocking_activity.pid = blocking_locks.pid
        WHERE NOT blocked_locks.granted;
    " 2>/dev/null || log_info "No se detectaron bloqueos"
    echo ""
    
    # Verificar logs recientes del backend
    log_info "Logs recientes del backend (últimas 20 líneas):"
    docker compose logs --tail=20 backend 2>/dev/null || log_warn "No se pudieron obtener logs del backend"
}

# Main
main() {
    COMMAND=${1:-status}
    
    case "$COMMAND" in
        status)
            check_prerequisites
            show_status
            ;;
        migrate)
            check_prerequisites
            run_migrate
            ;;
        sync)
            check_prerequisites
            run_sync_migration
            ;;
        diagnose)
            check_prerequisites
            diagnose
            ;;
        help|--help|-h)
            echo "Uso: $0 [comando]"
            echo ""
            echo "Comandos:"
            echo "  status    - Muestra el estado de las migraciones"
            echo "  migrate   - Ejecuta las migraciones de Prisma"
            echo "  sync      - Ejecuta la migración sync_production_schema"
            echo "  diagnose  - Diagnóstico completo del sistema"
            echo "  help      - Muestra esta ayuda"
            echo ""
            echo "Ejemplos:"
            echo "  $0 status"
            echo "  $0 migrate"
            echo "  $0 diagnose"
            ;;
        *)
            log_error "Comando desconocido: $COMMAND"
            echo "Usa '$0 help' para ver los comandos disponibles"
            exit 1
            ;;
    esac
}

main "$@"
