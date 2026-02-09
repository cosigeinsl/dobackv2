#!/usr/bin/env bash
# Automatización flujos Manager con agent-browser (skill agent-browser)
# Uso: desde Git Bash o WSL con agent-browser instalado (npx agent-browser o global).
# Requisito: Backend 9998 y Frontend 5174 levantados (iniciar.ps1).

set -e
FRONTEND_URL="${FRONTEND_URL:-http://localhost:5174}"
MANAGER_EMAIL="${E2E_MANAGER_EMAIL:-manager@demo.com}"
MANAGER_PASSWORD="${E2E_MANAGER_PASSWORD:-admin123}"

echo "=== Login Manager ==="
agent-browser open "${FRONTEND_URL}/login"
agent-browser snapshot -i
# Ajustar refs según snapshot: normalmente @e1 email, @e2 password, @e3 submit
agent-browser fill "@e1" "${MANAGER_EMAIL}"
agent-browser fill "@e2" "${MANAGER_PASSWORD}"
agent-browser click "@e3"
agent-browser wait --url "**/dashboard"
agent-browser snapshot -i

echo "=== Dashboard ==="
agent-browser snapshot -i
# Navegar pestañas si hay refs para Puntos Negros, Velocidad, Sesiones
# agent-browser click "@eX"  # según snapshot

echo "=== Formación Visor ==="
agent-browser open "${FRONTEND_URL}/formacion/visor"
agent-browser wait --load networkidle
agent-browser snapshot -i

echo "=== Formación Casos ==="
agent-browser open "${FRONTEND_URL}/formacion/casos"
agent-browser wait --load networkidle
agent-browser snapshot -i

echo "=== Formación Comparador ==="
agent-browser open "${FRONTEND_URL}/formacion/comparador"
agent-browser wait --load networkidle
agent-browser snapshot -i

echo "=== Formación Subida manual ==="
agent-browser open "${FRONTEND_URL}/formacion/subida-manual"
agent-browser wait --load networkidle
agent-browser snapshot -i

echo "=== Ingesta ==="
agent-browser open "${FRONTEND_URL}/ingestion"
agent-browser wait --load networkidle
agent-browser snapshot -i

echo "=== Mi Cuenta ==="
agent-browser open "${FRONTEND_URL}/profile"
agent-browser wait --load networkidle
agent-browser snapshot -i

echo "=== Done. Close browser? (agent-browser close) ==="
