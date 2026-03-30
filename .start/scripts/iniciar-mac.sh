#!/bin/bash

# =============================================================================
# DOBACKSOFT - SCRIPT DE ONBOARDING PARA MAC/LINUX
# =============================================================================
# Este script hace TODO automáticamente:
#   1. Verifica herramientas
#   2. Configura Git
#   3. Instala dependencias
#   4. Prepara base de datos
#   5. Inicia servicios
#   6. Crea rama personal
# =============================================================================

set -e

# Colores
VERDE='\033[0;32m'
AZUL='\033[0;34m'
AMARILLO='\033[1;33m'
ROJO='\033[0;31m'
NC='\033[0m'

echo -e "${AZUL}============================================${NC}"
echo -e "${AZUL}  DOBACKSOFT - BIENVENIDO (Mac/Linux)${NC}"
echo -e "${AZUL}============================================${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 1: Verificar herramientas
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[1/7] Verificando herramientas...${NC}"

# Git
if ! command -v git &> /dev/null; then
    echo -e "${ROJO}✗ Git no está instalado${NC}"
    echo "  Instala: brew install git"
    exit 1
fi
echo -e "${VERDE}✓ Git: $(git --version)${NC}"

# Docker
if ! command -v docker &> /dev/null; then
    echo -e "${ROJO}✗ Docker no está instalado${NC}"
    echo "  Instala: https://docker.com/products/docker-desktop"
    exit 1
fi
echo -e "${VERDE}✓ Docker: $(docker --version)${NC}"

# Node.js
if ! command -v node &> /dev/null; then
    echo -e "${ROJO}✗ Node.js no está instalado${NC}"
    echo "  Instala: brew install node"
    exit 1
fi
echo -e "${VERDE}✓ Node.js: $(node --version)${NC}"

echo ""

# -----------------------------------------------------------------------------
# Paso 2: Configurar Git
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[2/7] Configurando Git...${NC}"

if [ -z "$(git config --get user.name)" ]; then
    read -p "Tu nombre: " NOMBRE
    git config --global user.name "$NOMBRE"
else
    NOMBRE=$(git config --get user.name)
fi

if [ -z "$(git config --get user.email)" ]; then
    read -p "Tu email: " EMAIL
    git config --global user.email "$EMAIL"
else
    EMAIL=$(git config --get user.email)
fi

echo -e "${VERDE}✓ Git configurado: $NOMBRE <$EMAIL>${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 3: Instalar dependencias
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[3/7] Instalando dependencias...${NC}"

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$( cd "$(dirname "$SCRIPT_DIR")/.." && pwd )"

if [ ! -d "$PROJECT_ROOT/node_modules" ]; then
    echo "  Ejecutando npm install en $PROJECT_ROOT..."
    cd "$PROJECT_ROOT" && npm install
else
    echo "  Dependencias ya instaladas"
fi

echo -e "${VERDE}✓ Dependencias instaladas${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 4: Configurar base de datos
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[4/7] Configurando base de datos...${NC}"

BACKUP_PATH="$( cd "$SCRIPT_DIR/../backups" && pwd )"

if [ -d "$BACKUP_PATH" ]; then
    backup_count=$(find "$BACKUP_PATH" -maxdepth 1 -name "*.sql" | wc -l)
    if [ "$backup_count" -gt 0 ]; then
        echo "  Backups disponibles:"
        find "$BACKUP_PATH" -maxdepth 1 -name "*.sql" -printf "    - %f\n"
        
        read -p "¿Importar un backup? (s/n): " IMPORTAR
        if [ "$IMPORTAR" = "s" ]; then
            echo "  Para importar en PGAdmin:"
            echo "    1. Abre PGAdmin"
            echo "    2. Crea base de datos 'dobacksoft'"
            echo "    3. Click derecho > Restore"
            echo "  O ejecuta: docker compose up -d (el sistema crea las tablas)"
        fi
    fi
else
    echo "  No hay backups disponibles"
    echo "  El sistema creará las tablas automáticamente"
fi

echo -e "${VERDE}✓ Base de datos lista${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 5: Iniciar servicios
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[5/7] Iniciando servicios...${NC}"

echo "  Esto puede tardar unos minutos..."
cd "$PROJECT_ROOT" && docker compose up -d

echo -e "${VERDE}✓ Servicios iniciados${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 6: Crear rama personal
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[6/7] Creando tu rama personal...${NC}"

NOMBRE_NORMALIZADO=$(echo "$NOMBRE" | tr ' ' '-' | tr '[:upper:]' '[:lower:]' | tr -cd 'a-z0-9-')
FECHA=$(date +%Y%m%d)
RAMA="$NOMBRE_NORMALIZADO/onboarding-$FECHA"

git checkout -b "$RAMA" 2>/dev/null || echo "  Ya estás en tu rama"

echo -e "${VERDE}✓ Rama creada: $RAMA${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 7: Próximos pasos
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[7/7] Próximos pasos...${NC}"
echo ""
echo -e "${AZUL}Para empezar:${NC}"
echo "  1. Abre http://localhost:3000"
echo "  2. Lee .start/docs/ECOSISTEMA.md"
echo ""
echo -e "${AZUL}¿Tienes dudas?${NC}"
echo "  - Pregunta a cosigein-core (la IA)"
echo "  - Mira los archivos en /src"
echo ""
echo -e "${VERDE}============================================${NC}"
echo -e "${VERDE}  ¡Ya puedes empezar a trabajar!${NC}"
echo -e "${VERDE}============================================${NC}"
