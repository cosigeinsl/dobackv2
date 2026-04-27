#!/usr/bin/env bash
# Secuencia: PostgreSQL → migraciones → generate → smoke (si backend :9998).
# Uso:
#   npm run run:all
#   SKIP_DOCKER=1 npm run run:all   # ya tienes Postgres en localhost:5432
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

# Docker en PATH típico de Mac (Docker Desktop)
export PATH="/usr/local/bin:/opt/homebrew/bin:/Applications/Docker.app/Contents/Resources/bin:$PATH"

# 127.0.0.1 evita problemas con localhost/IPv6 en Mac + Docker
export DATABASE_URL="${DATABASE_URL:-postgresql://dobacksoft:password@127.0.0.1:5432/dobacksoft?schema=public}"

wait_for_tcp() {
  local host=$1 port=$2 max=${3:-40}
  local i=0
  while [ "$i" -lt "$max" ]; do
    (echo >/dev/tcp/"$host"/"$port") &>/dev/null 2>&1 && return 0
    sleep 1
    i=$((i + 1))
  done
  return 1
}

if [ "${SKIP_DOCKER:-}" = "1" ]; then
  echo "=== [1/5] SKIP_DOCKER=1 — usando DATABASE_URL (Postgres ya corriendo) ==="
elif wait_for_tcp 127.0.0.1 5432 3; then
  echo "=== [1/5] PostgreSQL ya en :5432 (omitimos Docker) ==="
elif command -v docker &>/dev/null; then
  echo "=== [1/5] PostgreSQL (Docker) ==="
  if docker compose version &>/dev/null 2>&1; then
    docker compose -f docker-compose.postgres-local.yml up -d
  elif command -v docker-compose &>/dev/null; then
    docker-compose -f docker-compose.postgres-local.yml up -d
  else
    # Docker sin plugin Compose: mismo contenedor que el compose local
    if docker ps -a --format '{{.Names}}' | grep -qx 'dobacksoft-postgres-local'; then
      docker start dobacksoft-postgres-local
    else
      docker run -d --name dobacksoft-postgres-local --platform linux/amd64 \
        -e POSTGRES_USER=dobacksoft -e POSTGRES_PASSWORD=password -e POSTGRES_DB=dobacksoft \
        -p 5432:5432 postgis/postgis:17-3.5
    fi
  fi
  echo "Esperando a que PostgreSQL acepte conexiones..."
  for i in $(seq 1 45); do
    if docker exec dobacksoft-postgres-local pg_isready -U dobacksoft -d dobacksoft &>/dev/null; then
      echo "OK PostgreSQL listo (esperando mapeo de puerto al host)..."
      sleep 8
      break
    fi
    if [ "$i" -eq 45 ]; then
      echo "ERROR: PostgreSQL no respondió a tiempo"
      exit 1
    fi
    sleep 1
  done
else
  echo "ERROR: No hay Docker en PATH y no hay nada escuchando en localhost:5432."
  echo ""
  echo "  Opción A — Docker Desktop (Mac): abrilo y ejecutá de nuevo:  npm run run:all"
  echo "  Opción B — Ya tienes Postgres en :5432:  SKIP_DOCKER=1 npm run run:all"
  echo "  Opción C — Ajustá DATABASE_URL en .env si usuario/clave/puerto no son los del compose local."
  exit 127
fi

echo "=== [2/5] prisma migrate deploy ==="
for attempt in 1 2 3 4 5; do
  if (cd backend && npx prisma migrate deploy --schema=../prisma/schema.prisma); then
    break
  fi
  if [ "$attempt" -eq 5 ]; then
    echo "ERROR: migrate falló tras 5 intentos. ¿Puerto 5432 libre y contenedor arriba? (docker ps)"
    exit 1
  fi
  echo "Reintentando migrate en 5s..."
  sleep 5
done

echo "=== [3/5] prisma generate ==="
(cd backend && npx prisma generate --schema=../prisma/schema.prisma)

echo "=== [4/5] Smoke (backend :9998; frontend :5174) ==="
HC=$(curl -s -o /dev/null -w "%{http_code}" --max-time 3 "http://localhost:9998/health" 2>/dev/null || echo "000")
if [ "$HC" = "200" ]; then
  npm run test:smoke:full
elif [ "$HC" = "503" ]; then
  echo "Backend responde 503 (suele ser BBDD). Reiniciá el backend y ejecutá:  npm run test:smoke:full"
  echo "=== [5/5] Migraciones OK. Smoke tras reiniciar backend. ==="
  exit 0
else
  echo "Backend no en 9998 (código $HC). Ejecutá ./iniciar.sh y luego:  npm run test:smoke:full"
  echo "=== [5/5] BBDD + migraciones OK. Smoke omitido. ==="
  exit 0
fi

echo "=== Listo ==="
