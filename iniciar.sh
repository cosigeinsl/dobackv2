#!/usr/bin/env bash
# Script único de inicio para DobackSoft V3 — macOS/Linux
# Equivalente de iniciar.ps1 (Windows). Uso (Mac/Linux): ./iniciar.sh

set -e

# ─── Colores ANSI ────────────────────────────────────────────────────────────
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
WHITE='\033[1;37m'
GRAY='\033[0;37m'
NC='\033[0m' # sin color

# ─── Rutas del proyecto ───────────────────────────────────────────────────────
PROJECT_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BACKEND_DIR="$PROJECT_ROOT/backend"
FRONTEND_DIR="$PROJECT_ROOT/frontend"
LOGS_DIR="$PROJECT_ROOT/logs"

BACKEND_PORT=9998
FRONTEND_PORT=5174

echo ""
echo "========================================"
echo -e "${CYAN}  DOBACKSOFT V3 - INICIO COMPLETO${NC}"
echo "========================================"
echo ""

# ─── [0] Liberar puertos específicos (solo 9998 y 5174, no todos los Node) ───
echo -e "${YELLOW}[0] Liberando puertos en uso...${NC}"

liberar_puerto() {
  local PORT=$1
  local PIDS
  PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
  if [ -n "$PIDS" ]; then
    echo -e "${GRAY}   Liberando puerto $PORT (PIDs: $(echo "$PIDS" | tr '\n' ' '))...${NC}"
    # Sin comillas en $PIDS: varios procesos pueden escuchar el mismo puerto
    kill $PIDS 2>/dev/null || true
    sleep 1
    PIDS=$(lsof -ti:"$PORT" 2>/dev/null || true)
    if [ -n "$PIDS" ]; then
      kill -9 $PIDS 2>/dev/null || true
      sleep 1
    fi
    echo -e "${GREEN}   [OK] Puerto $PORT liberado${NC}"
  else
    echo -e "${GREEN}   [OK] Puerto $PORT disponible${NC}"
  fi
}

liberar_puerto "$BACKEND_PORT"
liberar_puerto "$FRONTEND_PORT"
echo ""

# ─── [0.5] Limpieza de caché (crítico para ver cambios en código) ─────────────
echo -e "${YELLOW}[0.5] Limpiando cachés del sistema...${NC}"

# Caché ts-node-dev (backend)
TS_NODE_DEV_CACHE="$BACKEND_DIR/.ts-node-dev"
if [ -d "$TS_NODE_DEV_CACHE" ]; then
  echo -e "${GRAY}   Eliminando caché ts-node-dev...${NC}"
  rm -rf "$TS_NODE_DEV_CACHE"
  echo -e "${GREEN}   [OK] Caché ts-node-dev eliminado${NC}"
else
  echo -e "${GREEN}   [OK] No hay caché ts-node-dev${NC}"
fi

# Caché TypeScript/ts-node dentro de node_modules (backend)
TS_CACHE="$BACKEND_DIR/node_modules/.cache/ts-node"
if [ -d "$TS_CACHE" ]; then
  echo -e "${GRAY}   Eliminando caché TypeScript...${NC}"
  rm -rf "$TS_CACHE"
  echo -e "${GREEN}   [OK] Caché TypeScript eliminado${NC}"
fi

# Caché general de Node.js (backend)
NODE_CACHE="$BACKEND_DIR/node_modules/.cache"
if [ -d "$NODE_CACHE" ]; then
  echo -e "${GRAY}   Eliminando caché Node.js (backend)...${NC}"
  rm -rf "$NODE_CACHE"
  echo -e "${GREEN}   [OK] Caché Node.js (backend) eliminado${NC}"
fi

# Caché de Vite (frontend)
VITE_CACHE="$FRONTEND_DIR/node_modules/.vite"
if [ -d "$VITE_CACHE" ]; then
  echo -e "${GRAY}   Eliminando caché Vite...${NC}"
  rm -rf "$VITE_CACHE"
  echo -e "${GREEN}   [OK] Caché Vite eliminado${NC}"
fi

# Build anterior del frontend (build limpio en cada inicio)
DIST_DIR="$FRONTEND_DIR/dist"
if [ -d "$DIST_DIR" ]; then
  echo -e "${GRAY}   Limpiando build anterior del frontend...${NC}"
  rm -rf "$DIST_DIR"
  echo -e "${GREEN}   [OK] Build anterior limpiado${NC}"
fi

# Limpiar logs más viejos de 7 días
if [ -d "$LOGS_DIR" ]; then
  OLD_LOGS=$(find "$LOGS_DIR" -name "*.log" -mtime +7 2>/dev/null | wc -l | tr -d ' ')
  if [ "$OLD_LOGS" -gt 0 ]; then
    echo -e "${GRAY}   Eliminando $OLD_LOGS logs antiguos (>7 días)...${NC}"
    find "$LOGS_DIR" -name "*.log" -mtime +7 -delete 2>/dev/null || true
    echo -e "${GREEN}   [OK] Logs antiguos eliminados${NC}"
  fi
fi
echo ""

# ─── [0.9] Levantar Docker (PostgreSQL + Redis) si no está corriendo ─────────
echo -e "${YELLOW}[0.9] Verificando servicios Docker (PostgreSQL + Redis)...${NC}"

if ! command -v docker &>/dev/null; then
  echo -e "${RED}   [ERROR] Docker no está instalado${NC}"
  echo -e "${YELLOW}   Instalá Docker Desktop desde: https://www.docker.com/products/docker-desktop/${NC}"
  exit 1
fi

COMPOSE_FILE="$PROJECT_ROOT/docker-compose.dev.yml"

# Verificar si los containers ya están corriendo
DB_RUNNING=$(docker ps --filter "name=dobacksoft-db-dev" --filter "status=running" -q 2>/dev/null)
REDIS_RUNNING=$(docker ps --filter "name=dobacksoft-redis-dev" --filter "status=running" -q 2>/dev/null)

if [ -n "$DB_RUNNING" ] && [ -n "$REDIS_RUNNING" ]; then
  echo -e "${GREEN}   [OK] PostgreSQL y Redis ya están corriendo${NC}"
else
  echo -e "${GRAY}   Levantando PostgreSQL + Redis con docker compose...${NC}"
  (cd "$PROJECT_ROOT" && docker compose -f docker-compose.dev.yml up -d) 2>&1 | while read -r line; do
    echo -e "${GRAY}   $line${NC}"
  done

  # Esperar a que PostgreSQL esté healthy
  echo -e "${GRAY}   Esperando a que PostgreSQL esté listo...${NC}"
  for i in $(seq 1 30); do
    if docker exec dobacksoft-db-dev pg_isready -U postgres -d dobacksoft >/dev/null 2>&1; then
      echo -e "${GREEN}   [OK] PostgreSQL listo${NC}"
      break
    fi
    if [ "$i" -eq 30 ]; then
      echo -e "${RED}   [ERROR] PostgreSQL no respondió en 30 intentos${NC}"
      exit 1
    fi
    sleep 1
  done

  # Verificar Redis
  if docker exec dobacksoft-redis-dev redis-cli ping >/dev/null 2>&1; then
    echo -e "${GREEN}   [OK] Redis listo${NC}"
  else
    echo -e "${YELLOW}   [WARNING] Redis no respondió (el sistema funciona sin Redis)${NC}"
  fi
fi

# Si no existe .env, crear uno desde .env.example
ROOT_ENV_CHECK="$PROJECT_ROOT/.env"
if [ ! -f "$ROOT_ENV_CHECK" ] && [ -f "$PROJECT_ROOT/.env.example" ]; then
  echo -e "${YELLOW}   [INFO] Creando .env desde .env.example...${NC}"
  cp "$PROJECT_ROOT/.env.example" "$ROOT_ENV_CHECK"
  echo -e "${GREEN}   [OK] .env creado — revisá las variables antes de usar en producción${NC}"
fi
echo ""

# ─── [1] Verificar estructura ─────────────────────────────────────────────────
[ ! -d "$BACKEND_DIR" ]  && { echo -e "${RED}[ERROR] Directorio backend no encontrado: $BACKEND_DIR${NC}"; exit 1; }
[ ! -d "$FRONTEND_DIR" ] && { echo -e "${RED}[ERROR] Directorio frontend no encontrado: $FRONTEND_DIR${NC}"; exit 1; }

echo -e "${YELLOW}[1] Verificando estructura del proyecto...${NC}"
echo -e "${GREEN}   [OK] Backend:  $BACKEND_DIR${NC}"
echo -e "${GREEN}   [OK] Frontend: $FRONTEND_DIR${NC}"
echo ""

# ─── [2] Node.js ──────────────────────────────────────────────────────────────
echo -e "${YELLOW}[2] Verificando Node.js...${NC}"
if ! command -v node &>/dev/null; then
  echo -e "${RED}   [ERROR] Node.js no está instalado${NC}"
  echo -e "${YELLOW}   Instala Node.js desde: https://nodejs.org/ o via brew: brew install node${NC}"
  exit 1
fi
NODE_VERSION=$(node --version)
echo -e "${GREEN}   [OK] Node.js $NODE_VERSION disponible${NC}"

# ─── [3] npm ──────────────────────────────────────────────────────────────────
echo -e "${YELLOW}[3] Verificando npm...${NC}"
if ! command -v npm &>/dev/null; then
  echo -e "${RED}   [ERROR] npm no está instalado${NC}"
  exit 1
fi
NPM_VERSION=$(npm --version)
echo -e "${GREEN}   [OK] npm $NPM_VERSION disponible${NC}"
echo ""

# ─── [4] Verificar puertos (segunda pasada) ───────────────────────────────────
echo -e "${YELLOW}[4] Verificando puertos...${NC}"
for PORT in "$BACKEND_PORT" "$FRONTEND_PORT"; do
  REMAINING=$(lsof -ti:"$PORT" 2>/dev/null || true)
  if [ -n "$REMAINING" ]; then
    echo -e "${YELLOW}   [WARNING] Puerto $PORT aún en uso; forzando liberación...${NC}"
    kill -9 $REMAINING 2>/dev/null || true
    sleep 1
    echo -e "${GREEN}   [OK] Puerto $PORT liberado${NC}"
  else
    echo -e "${GREEN}   [OK] Puerto $PORT disponible${NC}"
  fi
done
echo ""

# ─── [5] Verificar .env (raíz y/o backend) ───────────────────────────────────
echo -e "${YELLOW}[5] Verificando configuración del backend...${NC}"
ROOT_ENV="$PROJECT_ROOT/.env"
BACKEND_ENV="$BACKEND_DIR/.env"

# El .ps1 acepta cualquiera de los dos; replicamos misma lógica
ENV_FOUND=0
[ -f "$ROOT_ENV" ]    && ENV_FOUND=1
[ -f "$BACKEND_ENV" ] && ENV_FOUND=1

if [ "$ENV_FOUND" -eq 0 ]; then
  echo -e "${YELLOW}   [WARNING] No se encontró .env (ni en raíz ni en backend/)${NC}"
  echo -e "${GRAY}   Copiá .env.example a .env y configurá las variables${NC}"
else
  echo -e "${GREEN}   [OK] Archivo(s) .env encontrado(s)${NC}"

  # Función helper: busca VAR en una lista de archivos
  env_var_defined() {
    local VAR=$1
    for f in "$ROOT_ENV" "$BACKEND_ENV"; do
      [ -f "$f" ] || continue
      # ignora comentarios y busca KEY= o KEY =
      if grep -v '^#' "$f" 2>/dev/null | grep -qE "^${VAR}\s*="; then
        return 0
      fi
    done
    return 1
  }

  MISSING_VARS=()
  for VAR in JWT_SECRET JWT_REFRESH_SECRET DATABASE_URL; do
    env_var_defined "$VAR" || MISSING_VARS+=("$VAR")
  done

  if [ ${#MISSING_VARS[@]} -gt 0 ]; then
    echo -e "${YELLOW}   [WARNING] Variables faltantes: ${MISSING_VARS[*]}${NC}"
  else
    echo -e "${GREEN}   [OK] Variables críticas presentes (JWT_SECRET, JWT_REFRESH_SECRET, DATABASE_URL)${NC}"
  fi
fi

# ─── [5.5] Verificar y regenerar Prisma Client ───────────────────────────────
echo -e "${YELLOW}[5.5] Verificando y regenerando Prisma Client...${NC}"
PRISMA_SCHEMA="$PROJECT_ROOT/prisma/schema.prisma"

if [ ! -f "$PRISMA_SCHEMA" ]; then
  echo -e "${RED}   [ERROR] Schema de Prisma no encontrado: $PRISMA_SCHEMA${NC}"
  exit 1
fi
echo -e "${GREEN}   [OK] Schema encontrado: $PRISMA_SCHEMA${NC}"

# En macOS el query engine es un binario .node distinto al de Windows (.dll.node)
# Buscamos cualquier query_engine bajo .prisma/client en el backend
PRISMA_ENGINE=$(find "$BACKEND_DIR/node_modules/.prisma/client" -name "query_engine*" 2>/dev/null | head -1 || true)

if [ -n "$PRISMA_ENGINE" ]; then
  echo -e "${GREEN}   [OK] Prisma Client ya presente — omitiendo generate${NC}"
else
  # Siempre desde backend/ — evita que npx en la raíz instale Prisma 7+ incompatible con el schema v6
  echo -e "${GRAY}   Regenerando Prisma Client (CLI del backend)...${NC}"
  if [ ! -d "$BACKEND_DIR/node_modules" ]; then
    echo -e "${YELLOW}   [WARNING] Sin node_modules en backend; se instalará en paso [6] y podrás re-ejecutar generate${NC}"
  elif (cd "$BACKEND_DIR" && npx prisma validate --schema=../prisma/schema.prisma 2>&1) ; then
    echo -e "${GREEN}   [OK] Schema de Prisma válido${NC}"
  fi
  if (cd "$BACKEND_DIR" && npx prisma generate --schema=../prisma/schema.prisma 2>&1) ; then
    echo -e "${GREEN}   [OK] Prisma Client regenerado${NC}"
  else
    echo -e "${YELLOW}   [WARNING] generate falló — ejecutá: cd backend && npx prisma generate --schema=../prisma/schema.prisma${NC}"
  fi
fi
# Aplicar migraciones pendientes de Prisma (solo si hay BD accesible)
echo -e "${YELLOW}[5.6] Aplicando migraciones de Prisma...${NC}"
if (cd "$BACKEND_DIR" && npx prisma migrate deploy --schema=../prisma/schema.prisma 2>&1); then
  echo -e "${GREEN}   [OK] Migraciones aplicadas${NC}"
else
  echo -e "${YELLOW}   [WARNING] No se pudieron aplicar migraciones — verificá DATABASE_URL en .env${NC}"
fi
echo ""

# ─── [6] Dependencias npm ────────────────────────────────────────────────────
echo -e "${YELLOW}[6] Verificando dependencias...${NC}"

if [ ! -d "$BACKEND_DIR/node_modules" ]; then
  echo -e "${YELLOW}   [WARNING] node_modules del backend no encontrado${NC}"
  echo -e "${GRAY}   Instalando dependencias del backend...${NC}"
  (cd "$BACKEND_DIR" && npm install)
else
  echo -e "${GREEN}   [OK] Dependencias del backend instaladas${NC}"
fi

if [ ! -d "$FRONTEND_DIR/node_modules" ]; then
  echo -e "${YELLOW}   [WARNING] node_modules del frontend no encontrado${NC}"
  echo -e "${GRAY}   Instalando dependencias del frontend...${NC}"
  # --legacy-peer-deps necesario por conflictos de peers en este proyecto
  (cd "$FRONTEND_DIR" && npm install --legacy-peer-deps)
else
  echo -e "${GREEN}   [OK] Dependencias del frontend instaladas${NC}"
fi
echo ""

# ─── [6.5] Copiar openapi.json para Swagger UI ───────────────────────────────
echo -e "${YELLOW}[6.5] Copiando openapi.json para Swagger UI...${NC}"
OPENAPI_SRC="$BACKEND_DIR/src/openapi.json"
OPENAPI_DEST_DIR="$BACKEND_DIR/dist/src"
OPENAPI_DEST="$OPENAPI_DEST_DIR/openapi.json"

if [ -f "$OPENAPI_SRC" ]; then
  mkdir -p "$OPENAPI_DEST_DIR"
  cp "$OPENAPI_SRC" "$OPENAPI_DEST"
  echo -e "${GREEN}   [OK] openapi.json copiado a backend/dist/src/${NC}"
else
  echo -e "${GRAY}   [OK] openapi.json no presente (Swagger opcional)${NC}"
fi
echo ""

# ─── [7] Preparar directorio de logs ─────────────────────────────────────────
echo -e "${YELLOW}[7] Preparando directorio de logs...${NC}"
mkdir -p "$LOGS_DIR"
TIMESTAMP=$(date +"%Y%m%d_%H%M%S")
BACKEND_LOG_FILE="$LOGS_DIR/backend_$TIMESTAMP.log"
FRONTEND_LOG_FILE="$LOGS_DIR/frontend_$TIMESTAMP.log"
echo -e "${GREEN}   [OK] Directorio de logs preparado: $LOGS_DIR${NC}"
echo ""

# ─── Helpers para abrir nueva terminal ───────────────────────────────────────
# En macOS abrimos con osascript → Terminal.app
# En Linux intentamos gnome-terminal / xterm / fallback a background
abrir_terminal() {
  local TITULO=$1
  local SCRIPT=$2

  if [[ "$OSTYPE" == "darwin"* ]]; then
    osascript -e "tell application \"Terminal\" to do script \"bash '$SCRIPT'\"" 2>/dev/null \
      || bash "$SCRIPT" &
  else
    gnome-terminal --title="$TITULO" -- bash -c "bash '$SCRIPT'; exec bash" 2>/dev/null \
      || xterm -title "$TITULO" -e "bash '$SCRIPT'; exec bash" 2>/dev/null \
      || bash "$SCRIPT" &
  fi
}

# ─── [8] Iniciar Backend ──────────────────────────────────────────────────────
echo -e "${YELLOW}[8] Iniciando Backend...${NC}"
echo -e "${GRAY}   Puerto: $BACKEND_PORT${NC}"
echo -e "${GRAY}   Directorio: $BACKEND_DIR${NC}"
echo -e "${GRAY}   Modo: sin watch (no reinicia al guardar archivos)${NC}"

## Detectar BD local: si hay dobacksoft en el container Docker, usar esa en vez de la remota
LOCAL_DB_URL=""
if docker exec cosigein-core-db-1 psql -U cosigein -d dobacksoft -c "SELECT 1" >/dev/null 2>&1; then
  LOCAL_DB_URL="postgresql://cosigein:cosigein@localhost:5433/dobacksoft"
  echo -e "${GREEN}   [OK] BD local detectada (cosigein-core-db-1:5433/dobacksoft)${NC}"
elif docker exec dobacksoft-db-dev psql -U postgres -d dobacksoft -c "SELECT 1" >/dev/null 2>&1; then
  LOCAL_DB_URL="postgresql://postgres:postgres@localhost:5433/dobacksoft"
  echo -e "${GREEN}   [OK] BD local detectada (dobacksoft-db-dev:5433/dobacksoft)${NC}"
else
  echo -e "${GRAY}   [INFO] Sin BD local — usando DATABASE_URL del .env (remota)${NC}"
fi

BACKEND_SCRIPT=$(mktemp /tmp/dobacksoft_backend_XXXXXX.sh)
cat > "$BACKEND_SCRIPT" <<BACKEND_EOF
#!/usr/bin/env bash
cd "$BACKEND_DIR"

# Cargar .env del proyecto
if [ -f "$PROJECT_ROOT/.env" ]; then
  set -a
  source "$PROJECT_ROOT/.env"
  set +a
fi

# Sobrescribir DATABASE_URL si hay BD local
if [ -n "$LOCAL_DB_URL" ]; then
  export DATABASE_URL="$LOCAL_DB_URL"
  echo "[BD] Usando BD LOCAL: \$DATABASE_URL"
else
  echo "[BD] Usando BD REMOTA del .env: \$DATABASE_URL"
fi

echo "========================================"
echo "  DOBACKSOFT BACKEND - LOGS"
echo "========================================"
echo ""
echo "Puerto: http://localhost:$BACKEND_PORT"
echo "Base de datos: \$DATABASE_URL"
echo "Log guardado en: $BACKEND_LOG_FILE"
echo "Modo: sin watch (ingesta larga estable)"
echo ""
echo "Presiona Ctrl+C para detener"
echo ""
npx ts-node --transpile-only src/index.ts 2>&1 | tee "$BACKEND_LOG_FILE"
BACKEND_EOF
chmod +x "$BACKEND_SCRIPT"

abrir_terminal "Doback Backend" "$BACKEND_SCRIPT"
sleep 3
echo -e "${GREEN}   [OK] Backend iniciado en nueva terminal${NC}"
echo ""

# ─── [9] Iniciar Frontend ─────────────────────────────────────────────────────
echo -e "${YELLOW}[9] Iniciando Frontend...${NC}"
echo -e "${GRAY}   Puerto: $FRONTEND_PORT${NC}"
echo -e "${GRAY}   Directorio: $FRONTEND_DIR${NC}"

FRONTEND_SCRIPT=$(mktemp /tmp/dobacksoft_frontend_XXXXXX.sh)
cat > "$FRONTEND_SCRIPT" <<FRONTEND_EOF
#!/usr/bin/env bash
cd "$FRONTEND_DIR"
echo "========================================"
echo "  DOBACKSOFT FRONTEND - LOGS"
echo "========================================"
echo ""
echo "Puerto: http://localhost:$FRONTEND_PORT"
echo "Log guardado en: $FRONTEND_LOG_FILE"
echo ""
echo "Presiona Ctrl+C para detener"
echo ""
npm run dev 2>&1 | tee "$FRONTEND_LOG_FILE"
FRONTEND_EOF
chmod +x "$FRONTEND_SCRIPT"

abrir_terminal "Doback Frontend" "$FRONTEND_SCRIPT"
sleep 3
echo -e "${GREEN}   [OK] Frontend iniciado en nueva terminal${NC}"
echo ""

# ─── [10] Esperar arranque ────────────────────────────────────────────────────
echo -e "${YELLOW}[10] Esperando a que los servicios inicien...${NC}"
echo -e "${GRAY}   Tiempo estimado: 20-30 segundos${NC}"
sleep 10

# ─── [11] Verificar conectividad (3 reintentos, igual que el .ps1) ────────────
echo -e "${YELLOW}[11] Verificando conectividad...${NC}"

BACKEND_READY=0
for i in 1 2 3; do
  if curl -sf --max-time 5 "http://localhost:$BACKEND_PORT/health" >/dev/null 2>&1; then
    echo -e "${GREEN}   [OK] Backend respondiendo${NC}"
    BACKEND_READY=1
    break
  else
    if [ "$i" -lt 3 ]; then
      echo -e "${GRAY}   [INFO] Intento $i/3: Backend aún compilando...${NC}"
      sleep 5
    else
      echo -e "${YELLOW}   [WARNING] Backend tardando más de lo esperado${NC}"
      echo -e "${GRAY}   Verificá la terminal de logs del backend${NC}"
    fi
  fi
done

FRONTEND_READY=0
for i in 1 2 3; do
  if curl -sf --max-time 5 "http://localhost:$FRONTEND_PORT" >/dev/null 2>&1; then
    echo -e "${GREEN}   [OK] Frontend respondiendo${NC}"
    FRONTEND_READY=1
    break
  else
    if [ "$i" -lt 3 ]; then
      echo -e "${GRAY}   [INFO] Intento $i/3: Frontend aún compilando...${NC}"
      sleep 5
    else
      echo -e "${YELLOW}   [WARNING] Frontend tardando más de lo esperado${NC}"
      echo -e "${GRAY}   Verificá la terminal de logs del frontend${NC}"
    fi
  fi
done
echo ""

# ─── [12] Abrir navegador ─────────────────────────────────────────────────────
if [ "$FRONTEND_READY" -eq 1 ]; then
  echo -e "${YELLOW}[12] Abriendo navegador...${NC}"
  sleep 2
  if [[ "$OSTYPE" == "darwin"* ]]; then
    open "http://localhost:$FRONTEND_PORT"
  else
    xdg-open "http://localhost:$FRONTEND_PORT" 2>/dev/null \
      || sensible-browser "http://localhost:$FRONTEND_PORT" 2>/dev/null \
      || echo -e "${GRAY}   Abrí manualmente: http://localhost:$FRONTEND_PORT${NC}"
  fi
  echo -e "${GREEN}   [OK] Navegador abierto${NC}"
else
  echo -e "${YELLOW}[12] Navegador NO abierto (frontend aún iniciando)${NC}"
  echo -e "${GRAY}   Abrí manualmente: http://localhost:$FRONTEND_PORT${NC}"
fi
echo ""

# ─── Resumen final ────────────────────────────────────────────────────────────
echo ""
echo "========================================"
echo -e "${GREEN}  SISTEMA INICIADO EXITOSAMENTE${NC}"
echo "========================================"
echo ""
echo -e "${YELLOW}URLs disponibles:${NC}"
echo -e "${WHITE}  Frontend:       http://localhost:$FRONTEND_PORT${NC}"
echo -e "${WHITE}  Backend API:    http://localhost:$BACKEND_PORT${NC}"
echo -e "${WHITE}  Swagger UI:     http://localhost:$BACKEND_PORT/api-docs/${NC}"
echo -e "${GRAY}  Backend Health: http://localhost:$BACKEND_PORT/health${NC}"
echo ""
echo -e "${YELLOW}Credenciales de login (si ejecutaste seed):${NC}"
echo -e "${GRAY}  CMadrid:    admin@cmadrid.com / admin123   |   manager@cmadrid.com / admin123${NC}"
echo -e "${GRAY}  Demo:       admin@demo.com / admin123      |   manager@demo.com / admin123${NC}"
echo -e "${GRAY}  Formación:  admin@formacion.com / admin123 |   manager@formacion.com / admin123${NC}"
echo -e "${GRAY}  (Pruebas: usuario@pruebas.com / user123 si usaste createTestOrganization)${NC}"
echo ""
echo -e "${YELLOW}Ventanas:${NC} Terminal.app con Backend y Frontend (cierra cada pestaña para detener)."
echo -e "${GRAY}  Si el explorador de archivos no refresca tras limpiar cachés: F5 en el panel de archivos.${NC}"
echo ""
echo -e "${YELLOW}Logs guardados en:${NC}"
echo -e "${GRAY}  Backend:  $BACKEND_LOG_FILE${NC}"
echo -e "${GRAY}  Frontend: $FRONTEND_LOG_FILE${NC}"
echo ""
echo -e "${YELLOW}Optimizaciones aplicadas:${NC}"
echo -e "${GREEN}  OK Caché limpiado (Vite, Node, TypeScript, ts-node-dev)${NC}"
echo -e "${GREEN}  OK Prisma Client verificado/regenerado${NC}"
echo -e "${GREEN}  OK Logs antiguos eliminados (>7 días)${NC}"
echo -e "${GREEN}  OK Puertos liberados solo $BACKEND_PORT/$FRONTEND_PORT${NC}"
echo -e "${GREEN}  OK Frontend dist limpiado (build limpio en cada inicio)${NC}"
echo -e "${GREEN}  OK Backend sin watch (ingesta larga estable)${NC}"
echo ""
echo -e "${YELLOW}COMANDOS ÚTILES:${NC}"
echo -e "${GRAY}  Detener servicios:          pkill -f 'npm run dev'${NC}"
echo -e "${GRAY}  Reiniciar:                  ./iniciar.sh${NC}"
echo -e "${GRAY}  Ver logs en vivo:           tail -f $LOGS_DIR/*.log${NC}"
echo -e "${GRAY}  Backend con watch:          cd backend && npm run dev:watch${NC}"
echo ""

# Marcador para que el IDE detecte cambios en el árbol de archivos
echo "$(date -u +"%Y-%m-%dT%H:%M:%SZ")" > "$PROJECT_ROOT/.iniciar.lastrun" 2>/dev/null || true

if [ "$BACKEND_READY" -eq 1 ] && [ "$FRONTEND_READY" -eq 1 ]; then
  echo -e "${GREEN}Listo para usar!${NC}"
else
  echo -e "${YELLOW}Sistema iniciado pero algunos servicios aún están cargando.${NC}"
  echo -e "${GRAY}Esperá 30 segundos más y verificá las terminales de logs.${NC}"
fi
echo ""
