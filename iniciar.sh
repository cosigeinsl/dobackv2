#!/usr/bin/env bash
# DobackSoft V3 — Inicio completo (macOS/Linux)
# Uso: ./iniciar.sh

set +e  # No abortar en errores — reportar y continuar

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
GRAY='\033[0;37m'
NC='\033[0m'

PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_ROOT/backend"
FRONTEND_DIR="$PROJECT_ROOT/frontend"
BACKEND_PORT=9998
FRONTEND_PORT=5174

echo ""
echo -e "${CYAN}═══════════════════════════════════════${NC}"
echo -e "${CYAN}  DOBACKSOFT V3 — INICIO${NC}"
echo -e "${CYAN}═══════════════════════════════════════${NC}"
echo ""

# ─── [1] Liberar puertos ────────────────────────────────────────────────────
echo -e "${YELLOW}[1] Liberando puertos...${NC}"
for PORT in $BACKEND_PORT $FRONTEND_PORT; do
  PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
  if [ -n "$PIDS" ]; then
    kill -9 $PIDS 2>/dev/null || true
    sleep 1
    echo -e "${GREEN}   Puerto $PORT liberado${NC}"
  else
    echo -e "${GREEN}   Puerto $PORT disponible${NC}"
  fi
done
echo ""

# ─── [2] Verificar PostgreSQL ───────────────────────────────────────────────
echo -e "${YELLOW}[2] Verificando PostgreSQL...${NC}"
DB_READY=0

# Buscar en containers Docker conocidos
for CONTAINER in cosigein-core-db-1 dobacksoft-db-dev dobacksoft-db; do
  if docker ps --filter "name=$CONTAINER" --filter "status=running" -q 2>/dev/null | grep -q .; then
    if docker exec "$CONTAINER" pg_isready >/dev/null 2>&1; then
      MAPPED_PORT=$(docker port "$CONTAINER" 5432 2>/dev/null | head -1 | sed 's/.*://' || echo "5433")
      echo -e "${GREEN}   PostgreSQL en container $CONTAINER (puerto $MAPPED_PORT)${NC}"
      DB_READY=1
      break
    fi
  fi
done

# Fallback: nativo
if [ "$DB_READY" -eq 0 ]; then
  for TRY_PORT in 5433 5432; do
    if pg_isready -h localhost -p "$TRY_PORT" >/dev/null 2>&1; then
      echo -e "${GREEN}   PostgreSQL nativo en puerto $TRY_PORT${NC}"
      DB_READY=1
      break
    fi
  done
fi

if [ "$DB_READY" -eq 0 ]; then
  echo -e "${RED}   PostgreSQL no encontrado. Levantá Docker o brew services start postgresql${NC}"
  exit 1
fi
echo ""

# ─── [3] Verificar .env ────────────────────────────────────────────────────
echo -e "${YELLOW}[3] Verificando .env...${NC}"
if [ -f "$PROJECT_ROOT/.env" ]; then
  DB_URL=$(grep "^DATABASE_URL" "$PROJECT_ROOT/.env" | head -1 | cut -d'"' -f2)
  echo -e "${GREEN}   .env encontrado${NC}"
  echo -e "${GRAY}   DATABASE_URL: ${DB_URL:0:50}...${NC}"
else
  echo -e "${RED}   .env no encontrado — copiá .env.example a .env${NC}"
  exit 1
fi
echo ""

# ─── [4] Prisma generate ───────────────────────────────────────────────────
echo -e "${YELLOW}[4] Prisma Client...${NC}"
if [ -d "$BACKEND_DIR/node_modules/.prisma/client" ]; then
  echo -e "${GREEN}   Prisma Client ya generado${NC}"
else
  echo -e "${GRAY}   Generando Prisma Client...${NC}"
  (cd "$BACKEND_DIR" && npx prisma generate --schema=../prisma/schema.prisma 2>&1) || echo -e "${YELLOW}   Warning: Prisma generate falló${NC}"
fi
echo ""

# ─── [5] Abrir backend + frontend en terminales separadas ───────────────────
echo -e "${YELLOW}[5] Iniciando servicios...${NC}"

# Crear scripts temporales que cargan .env correctamente
BACKEND_SCRIPT=$(mktemp /tmp/dobacksoft_backend_XXXXXX.sh)
cat > "$BACKEND_SCRIPT" <<EOF
#!/usr/bin/env bash
cd "$BACKEND_DIR"
set -a
source "$PROJECT_ROOT/.env" 2>/dev/null
set +a
export NODE_ENV=development
echo "════════════════════════════════════════"
echo "  DOBACKSOFT BACKEND"
echo "════════════════════════════════════════"
echo "Puerto: http://localhost:$BACKEND_PORT"
echo "BD: \$DATABASE_URL"
echo ""
npx ts-node --transpile-only src/index.ts
EOF
chmod +x "$BACKEND_SCRIPT"

FRONTEND_SCRIPT=$(mktemp /tmp/dobacksoft_frontend_XXXXXX.sh)
cat > "$FRONTEND_SCRIPT" <<EOF
#!/usr/bin/env bash
cd "$FRONTEND_DIR"
echo "════════════════════════════════════════"
echo "  DOBACKSOFT FRONTEND"
echo "════════════════════════════════════════"
echo "Puerto: http://localhost:$FRONTEND_PORT"
echo ""
npx vite --port $FRONTEND_PORT --host
EOF
chmod +x "$FRONTEND_SCRIPT"

# Abrir en Terminal.app (macOS) o en background (Linux)
if [[ "$OSTYPE" == "darwin"* ]]; then
  osascript -e "tell application \"Terminal\" to do script \"bash '$BACKEND_SCRIPT'\"" 2>/dev/null
  sleep 2
  osascript -e "tell application \"Terminal\" to do script \"bash '$FRONTEND_SCRIPT'\"" 2>/dev/null
  echo -e "${GREEN}   Backend y Frontend lanzados en Terminal.app${NC}"
else
  bash "$BACKEND_SCRIPT" &
  bash "$FRONTEND_SCRIPT" &
  echo -e "${GREEN}   Backend y Frontend lanzados en background${NC}"
fi
echo ""

# ─── [6] Esperar y verificar ────────────────────────────────────────────────
echo -e "${YELLOW}[6] Esperando servicios (30s)...${NC}"
sleep 25

BACKEND_OK=0
for i in 1 2 3 4 5; do
  if curl -sf --max-time 3 "http://localhost:$BACKEND_PORT/health" >/dev/null 2>&1; then
    BACKEND_OK=1
    break
  fi
  sleep 3
done

FRONTEND_OK=0
if curl -sf --max-time 3 "http://localhost:$FRONTEND_PORT" >/dev/null 2>&1; then
  FRONTEND_OK=1
fi

echo ""
echo -e "${CYAN}═══════════════════════════════════════${NC}"
if [ "$BACKEND_OK" -eq 1 ] && [ "$FRONTEND_OK" -eq 1 ]; then
  echo -e "${GREEN}  SISTEMA LISTO${NC}"
else
  echo -e "${YELLOW}  SISTEMA INICIANDO (verificá las terminales)${NC}"
fi
echo -e "${CYAN}═══════════════════════════════════════${NC}"
echo ""
echo -e "  Frontend:  ${GREEN}http://localhost:$FRONTEND_PORT${NC}"
echo -e "  Backend:   ${GREEN}http://localhost:$BACKEND_PORT${NC}"
echo -e "  Health:    ${GRAY}http://localhost:$BACKEND_PORT/health${NC}"
echo ""
echo -e "  Login:     ${GRAY}manager@cmadrid.com / admin123${NC}"
echo ""

# Abrir navegador
if [ "$FRONTEND_OK" -eq 1 ] && [[ "$OSTYPE" == "darwin"* ]]; then
  open "http://localhost:$FRONTEND_PORT" 2>/dev/null
fi
