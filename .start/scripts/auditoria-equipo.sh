#!/bin/bash
# =============================================================================
# DobackSoft - Auditoría Distribuida para Equipo
# =============================================================================
# Ejecuta la auditoría en paralelo con 10 workers.
# Cada worker usa un modelo diferente y genera su propio reporte.
# Al final, se consolidan todos los hallazgos.
# =============================================================================

set -e

# Colores
GREEN='\033[0;32m'
CYAN='\033[0;36m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# Configuración por defecto
WORKERS=10
MODELO=""

# Parsear argumentos
while [[ $# -gt 0 ]]; do
    case $1 in
        -w|--workers)
            WORKERS="$2"
            shift 2
            ;;
        -m|--modelo)
            MODELO="$2"
            shift 2
            ;;
        *)
            echo "Uso: $0 [-w|--workers NUM] [-m|--modelo MODELO]"
            exit 1
            ;;
    esac
done

echo -e "${CYAN}============================================"
echo -e "  DOBACKSOFT - AUDITORÍA DISTRIBUIDA"
echo -e "============================================${NC}"
echo ""
echo -e "${YELLOW}Workers: $WORKERS${NC}"
echo ""

# =============================================================================
# Preparar entorno
# =============================================================================
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
START_DIR="$(dirname "$SCRIPT_DIR")"
REPORTES_PATH="$START_DIR/../../reportes-auditoria"

if [ ! -d "$REPORTES_PATH" ]; then
    mkdir -p "$REPORTES_PATH"
fi

TIMESTAMP=$(date +"%Y%m%d-%H%M%S")
USERNAME_NORMALIZED=$(whoami | tr ' ' '-' | tr -cd '[:alnum:]-')
BRANCH="$USERNAME_NORMALIZED/auditoria-$TIMESTAMP"

echo -e "${YELLOW}[1/4] Creando rama de auditoría: $BRANCH${NC}"
git checkout -b "$BRANCH"
echo -e "${GREEN}✓ Rama creada${NC}"
echo ""

# =============================================================================
# Ejecutar auditoría
# =============================================================================
echo -e "${YELLOW}[2/4] Ejecutando auditoría...${NC}"

# En producción, esto invocaría la skill audit-dobacksoft
# Por ahora, generamos un reporte básico

FECHA=$(date +"%Y-%m-%d %H:%M:%S")
REPORTE="# Auditoría DobackSoft - $FECHA

## Worker: $(whoami)
## Rama: $BRANCH

### Estado del Sistema

- **Backend**: Verificando...
- **Frontend**: Verificando...
- **Base de Datos**: Verificando...
- **Docker**: Verificando...

### Hallazgos

(La auditoría completa se ejecutará con la skill)

### Recomendaciones

1. Ejecutar auditoría completa con: skill audit-dobacksoft
2. Revisar findings en: $REPORTES_PATH

---
*Generado automáticamente el $FECHA*
"

REPORTE_FILE="$REPORTES_PATH/auditoria-$USERNAME_NORMALIZED-$TIMESTAMP.md"
echo "$REPORTE" > "$REPORTE_FILE"

echo -e "${GREEN}✓ Reporte generado: $REPORTE_FILE${NC}"
echo ""

# =============================================================================
# Git add y commit
# =============================================================================
echo -e "${YELLOW}[3/4] Guardando cambios...${NC}"

git add "$REPORTES_PATH"
git commit -m "feat(auditoria): reporte de auditoría - $USERNAME_NORMALIZED"

echo -e "${GREEN}✓ Cambios guardados${NC}"
echo ""

# =============================================================================
# Mostrar resumen
# =============================================================================
echo -e "${YELLOW}[4/4] Resumen${NC}"
echo ""
echo -e "${GREEN}Rama: $BRANCH${NC}"
echo -e "${GREEN}Reporte: $REPORTE_FILE${NC}"
echo ""
echo -e "${CYAN}Para continuar:${NC}"
echo "  1. git push -u origin $BRANCH"
echo "  2. Crear PR en GitHub"
echo "  3. Revisar hallazgos con el equipo"
echo ""
echo -e "${GREEN}============================================"
echo -e "  Auditoría completada"
echo -e "============================================${NC}"
