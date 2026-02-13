#!/bin/bash
# Actualizar todo en el VPS con un solo comando (Docker: db, redis, backend, frontend)
# Ejecutar EN EL VPS, dentro de la carpeta del proyecto (o indicar APP_DIR).
# Uso: ./scripts/deploy/actualizar-vps-docker.sh
# O desde cualquier sitio: APP_DIR=/ruta/al/proyecto ./scripts/deploy/actualizar-vps-docker.sh

#!/bin/bash
set -e

APP_DIR="${APP_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
cd "$APP_DIR"

# Usar "docker compose" (v2) o "docker-compose" (v1) según lo que exista
if command -v docker >/dev/null 2>&1 && docker compose version >/dev/null 2>&1; then
  DOCKER_COMPOSE="docker compose"
elif command -v docker-compose >/dev/null 2>&1; then
  DOCKER_COMPOSE="docker-compose"
else
  echo "? No se encontró 'docker compose' ni 'docker-compose'. Instala Docker y Docker Compose en el VPS."
  exit 1
fi

echo "?? Proyecto: $APP_DIR"
echo "   Comando: $DOCKER_COMPOSE"
echo ""

echo "?? git pull..."
git pull origin main || { echo "? git pull falló (revisa rama y conexión)"; exit 1; }

echo ""
echo "??? Build backend y frontend (con cache)..."
$DOCKER_COMPOSE build --pull backend frontend

echo ""
echo "?? Levantando todo (db, redis, backend, frontend)..."
$DOCKER_COMPOSE up -d --remove-orphans

echo ""
echo "?? Las migraciones se aplican solas al arrancar el backend."
echo "   Comprobar en unos segundos: curl -s http://localhost:9998/api/health | head -1"
echo ""
echo "? Listo. Para ver logs: $DOCKER_COMPOSE logs -f backend"
