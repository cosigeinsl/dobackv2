#!/usr/bin/env bash
# DobackSoft V3 — Inicio completo (macOS)
# Uso: ./iniciar.sh [--stop]

set -euo pipefail

# ─── Colores ────────────────────────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
GRAY='\033[0;37m'
BOLD='\033[1m'
NC='\033[0m'

# ─── Rutas ──────────────────────────────────────────────────────────────────
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_ROOT/backend"
FRONTEND_DIR="$PROJECT_ROOT/frontend"
LOG_DIR="/tmp/dobacksoft"
BACKEND_LOG="$LOG_DIR/backend.log"
FRONTEND_LOG="$LOG_DIR/frontend.log"
PID_FILE="$LOG_DIR/pids"

BACKEND_PORT=9998
FRONTEND_PORT=5174

# ─── Helpers ────────────────────────────────────────────────────────────────
ok()   { echo -e "  ${GREEN}✓${NC}  $*"; }
warn() { echo -e "  ${YELLOW}⚠${NC}  $*"; }
err()  { echo -e "  ${RED}✗${NC}  $*"; }
info() { echo -e "  ${GRAY}·${NC}  $*"; }

banner() {
  echo ""
  echo -e "${CYAN}${BOLD}═══════════════════════════════════════════${NC}"
  echo -e "${CYAN}${BOLD}  $1${NC}"
  echo -e "${CYAN}${BOLD}═══════════════════════════════════════════${NC}"
  echo ""
}

section() {
  echo -e "${YELLOW}${BOLD}[$1] $2${NC}"
}

# ─── --stop ─────────────────────────────────────────────────────────────────
if [[ "${1:-}" == "--stop" ]]; then
  banner "DOBACKSOFT V3 — DETENER"

  if [[ -f "$PID_FILE" ]]; then
    while IFS= read -r pid; do
      if kill -0 "$pid" 2>/dev/null; then
        kill "$pid" 2>/dev/null && ok "Proceso $pid detenido" || warn "No se pudo detener $pid"
      fi
    done < "$PID_FILE"
    rm -f "$PID_FILE"
  else
    warn "No hay PIDs registrados en $PID_FILE"
  fi

  # Liberar puertos por si acaso
  for PORT in $BACKEND_PORT $FRONTEND_PORT; do
    PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
    if [[ -n "$PIDS" ]]; then
      # shellcheck disable=SC2086
      kill -9 $PIDS 2>/dev/null || true
      ok "Puerto $PORT liberado"
    fi
  done

  echo ""
  ok "Sistema detenido."
  echo ""
  exit 0
fi

# ─── Inicio ─────────────────────────────────────────────────────────────────
banner "DOBACKSOFT V3 — INICIO"

mkdir -p "$LOG_DIR"
: > "$PID_FILE"   # reset PID file

# ─── [1] Docker Desktop ─────────────────────────────────────────────────────
section 1 "Docker Desktop"

if ! docker info >/dev/null 2>&1; then
  warn "Docker no está corriendo. Intentando iniciar Docker Desktop..."
  open -a Docker 2>/dev/null || { err "No se pudo abrir Docker Desktop. Instalalo desde https://www.docker.com"; exit 1; }

  echo -e "  ${GRAY}Esperando que Docker esté listo${NC}"
  DOCKER_WAIT=0
  until docker info >/dev/null 2>&1; do
    if [[ $DOCKER_WAIT -ge 60 ]]; then
      err "Docker tardó más de 60s en iniciar. Abrilo manualmente."
      exit 1
    fi
    printf "."
    sleep 2
    DOCKER_WAIT=$((DOCKER_WAIT + 2))
  done
  echo ""
  ok "Docker Desktop listo"
else
  ok "Docker Desktop ya está corriendo"
fi
echo ""

# ─── [2] DB + Redis containers ──────────────────────────────────────────────
section 2 "Contenedores DB + Redis"

COMPOSE_FILE=""
if [[ -f "$PROJECT_ROOT/docker-compose.dev.yml" ]]; then
  COMPOSE_FILE="$PROJECT_ROOT/docker-compose.dev.yml"
elif [[ -f "$PROJECT_ROOT/docker-compose.yml" ]]; then
  COMPOSE_FILE="$PROJECT_ROOT/docker-compose.yml"
else
  err "No se encontró docker-compose.dev.yml ni docker-compose.yml en $PROJECT_ROOT"
  exit 1
fi

info "Usando $COMPOSE_FILE"
docker compose -f "$COMPOSE_FILE" up -d db redis 2>&1 | grep -E "(Started|Running|Created|healthy|error)" | while IFS= read -r line; do
  info "$line"
done || true
ok "Contenedores db y redis solicitados"
echo ""

# ─── [3] Esperar PostgreSQL ──────────────────────────────────────────────────
section 3 "Esperando PostgreSQL"

DB_READY=0
PG_WAIT=0
PG_MAX=60

# Detectar container name dinámicamente
DB_CONTAINER=$(docker compose -f "$COMPOSE_FILE" ps -q db 2>/dev/null | head -1 || true)

if [[ -n "$DB_CONTAINER" ]]; then
  info "Container DB: $DB_CONTAINER"
  until docker exec "$DB_CONTAINER" pg_isready -q 2>/dev/null; do
    if [[ $PG_WAIT -ge $PG_MAX ]]; then
      err "PostgreSQL no estuvo listo en ${PG_MAX}s"
      exit 1
    fi
    printf "."
    sleep 2
    PG_WAIT=$((PG_WAIT + 2))
  done
  echo ""
  ok "PostgreSQL listo (${PG_WAIT}s)"
  DB_READY=1
else
  warn "No se encontró container DB via docker compose. Probando pg_isready local..."
  for TRY_PORT in 5433 5432; do
    if pg_isready -h localhost -p "$TRY_PORT" -q 2>/dev/null; then
      ok "PostgreSQL nativo en puerto $TRY_PORT"
      DB_READY=1
      break
    fi
  done
fi

if [[ "$DB_READY" -eq 0 ]]; then
  err "PostgreSQL no disponible. Revisá los contenedores o iniciá PostgreSQL manualmente."
  exit 1
fi
echo ""

# ─── [4] Liberar puertos ────────────────────────────────────────────────────
section 4 "Liberando puertos"

for PORT in $BACKEND_PORT $FRONTEND_PORT; do
  PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
  if [[ -n "$PIDS" ]]; then
    # shellcheck disable=SC2086
    kill -9 $PIDS 2>/dev/null || true
    sleep 0.5
    ok "Puerto $PORT liberado"
  else
    ok "Puerto $PORT disponible"
  fi
done
echo ""

# ─── [5] Verificar .env ─────────────────────────────────────────────────────
section 5 "Archivo .env"

if [[ -f "$PROJECT_ROOT/.env" ]]; then
  DB_URL=$(grep "^DATABASE_URL" "$PROJECT_ROOT/.env" 2>/dev/null | head -1 | cut -d'"' -f2 || true)
  ok ".env encontrado"
  info "DATABASE_URL: ${DB_URL:0:55}..."
else
  err ".env no encontrado — copiá .env.example a .env"
  exit 1
fi
echo ""

# ─── [6] Prisma generate ────────────────────────────────────────────────────
section 6 "Prisma Client"

if [[ -d "$BACKEND_DIR/node_modules/.prisma/client" ]]; then
  ok "Prisma Client ya generado"
else
  info "Generando Prisma Client..."
  (cd "$BACKEND_DIR" && ./node_modules/.bin/prisma generate --schema="$PROJECT_ROOT/prisma/schema.prisma" 2>&1) \
    && ok "Prisma Client generado" \
    || warn "Prisma generate falló — el backend puede no arrancar correctamente"
fi
echo ""

# ─── [7] Iniciar Backend ────────────────────────────────────────────────────
section 7 "Backend (puerto $BACKEND_PORT)"

info "Log: $BACKEND_LOG"
(
  cd "$BACKEND_DIR"
  export NODE_ENV=development
  ./node_modules/.bin/ts-node --transpile-only src/index.ts
) > "$BACKEND_LOG" 2>&1 &

BACKEND_PID=$!
echo "$BACKEND_PID" >> "$PID_FILE"
info "PID: $BACKEND_PID"

# Polling /health
BACKEND_OK=0
BACKEND_WAIT=0
BACKEND_MAX=90
until curl -sf --max-time 2 "http://localhost:$BACKEND_PORT/health" >/dev/null 2>&1; do
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    err "El proceso backend murió antes de responder. Últimas líneas del log:"
    tail -20 "$BACKEND_LOG" | while IFS= read -r line; do info "$line"; done
    exit 1
  fi
  if [[ $BACKEND_WAIT -ge $BACKEND_MAX ]]; then
    warn "Backend no respondió en ${BACKEND_MAX}s. Revisá $BACKEND_LOG"
    break
  fi
  printf "."
  sleep 2
  BACKEND_WAIT=$((BACKEND_WAIT + 2))
done

if curl -sf --max-time 2 "http://localhost:$BACKEND_PORT/health" >/dev/null 2>&1; then
  echo ""
  ok "Backend listo (${BACKEND_WAIT}s) → http://localhost:$BACKEND_PORT"
  BACKEND_OK=1
else
  echo ""
  warn "Backend no confirmado. Seguimos..."
  BACKEND_OK=0
fi
echo ""

# ─── [8] Iniciar Frontend ───────────────────────────────────────────────────
section 8 "Frontend (puerto $FRONTEND_PORT)"

info "Log: $FRONTEND_LOG"
(
  cd "$FRONTEND_DIR"
  ./node_modules/.bin/vite --port "$FRONTEND_PORT" --host
) > "$FRONTEND_LOG" 2>&1 &

FRONTEND_PID=$!
echo "$FRONTEND_PID" >> "$PID_FILE"
info "PID: $FRONTEND_PID"

# Polling frontend
FRONTEND_OK=0
FRONTEND_WAIT=0
FRONTEND_MAX=60
until curl -sf --max-time 2 "http://localhost:$FRONTEND_PORT" >/dev/null 2>&1; do
  if ! kill -0 "$FRONTEND_PID" 2>/dev/null; then
    err "El proceso frontend murió antes de responder. Últimas líneas del log:"
    tail -20 "$FRONTEND_LOG" | while IFS= read -r line; do info "$line"; done
    break
  fi
  if [[ $FRONTEND_WAIT -ge $FRONTEND_MAX ]]; then
    warn "Frontend no respondió en ${FRONTEND_MAX}s. Revisá $FRONTEND_LOG"
    break
  fi
  printf "."
  sleep 2
  FRONTEND_WAIT=$((FRONTEND_WAIT + 2))
done

if curl -sf --max-time 2 "http://localhost:$FRONTEND_PORT" >/dev/null 2>&1; then
  echo ""
  ok "Frontend listo (${FRONTEND_WAIT}s) → http://localhost:$FRONTEND_PORT"
  FRONTEND_OK=1
else
  echo ""
  warn "Frontend no confirmado. Seguimos..."
  FRONTEND_OK=0
fi
echo ""

# ─── [9] Resumen ────────────────────────────────────────────────────────────
echo -e "${CYAN}${BOLD}═══════════════════════════════════════════${NC}"
if [[ "$BACKEND_OK" -eq 1 && "$FRONTEND_OK" -eq 1 ]]; then
  echo -e "${GREEN}${BOLD}  ✓ SISTEMA LISTO${NC}"
elif [[ "$BACKEND_OK" -eq 1 || "$FRONTEND_OK" -eq 1 ]]; then
  echo -e "${YELLOW}${BOLD}  ⚠ SISTEMA PARCIALMENTE LISTO${NC}"
else
  echo -e "${RED}${BOLD}  ✗ SISTEMA CON PROBLEMAS${NC}"
fi
echo -e "${CYAN}${BOLD}═══════════════════════════════════════════${NC}"
echo ""

printf "  %-14s" "Frontend:"
[[ "$FRONTEND_OK" -eq 1 ]] \
  && echo -e "${GREEN}http://localhost:$FRONTEND_PORT${NC}" \
  || echo -e "${RED}no disponible — revisá $FRONTEND_LOG${NC}"

printf "  %-14s" "Backend:"
[[ "$BACKEND_OK" -eq 1 ]] \
  && echo -e "${GREEN}http://localhost:$BACKEND_PORT${NC}" \
  || echo -e "${RED}no disponible — revisá $BACKEND_LOG${NC}"

printf "  %-14s" "Health:"
echo -e "${GRAY}http://localhost:$BACKEND_PORT/health${NC}"

echo ""
echo -e "  ${GRAY}Login:    manager@cmadrid.com / admin123${NC}"
echo -e "  ${GRAY}Logs:     $LOG_DIR/${NC}"
echo -e "  ${GRAY}Detener:  ./iniciar.sh --stop${NC}"
echo ""

# Abrir navegador solo si el frontend está listo
if [[ "$FRONTEND_OK" -eq 1 && "$OSTYPE" == "darwin"* ]]; then
  open "http://localhost:$FRONTEND_PORT" 2>/dev/null || true
fi
