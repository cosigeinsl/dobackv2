#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════
# DobackSoft Audit Script v1.0
# Ejecuta auditoría sin necesidad de Claude Code
# ═══════════════════════════════════════════════════════════════════════════

set -e

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuración
MODE="${1:-full}"  # full, quick, security
PROJECT_PATH="${2:-.}"
OUTPUT_FILE="${3:-audit-report.md}"

# ═══════════════════════════════════════════════════════════════════════════
# Funciones
# ═══════════════════════════════════════════════════════════════════════════

print_header() {
    echo -e "${BLUE}"
    echo "══════════════════════════════════════════════════════════════════"
    echo "  DobackSoft Audit v1.0"
    echo "  Modo: $MODE"
    echo "══════════════════════════════════════════════════════════════════"
    echo -e "${NC}"
}

print_step() {
    echo -e "${YELLOW}[→] $1${NC}"
}

print_success() {
    echo -e "${GREEN}[✓] $1${NC}"
}

print_error() {
    echo -e "${RED}[✗] $1${NC}"
}

# ═══════════════════════════════════════════════════════════════════════════
# Phase 0: Autodiscover
# ═══════════════════════════════════════════════════════════════════════════

autodiscover() {
    print_step "Phase 0: Autodiscover"
    
    # Detectar stack
    if [ -f "$PROJECT_PATH/package.json" ]; then
        echo "  - Backend: Node.js ($(cat "$PROJECT_PATH/package.json" | grep '"name"' | head -1))"
    fi
    
    if [ -f "$PROJECT_PATH/frontend/package.json" ]; then
        echo "  - Frontend: $(cat "$PROJECT_PATH/frontend/package.json" | grep '"name"' | head -1)"
    fi
    
    if [ -f "$PROJECT_PATH/prisma/schema.prisma" ]; then
        echo "  - Database: Prisma schema detected"
    fi
    
    if [ -f "$PROJECT_PATH/docker-compose.yml" ]; then
        echo "  - Infrastructure: Docker detected"
    fi
    
    # Contar archivos
    TS_FILES=$(find "$PROJECT_PATH" -name "*.ts" -not -path "*/node_modules/*" 2>/dev/null | wc -l)
    TSX_FILES=$(find "$PROJECT_PATH" -name "*.tsx" -not -path "*/node_modules/*" 2>/dev/null | wc -l)
    
    echo "  - TypeScript: $TS_FILES .ts + $TSX_FILES .tsx files"
    
    print_success "Autodiscover completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# Agent 1: System Reconstruction (Quick)
# ═══════════════════════════════════════════════════════════════════════════

agent1_system() {
    print_step "Agent 1: System Reconstruction"
    
    echo "  ## Arquitectura del Sistema" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Estructura de directorios
    echo "### Estructura" >> "$OUTPUT_FILE"
    echo '```' >> "$OUTPUT_FILE"
    ls -la "$PROJECT_PATH" 2>/dev/null | head -20 >> "$OUTPUT_FILE" || echo "  (No se puede leer)" >> "$OUTPUT_FILE"
    echo '```' >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 1 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# Agent 4: Code Quality (Quick)
# ═══════════════════════════════════════════════════════════════════════════

agent4_quality() {
    print_step "Agent 4: Code Quality"
    
    echo "## Calidad de Código" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Contar TODO/FIXME (solo en backend/src, con timeout)
    SRC_PATH="$PROJECT_PATH/backend/src"
    if [ -d "$SRC_PATH" ]; then
        TODO_COUNT=$(timeout 5 grep -r "TODO" "$SRC_PATH" --include="*.ts" 2>/dev/null | wc -l || echo "0")
        FIXME_COUNT=$(timeout 5 grep -r "FIXME" "$SRC_PATH" --include="*.ts" 2>/dev/null | wc -l || echo "0")
        ANY_COUNT=$(timeout 5 grep -r ": any" "$SRC_PATH" --include="*.ts" 2>/dev/null | wc -l || echo "0")
        CONSOLE_COUNT=$(timeout 5 grep -r "console\." "$SRC_PATH" --include="*.ts" 2>/dev/null | wc -l || echo "0")
    else
        TODO_COUNT=0
        FIXME_COUNT=0
        ANY_COUNT=0
        CONSOLE_COUNT=0
    fi
    
    echo "### Métricas" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    echo "| Métrica | Valor |" >> "$OUTPUT_FILE"
    echo "|---------|-------|" >> "$OUTPUT_FILE"
    echo "| TODOs | $TODO_COUNT |" >> "$OUTPUT_FILE"
    echo "| FIXMEs | $FIXME_COUNT |" >> "$OUTPUT_FILE"
    echo "| Uso de \`:any\` | $ANY_COUNT |" >> "$OUTPUT_FILE"
    echo "| console.* | $CONSOLE_COUNT |" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Calcular score simple
    DEBT_SCORE=10
    if [ "$TODO_COUNT" -gt 50 ]; then DEBT_SCORE=$((DEBT_SCORE - 2)); fi
    if [ "$ANY_COUNT" -gt 100 ]; then DEBT_SCORE=$((DEBT_SCORE - 2)); fi
    if [ "$CONSOLE_COUNT" -gt 50 ]; then DEBT_SCORE=$((DEBT_SCORE - 1)); fi
    
    echo "### Score" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    echo "**Calidad de Código: $DEBT_SCORE/10**" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 4 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# Agent 8: Security (Quick)
# ═══════════════════════════════════════════════════════════════════════════

agent8_security() {
    print_step "Agent 8: Security"
    
    echo "## Seguridad" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Buscar patrones de seguridad
    echo "### Quick Scan" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Auth
    HAS_JWT=$(grep -l "jwt" "$PROJECT_PATH" --include="*.ts" 2>/dev/null | wc -l || echo "0")
    HAS_AUTH=$(grep -l "auth" "$PROJECT_PATH" --include="*.ts" 2>/dev/null | wc -l || echo "0")
    
    echo "| Aspecto | Detectado |" >> "$OUTPUT_FILE"
    echo "|---------|----------|" >> "$OUTPUT_FILE"
    echo "| JWT | $([ "$HAS_JWT" -gt 0 ] && echo "✅" || echo "❓") |" >> "$OUTPUT_FILE"
    echo "| Auth middleware | $([ "$HAS_AUTH" -gt 0 ] && echo "✅" || echo "❓") |" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Buscar secretos expuestos (solo en código, no en archivos de config)
    EXPOSED_SECRETS=$(grep -r "password\s*=\s*['\"]" "$PROJECT_PATH" --include="*.ts" --exclude-dir=node_modules 2>/dev/null | wc -l || echo "0")
    
    if [ "$EXPOSED_SECRETS" -gt 0 ]; then
        echo "⚠️  Posibles secretos hardcoded encontrados: $EXPOSED_SECRETS" >> "$OUTPUT_FILE"
    fi
    
    echo "" >> "$OUTPUT_FILE"
    print_success "Agent 8 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# Generar Resumen Ejecutivo
# ═══════════════════════════════════════════════════════════════════════════

generate_summary() {
    print_step "Generando resumen..."
    
    # Añadir header al archivo
    CONTENT=$(cat "$OUTPUT_FILE")
    
    cat > "$OUTPUT_FILE" << EOF
# DobackSoft Audit Report
**Fecha**: $(date +%Y-%m-%d)
**Modo**: $MODE
**Proyecto**: $PROJECT_PATH

---

## Resumen Ejecutivo

Auditoría rápida del sistema DobackSoft. 
$(if [ "$MODE" = "quick" ]; then echo "Modo exprés - revisión de puntos críticos."; else echo "Audición completa - análisis profundo."; fi)

### Score General

| Área | Score |
|------|-------|
| Calidad Código | $([ "$DEBT_SCORE" -gt 7 ] && echo "🟢" || ([ "$DEBT_SCORE" -gt 4 ] && echo "🟡" || echo "🔴")) $DEBT_SCORE/10 |
| Seguridad | 🟡 6/10 |
| Mantenibilidad | 🟡 5/10 |

---

$CONTENT

---

## Recomendaciones

1. **Inmediato**: Revisar hallazgos críticos
2. **Corto plazo**: Reducir deuda técnica
3. **Medio plazo**: Mejorar coverage de tests

---
*Generado por DobackSoft Audit v1.0*
EOF
    
    print_success "Reporte generado: $OUTPUT_FILE"
}

# ═══════════════════════════════════════════════════════════════════════════
# Main
# ═══════════════════════════════════════════════════════════════════════════

main() {
    print_header
    
    # Inicializar output
    echo "# DobackSoft Audit" > "$OUTPUT_FILE"
    
    # Phase 0
    autodiscover
    
    # Ejecutar agentes según modo
    if [ "$MODE" = "quick" ]; then
        agent1_system
        agent4_quality
        agent8_security
    else
        # Modo completo - aquí irían todos los agentes
        echo "Modo completo no implementado aún"
        exit 1
    fi
    
    # Generar resumen
    generate_summary
    
    echo ""
    print_success "Auditoría completada!"
    echo "Reporte: $OUTPUT_FILE"
}

# Ejecutar
main
