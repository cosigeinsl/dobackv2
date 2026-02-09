#!/usr/bin/env bash
# Verificación rápida del stack Docker en el VPS (Opción B).
# Ejecutar en el VPS desde la raíz del proyecto: ./scripts/deploy/verificar-vps-docker.sh

set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APP_DIR="${APP_DIR:-$(cd "$SCRIPT_DIR/../.." && pwd)}"
cd "$APP_DIR"

echo "📂 Proyecto: $APP_DIR"
echo ""

# Docker
if command -v docker >/dev/null 2>&1; then
  echo "✅ Docker: $(docker --version)"
else
  echo "❌ Docker no instalado"
  exit 1
fi

if docker compose version >/dev/null 2>&1; then
  echo "✅ Docker Compose (v2): $(docker compose version --short 2>/dev/null || docker compose version)"
elif command -v docker-compose >/dev/null 2>&1; then
  echo "✅ Docker Compose (v1): $(docker-compose --version)"
else
  echo "❌ Docker Compose no encontrado"
  exit 1
fi

echo ""

# .env
if [ -f .env ]; then
  echo "✅ .env existe"
  if grep -q "cambiar-en-produccion\|cambiar-jwt" .env 2>/dev/null; then
    echo "   ⚠️ Revisa: parece que hay valores de ejemplo sin cambiar en .env"
  fi
else
  echo "❌ .env no existe. Cópialo: cp .env.docker.example .env"
  exit 1
fi

echo ""

# docker-compose.yml
if [ ! -f docker-compose.yml ]; then
  echo "❌ docker-compose.yml no encontrado en $APP_DIR"
  exit 1
fi
echo "✅ docker-compose.yml existe"

echo ""

# Contenedores
COMPOSE_CMD="docker compose"
docker compose version >/dev/null 2>&1 || COMPOSE_CMD="docker-compose"
echo "🔍 Contenedores:"
$COMPOSE_CMD ps 2>/dev/null || echo "   (ninguno levantado o error)"

echo ""

# Health backend
if curl -sf http://localhost:9998/api/health >/dev/null 2>&1; then
  echo "✅ Backend health: OK"
else
  echo "⚠️ Backend health: no responde en http://localhost:9998/api/health (puede estar arrancando)"
fi

echo ""
echo "✅ Verificación terminada. Si algo falla, revisa: docker compose logs -f backend"
