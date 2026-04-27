#!/bin/bash
# Script de Testing Completo - DobackSoft
# Ejecuta todos los tests: unitarios, integración y E2E

set -e

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Variables
BACKEND=false
FRONTEND=false
E2E=false
COVERAGE=false
WATCH=false
VERBOSE=false

# Parsear argumentos
while [[ $# -gt 0 ]]; do
    case $1 in
        --backend)
            BACKEND=true
            shift
            ;;
        --frontend)
            FRONTEND=true
            shift
            ;;
        --e2e)
            E2E=true
            shift
            ;;
        --coverage)
            COVERAGE=true
            shift
            ;;
        --watch)
            WATCH=true
            shift
            ;;
        --verbose)
            VERBOSE=true
            shift
            ;;
        *)
            echo "Opción desconocida: $1"
            exit 1
            ;;
    esac
done

# Si no se especifica nada, ejecutar todo
if [ "$BACKEND" = false ] && [ "$FRONTEND" = false ] && [ "$E2E" = false ]; then
    BACKEND=true
    FRONTEND=true
    E2E=true
fi

echo -e "${CYAN}========================================${NC}"
echo -e "${CYAN}  DOBACKSOFT - TESTING COMPLETO${NC}"
echo -e "${CYAN}========================================${NC}"
echo ""

TOTAL_TESTS=0
PASSED_TESTS=0
FAILED_TESTS=0

# Función para ejecutar tests
run_tests() {
    local name=$1
    local path=$2
    local command=$3
    local required=${4:-false}

    echo -e "${YELLOW}[$name] Ejecutando tests...${NC}"
    
    if [ ! -d "$path" ]; then
        echo -e "${RED}[$name] ERROR: Directorio no encontrado: $path${NC}"
        if [ "$required" = true ]; then
            exit 1
        fi
        return 1
    fi

    cd "$path" || exit 1

    if [ "$VERBOSE" = true ]; then
        echo -e "${YELLOW}[$name] Comando: $command${NC}"
    fi

    if eval "$command"; then
        echo -e "${GREEN}[$name] ✅ Tests pasaron correctamente${NC}"
        PASSED_TESTS=$((PASSED_TESTS + 1))
        cd ..
        return 0
    else
        echo -e "${RED}[$name] ❌ Tests fallaron${NC}"
        FAILED_TESTS=$((FAILED_TESTS + 1))
        cd ..
        if [ "$required" = true ]; then
            exit 1
        fi
        return 1
    fi
}

# Verificar que estamos en la raíz del proyecto
if [ ! -d "backend" ] || [ ! -d "frontend" ]; then
    echo -e "${RED}ERROR: Este script debe ejecutarse desde la raíz del proyecto${NC}"
    exit 1
fi

# Backend Tests
if [ "$BACKEND" = true ]; then
    BACKEND_CMD="npm test"
    if [ "$COVERAGE" = true ]; then
        BACKEND_CMD="$BACKEND_CMD -- --coverage"
    fi
    if [ "$WATCH" = true ]; then
        BACKEND_CMD="npm run test:watch"
    fi
    if [ "$VERBOSE" = true ]; then
        BACKEND_CMD="$BACKEND_CMD -- --verbose"
    fi

    run_tests "BACKEND" "backend" "$BACKEND_CMD" true
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
fi

# Frontend Tests
if [ "$FRONTEND" = true ]; then
    FRONTEND_CMD="npm test"
    if [ "$COVERAGE" = true ]; then
        FRONTEND_CMD="$FRONTEND_CMD -- --coverage"
    fi
    if [ "$WATCH" = true ]; then
        FRONTEND_CMD="npm test -- --watch"
    fi
    if [ "$VERBOSE" = true ]; then
        FRONTEND_CMD="$FRONTEND_CMD -- --verbose"
    fi

    run_tests "FRONTEND" "frontend" "$FRONTEND_CMD" true
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
fi

# E2E Tests
if [ "$E2E" = true ]; then
    echo -e "${YELLOW}[E2E] Verificando Playwright...${NC}"
    
    cd frontend || exit 1
    
    # Verificar si Playwright está instalado
    if [ ! -d "node_modules/@playwright/test" ]; then
        echo -e "${YELLOW}[E2E] Instalando Playwright...${NC}"
        npm run test:install
    fi

    E2E_CMD="npx playwright test"
    if [ "$VERBOSE" = true ]; then
        E2E_CMD="$E2E_CMD --reporter=list"
    fi

    run_tests "E2E" "frontend" "$E2E_CMD" false
    TOTAL_TESTS=$((TOTAL_TESTS + 1))
    
    cd ..
fi

# Resumen
echo ""
echo -e "${CYAN}========================================${NC}"
echo -e "${CYAN}  RESUMEN DE TESTS${NC}"
echo -e "${CYAN}========================================${NC}"
echo -e "Total de suites: $TOTAL_TESTS"
echo -e "${GREEN}✅ Pasaron: $PASSED_TESTS${NC}"
echo -e "${RED}❌ Fallaron: $FAILED_TESTS${NC}"
echo ""

if [ $FAILED_TESTS -eq 0 ]; then
    echo -e "${GREEN}🎉 ¡Todos los tests pasaron!${NC}"
    exit 0
else
    echo -e "${YELLOW}⚠️  Algunos tests fallaron. Revisa los logs arriba.${NC}"
    exit 1
fi
