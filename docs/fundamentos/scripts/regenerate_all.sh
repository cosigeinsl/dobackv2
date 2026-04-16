#!/usr/bin/env bash
# Regenera toda la documentación autogenerada de docs/fundamentos/_generated/.
# Uso: bash docs/fundamentos/scripts/regenerate_all.sh
set -eu

cd "$(dirname "$0")/../../.."

echo "→ Regenerando modelo de datos, endpoints y despliegue..."
python3 docs/fundamentos/scripts/generate_docs.py

echo ""
echo "→ Regenerando mapa de dependencias del backend..."
python3 docs/fundamentos/scripts/generate_dependencies.py

echo ""
echo "→ Regenerando spec OpenAPI..."
python3 docs/fundamentos/scripts/generate_openapi.py

echo ""
echo "✓ Documentación regenerada en docs/fundamentos/_generated/"
