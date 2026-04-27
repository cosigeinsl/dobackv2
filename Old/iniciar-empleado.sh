#!/bin/bash

# =============================================================================
# DOBACKSOFT - SCRIPT DE ONBOARDING PARA EMPLEADOS
# =============================================================================
# Este script hace TODO automáticamente:
#   1. Verifica que tienes las herramientas necesarias
#   2. Explica el ecosistema (sin tecnicismos)
#   3. Crea una rama con tu nombre
#   4. Lista las tareas pendientes
# =============================================================================

set -e

# Colores para mensajes
VERDE='\033[0;32m'
AZUL='\033[0;34m'
AMARILLO='\033[1;33m'
ROJO='\033[0;31m'
NC='\033[0m' # No Color

echo -e "${AZUL}============================================${NC}"
echo -e "${AZUL}  DOBACKSOFT - BIENVENIDO EMPLEADO/A${NC}"
echo -e "${AZUL}============================================${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 1: Verificar herramientas
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[1/5] Verificando herramientas...${NC}"

if ! command -v git &> /dev/null; then
    echo -e "${ROJO}✗ Git no está instalado${NC}"
    echo "  Instala Git: https://git-scm.com"
    exit 1
fi

if ! command -v docker &> /dev/null; then
    echo -e "${ROJO}✗ Docker no está instalado${NC}"
    echo "  Instala Docker: https://docker.com"
    exit 1
fi

echo -e "${VERDE}✓ Git instalado${NC}"
echo -e "${VERDE}✓ Docker instalado${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 2: Explicar el ecosistema
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[2/5] Explicando el ecosistema...${NC}"
echo ""
echo -e "${AZUL}¿Qué es DobackSoft?${NC}"
echo "  Es el programa principal para gestionar camiones de bomberos."
echo ""
echo -e "${AZUL}¿Qué es Training?${NC}"
echo "  Es la autoescuela integrada para formar conductores."
echo ""
echo -e "${AZUL}¿Qué es cosigein-core?${NC}"
echo "  Es una IA que sabe TODO sobre el sistema y responde tus dudas."
echo ""
echo -e "${VERDE}Lee ECOSISTEMA.md para más detalles${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 3: Configurar git (si no está)
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[3/5] Configurando Git...${NC}"

if [ -z "$(git config --get user.name)" ]; then
    echo -e "${AMARILLO}Necesito tu nombre para Git:${NC}"
    read -p "  Tu nombre: " NOMBRE
    git config --global user.name "$NOMBRE"
fi

if [ -z "$(git config --get user.email)" ]; then
    echo -e "${AMARILLO}Necesito tu email para Git:${NC}"
    read -p "  Tu email: " EMAIL
    git config --global user.email "$EMAIL"
fi

echo -e "${VERDE}✓ Git configurado${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 4: Crear rama personal
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[4/5] Creando tu rama personal...${NC}"

NOMBRE=$(git config --get user.name | tr ' ' '-' | tr '[:upper:]' '[:lower:]')
FECHA=$(date +%Y%m%d)
RAMINA="${NOMBRE}/onboarding-${FECHA}"

git checkout -b "$RAMINA" 2>/dev/null || echo "Ya estás en tu rama"

echo -e "${VERDE}✓ Rama creada: $RAMINA${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 5: Mostrar qué hacer
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[5/5] Próximos pasos...${NC}"
echo ""
echo -e "${AZUL}Para empezar a trabajar:${NC}"
echo "  1. Lee ECOSISTEMA.md (explica todo el sistema)"
echo "  2. Ejecuta: docker compose up -d"
echo "  3. Abre http://localhost:3000"
echo ""
echo -e "${AZUL}¿Tienes dudas?${NC}"
echo "  - Pregunta a cosigein-core (la IA)"
echo "  - Mira los archivos en /src"
echo "  - Pregunta a tus compañeros"
echo ""
echo -e "${VERDE}============================================${NC}"
echo -e "${VERDE}  ¡Ya estás listo para empezar!${NC}"
echo -e "${VERDE}============================================${NC}"
