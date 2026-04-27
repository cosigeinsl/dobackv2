#!/usr/bin/env bash
set -euo pipefail

echo "?? DobackSoft Deploy (Ultra Pro)"

# 1) Cargar versión (si Actions la dejó escrita)
if [ -f "deploy/version.env" ]; then
  echo "?? Cargando deploy/version.env"
  set -a
  # shellcheck disable=SC1091
  . deploy/version.env
  set +a
else
  echo "?? No existe deploy/version.env (se usará :latest por defecto)"
fi

echo "?? Pull de imágenes..."
docker compose pull

echo "?? Levantando servicios (remove-orphans)..."
docker compose up -d --remove-orphans

echo "?? Limpieza (solo dangling)..."
docker image prune -f || true

echo "? Deploy listo"
docker compose ps

echo "?? Imágenes en uso:"
docker inspect dobacksoft-backend --format 'backend={{.Config.Image}}' 2>/dev/null || true
docker inspect dobacksoft-frontend --format 'frontend={{.Config.Image}}' 2>/dev/null || true
