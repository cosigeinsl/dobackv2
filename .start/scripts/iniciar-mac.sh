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
#   7. Importa datos si hay backup
# =============================================================================

set -e

# Colores
VERDE='\033[0;32m'
AZUL='\033[0;34m'
AMARILLO='\033[1;33m'
ROJO='\033[0;31m'
NC='\033[0m'

# Rutas
SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
PROJECT_ROOT="$( cd "$SCRIPT_DIR/.." && pwd )"
BACKUP_DIR="$( cd "$SCRIPT_DIR/../backups" && pwd )"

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
if ! docker ps &> /dev/null; then
    echo -e "${ROJO}✗ Docker no está corriendo${NC}"
    echo "  Abre Docker Desktop"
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
    echo -e "${AMARILLO}Necesito tu nombre para Git:${NC}"
    read -p "  Tu nombre: " NOMBRE
    git config --global user.name "$NOMBRE"
else
    NOMBRE=$(git config --get user.name)
fi

if [ -z "$(git config --get user.email)" ]; then
    echo -e "${AMARILLO}Necesito tu email para Git:${NC}"
    read -p "  Tu email: " EMAIL
    git config --global user.email "$EMAIL"
fi

echo -e "${VERDE}✓ Git configurado: $NOMBRE <$(git config --get user.email)>${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 3: Instalar dependencias
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[3/7] Instalando dependencias...${NC}"

cd "$PROJECT_ROOT"

if [ ! -d "node_modules" ]; then
    echo "  Ejecutando npm install..."
    npm install
else
    echo "  Dependencias ya instaladas"
fi

echo -e "${VERDE}✓ Dependencias instaladas${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 4: Iniciar servicios Docker
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[4/7] Iniciando servicios Docker...${NC}"

# Usar docker-compose.dev.yml para desarrollo
if docker ps --format '{{.Names}}' | grep -q "dobacksoft-db-dev"; then
    echo "  PostgreSQL ya está corriendo"
else
    echo "  Iniciando PostgreSQL y Redis..."
    docker compose -f docker-compose.dev.yml up -d
fi

echo -e "${VERDE}✓ Servicios iniciados${NC}"
echo ""

# -----------------------------------------------------------------------------
# Paso 5: Base de datos - importar si hay backup
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[5/7] Configurando base de datos...${NC}"

# Buscar backups disponibles
backup_file=""
for f in "$BACKUP_DIR"/*.dump; do
    if [ -f "$f" ]; then
        backup_file="$f"
        break
    fi
done

if [ -z "$backup_file" ]; then
    for f in "$BACKUP_DIR"/*.sql.gz; do
        if [ -f "$f" ]; then
            backup_file="$f"
            break
        fi
    done
fi

if [ -n "$backup_file" ]; then
    echo "  Backup encontrado: $(basename "$backup_file")"
    
    # Verificar si ya hay datos
    tablas=$(docker exec dobacksoft-db-dev psql -U postgres -d dobacksoft -t -c "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='public';" 2>/dev/null | xargs || echo "0")
    
    if [ "$tablas" = "0" ] || [ "$tablas" -lt 5 ]; then
        echo "  La base de datos está vacía o casi vacía"
        read -p "¿Importar el backup? (s/n): " IMPORTAR
        if [ "$IMPORTAR" = "s" ] || [ "$IMPORTAR" = "S" ]; then
            echo "  Importando..."
            if file "$backup_file" | grep -q "gzip"; then
                gunzip -c "$backup_file" | docker exec -i dobacksoft-db-dev pg_restore -U postgres -d dobacksoft -c
            else
                docker exec -i dobacksoft-db-dev pg_restore -U postgres -d dobacksoft -c < "$backup_file"
            fi
            echo -e "${VERDE}✓ Backup importado${NC}"
        fi
    else
        echo "  La base de datos ya tiene datos ($tablas tablas)"
    fi
else
    echo "  No hay backup disponible"
    echo "  El sistema creará las tablas automáticamente con las migraciones"
fi

echo ""

# -----------------------------------------------------------------------------
# Paso 6: Crear rama personal
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[6/7] Creando tu rama personal...${NC}"

cd "$PROJECT_ROOT"

# Normalizar nombre de usuario para rama
NOMBRE_NORMALIZADO=$(echo "$NOMBRE" | tr '[:upper:]' '[:lower:]' | tr ' ' '-' | tr -cd 'a-z0-9-')
FECHA=$(date +%Y%m%d)
RAMA="$NOMBRE_NORMALIZADO/onboarding-$FECHA"

# Verificar si la rama ya existe
if git show-ref --verify --quiet "refs/heads/$RAMA"; then
    echo "  Ya tienes una rama: $RAMA"
    git checkout "$RAMA"
else
    git checkout -b "$RAMA"
    echo -e "${VERDE}✓ Rama creada: $RAMA${NC}"
fi
echo ""

# -----------------------------------------------------------------------------
# Paso 7: Próximos pasos
# -----------------------------------------------------------------------------
echo -e "${AMARILLO}[7/7] Próximos pasos...${NC}"
echo ""
echo -e "${AZUL}Para empezar a trabajar:${NC}"
echo "  1. Abre http://localhost:3000 (frontend)"
echo "  2. Abre http://localhost:9998 (backend)"
echo "  3. Lee .start/docs/ECOSISTEMA.md"
echo ""
echo -e "${AZUL}Comandos útiles:${NC}"
echo "  - Iniciar sistema: docker compose -f docker-compose.dev.yml up -d"
echo "  - Ver logs: docker compose -f docker-compose.dev.yml logs -f"
echo "  - Detener: docker compose -f docker-compose.dev.yml down"
echo ""
echo -e "${AZUL}¿Tienes dudas?${NC}"
echo "  - Pregunta a cosigein-core (la IA)"
echo "  - Lee los archivos en /src"
echo "  - Pregunta a tus compañeros"
echo ""
echo -e "${VERDE}============================================${NC}"
echo -e "${VERDE}  ¡Ya puedes empezar a trabajar!${NC}"
echo -e "${VERDE}============================================${NC}"
