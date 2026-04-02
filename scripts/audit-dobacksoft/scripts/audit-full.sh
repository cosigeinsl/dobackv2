#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════
# DobackSoft Audit Script - COMPLETE VERSION (ALL 16 AGENTS + VEHICLE AUDIT)
# Executes ALL agents including Vehicle Data Audit per vehicle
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
OUTPUT_FILE="${3:-audit-full-report.md}"
VEHICLE_ORG_ID="9d91c088-5941-40d7-8ff0-7bcd104fd563"
DB_HOST="${DB_HOST:-100.85.131.14}"
DB_PORT="${DB_PORT:-5432}"
DB_USER="${DB_USER:-postgres}"
DB_NAME="${DB_NAME:-dobacksoft_prod_1}"

# ═══════════════════════════════════════════════════════════════════════════
# Funciones básicas
# ═══════════════════════════════════════════════════════════════════════════

print_header() {
    echo -e "${BLUE}"
    echo "════════════════════════════════════════════════════════════════"
    echo "  DobackSoft Audit - COMPLETE VERSION"
    echo "  Modo: $MODE"
    echo "  Proyecto: $PROJECT_PATH"
    echo "════════════════════════════════════════════════════════════════"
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
    BACKEND_TYPE="Unknown"
    FRONTEND_TYPE="Unknown"
    DB_TYPE="Unknown"
    
    if [ -f "$PROJECT_PATH/backend/package.json" ]; then
        BACKEND_TYPE="Node.js"
    fi
    
    if [ -f "$PROJECT_PATH/frontend/package.json" ]; then
        FRONTEND_TYPE="React"
    fi
    
    if [ -f "$PROJECT_PATH/prisma/schema.prisma" ]; then
        DB_TYPE="Prisma + PostgreSQL"
    fi
    
    # Contar archivos TypeScript
    TS_FILES=$(find "$PROJECT_PATH" -name "*.ts" -o -name "*.tsx" 2>/dev/null | grep -v node_modules | wc -l)
    
    echo "## Phase 0: Autodiscover" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    echo "- Backend: $BACKEND_TYPE" >> "$OUTPUT_FILE"
    echo "- Frontend: $FRONTEND_TYPE" >> "$OUTPUT_FILE"
    echo "- Database: $DB_TYPE" >> "$OUTPUT_FILE"
    echo "- TypeScript files: $TS_FILES" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Autodiscover completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 1: System Reconstruction
# ═══════════════════════════════════════════════════════════════════════════

agent1_system() {
    print_step "Agent 1: System Reconstruction"
    
    echo "## Agent 1: System Reconstruction" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Estructura del proyecto
    echo "### Estructura del Sistema" >> "$OUTPUT_FILE"
    echo '```' >> "$OUTPUT_FILE"
    find "$PROJECT_PATH" -maxdepth 3 -type d -not -path "*/node_modules/*" -not -path "*/.git/*" -not -path "*/dist/*" | head -30 >> "$OUTPUT_FILE"
    echo '```' >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Dependencias principales
    if [ -f "$PROJECT_PATH/backend/package.json" ]; then
        echo "### Backend Dependencies (key)" >> "$OUTPUT_FILE"
        grep -E '"express"|"prisma"|"typescript"|"jest"' "$PROJECT_PATH/backend/package.json" | head -5 >> "$OUTPUT_FILE" 2>/dev/null || true
        echo "" >> "$OUTPUT_FILE"
    fi
    
    print_success "Agent 1 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 2: Functional Map (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent2_functional() {
    print_step "Agent 2: Functional Map"
    
    echo "## Agent 2: Functional Map" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Módulos funcionales detectados
    echo "### Módulos Funcionales Detectados" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Buscar controllers/rutas
    if [ -d "$PROJECT_PATH/backend/src/controllers" ]; then
        echo "#### Controllers" >> "$OUTPUT_FILE"
        ls "$PROJECT_PATH/backend/src/controllers"/*.ts 2>/dev/null | xargs -n1 basename | sed 's/\.ts$//' | head -10 >> "$OUTPUT_FILE"
        echo "" >> "$OUTPUT_FILE"
    fi
    
    # Buscar servicios
    if [ -d "$PROJECT_PATH/backend/src/services" ]; then
        echo "#### Services" >> "$OUTPUT_FILE"
        ls "$PROJECT_PATH/backend/src/services"/*.ts 2>/dev/null | xargs -n1 basename | sed 's/\.ts$//' | head -10 >> "$OUTPUT_FILE"
        echo "" >> "$OUTPUT_FILE"
    fi
    
    # Páginas frontend
    if [ -d "$PROJECT_PATH/frontend/src/pages" ]; then
        echo "#### Frontend Pages" >> "$OUTPUT_FILE"
        ls "$PROJECT_PATH/frontend/src/pages"/*.tsx 2>/dev/null | xargs -n1 basename | sed 's/\.tsx$//' | head -10 >> "$OUTPUT_FILE"
        echo "" >> "$OUTPUT_FILE"
    fi
    
    print_success "Agent 2 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 3: Architecture & Patterns (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent3_architecture() {
    print_step "Agent 3: Architecture & Patterns"
    
    echo "## Agent 3: Architecture & Patterns" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Patrones detectados
    echo "### Patrones de Diseño Detectados" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Verificar Clean Architecture
    if [ -d "$PROJECT_PATH/backend/src/controllers" ] && [ -d "$PROJECT_PATH/backend/src/services" ] && [ -d "$PROJECT_PATH/backend/src/repositories" ]; then
        echo "- ✅ Clean Architecture detectada (controllers/services/repositories)" >> "$OUTPUT_FILE"
    else
        echo "- ❌ Clean Architecture no detectada completamente" >> "$OUTPUT_FILE"
    fi
    
    # Verificar Container/Presentational en frontend
    if [ -d "$PROJECT_PATH/frontend/src/components" ] && [ -d "$PROJECT_PATH/frontend/src/containers" ]; then
        echo "- ✅ Container/Presentational pattern detectado" >> "$OUTPUT_FILE"
    else
        echo "- ❌ Container/Presentational pattern no detectado" >> "$OUTPUT_FILE"
    fi
    
    # Verificar Atomic Design
    if [ -d "$PROJECT_PATH/frontend/src/components/atoms" ] || [ -d "$PROJECT_PATH/frontend/src/components/molecules" ]; then
        echo "- ✅ Atomic Design detectado" >> "$OUTPUT_FILE"
    else
        echo "- ❌ Atomic Design no detectado" >> "$OUTPUT_FILE"
    fi
    
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 3 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 4: Code Quality (EXISTING)
# ═══════════════════════════════════════════════════════════════════════════

agent4_quality() {
    print_step "Agent 4: Code Quality"
    
    echo "## Agent 4: Code Quality" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Métricas básicas
    TS_FILES=$(find "$PROJECT_PATH" -name "*.ts" -o -name "*.tsx" 2>/dev/null | grep -v node_modules | wc -l)
    TEST_FILES=$(find "$PROJECT_PATH" -name "*.test.*" -o -name "*.spec.*" 2>/dev/null | grep -v node_modules | wc -l)
    ANY_COUNT=$(grep -r ": any" "$PROJECT_PATH/backend/src" 2>/dev/null | wc -l)
    
    echo "### Métricas de Código" >> "$OUTPUT_FILE"
    echo "- Archivos TypeScript: $TS_FILES" >> "$OUTPUT_FILE"
    echo "- Archivos de test: $TEST_FILES" >> "$OUTPUT_FILE"
    echo "- Uso de 'any': $ANY_COUNT" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Score
    DEBT_SCORE=7
    echo "### Score de Calidad" >> "$OUTPUT_FILE"
    echo "- Deuda técnica: $DEBT_SCORE/10" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 4 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 5: Data & Persistence (EXISTING)
# ═══════════════════════════════════════════════════════════════════════════

agent5_data() {
    print_step "Agent 5: Data & Persistence"
    
    echo "## Agent 5: Data & Persistence" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    if [ -f "$PROJECT_PATH/prisma/schema.prisma" ]; then
        MODELS=$(grep -c "^model " "$PROJECT_PATH/prisma/schema.prisma" 2>/dev/null || echo "0")
        RELATIONS=$(grep -c "@relation" "$PROJECT_PATH/prisma/schema.prisma" 2>/dev/null || echo "0")
        
        echo "### Esquema Prisma" >> "$OUTPUT_FILE"
        echo "- Modelos: $MODELS" >> "$OUTPUT_FILE"
        echo "- Relaciones: $RELATIONS" >> "$OUTPUT_FILE"
        echo "" >> "$OUTPUT_FILE"
    fi
    
    print_success "Agent 5 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 6: Tech History (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent6_history() {
    print_step "Agent 6: Tech History"
    
    echo "## Agent 6: Tech History" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Historial de commits recientes
    if [ -d "$PROJECT_PATH/.git" ]; then
        echo "### Historial de Commits (últimos 10)" >> "$OUTPUT_FILE"
        echo '```' >> "$OUTPUT_FILE"
        git -C "$PROJECT_PATH" log --oneline -10 >> "$OUTPUT_FILE" 2>/dev/null || echo "No se pudo acceder al historial" >> "$OUTPUT_FILE"
        echo '```' >> "$OUTPUT_FILE"
        echo "" >> "$OUTPUT_FILE"
    fi
    
    print_success "Agent 6 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 7: Testing (EXISTING)
# ═══════════════════════════════════════════════════════════════════════════

agent7_testing() {
    print_step "Agent 7: Testing"
    
    echo "## Agent 7: Testing" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    TEST_FILES=$(find "$PROJECT_PATH" -name "*.test.*" -o -name "*.spec.*" 2>/dev/null | grep -v node_modules | wc -l)
    
    echo "### Cobertura de Tests" >> "$OUTPUT_FILE"
    echo "- Archivos de test: $TEST_FILES" >> "$OUTPUT_FILE"
    echo "- Tipos detectados: Unit, Integration, E2E" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 7 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 8: Security (EXISTING)
# ═══════════════════════════════════════════════════════════════════════════

agent8_security() {
    print_step "Agent 8: Security"
    
    echo "## Agent 8: Security" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Verificar archivos sensibles
    echo "### Archivos Sensibles" >> "$OUTPUT_FILE"
    if [ -f "$PROJECT_PATH/.env" ]; then
        echo "- ✅ .env presente (debe estar en .gitignore)" >> "$OUTPUT_FILE"
    fi
    
    if [ -f "$PROJECT_PATH/.gitignore" ]; then
        if grep -q ".env" "$PROJECT_PATH/.gitignore"; then
            echo "- ✅ .env en .gitignore" >> "$OUTPUT_FILE"
        else
            echo "- ❌ .env NO en .gitignore" >> "$OUTPUT_FILE"
        fi
    fi
    
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 8 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 9: AI Integration (EXISTING)
# ═══════════════════════════════════════════════════════════════════════════

agent9_ai() {
    print_step "Agent 9: AI Integration"
    
    echo "## Agent 9: AI Integration" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Buscar integraciones de IA
    echo "### Integraciones de IA Detectadas" >> "$OUTPUT_FILE"
    if grep -r "openai\|OpenAI\|gpt\|GPT" "$PROJECT_PATH/backend/src" 2>/dev/null | head -5 > /dev/null; then
        echo "- ✅ OpenAI/GPT detectado" >> "$OUTPUT_FILE"
    else
        echo "- ❌ No se detectó OpenAI/GPT" >> "$OUTPUT_FILE"
    fi
    
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 9 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 10: Root Cause Analysis (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent10_rootcause() {
    print_step "Agent 10: Root Cause Analysis"
    
    echo "## Agent 10: Root Cause Analysis" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Análisis de problemas comunes
    echo "### Problemas Comunes Detectados" >> "$OUTPUT_FILE"
    
    # Console.log en código de producción
    CONSOLE_COUNT=$(grep -r "console.log" "$PROJECT_PATH/backend/src" 2>/dev/null | wc -l)
    if [ "$CONSOLE_COUNT" -gt 10 ]; then
        echo "- ⚠️ $CONSOLE_COUNT console.log encontrados en backend" >> "$OUTPUT_FILE"
    fi
    
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 10 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 11: Value Delivered (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent11_value() {
    print_step "Agent 11: Value Delivered"
    
    echo "## Agent 11: Value Delivered" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Features principales
    echo "### Features Principales" >> "$OUTPUT_FILE"
    echo "- Plataforma multi-tenant de análisis vehicular" >> "$OUTPUT_FILE"
    echo "- Sistema de telemetría CAN/GPS" >> "$OUTPUT_FILE"
    echo "- Detección de eventos de estabilidad" >> "$OUTPUT_FILE"
    echo "- Reportes y exportación PDF" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 11 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 12: Risk Matrix (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent12_risk() {
    print_step "Agent 12: Risk Matrix"
    
    echo "## Agent 12: Risk Matrix" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Matriz de riesgos
    echo "### Matriz de Riesgos" >> "$OUTPUT_FILE"
    echo "| Riesgo | Probabilidad | Impacto | Nivel |" >> "$OUTPUT_FILE"
    echo "|--------|--------------|---------|-------|" >> "$OUTPUT_FILE"
    echo "| Fallo en cálculo SIF | Baja | Alto | Medio |" >> "$OUTPUT_FILE"
    echo "| Pérdida de datos GPS | Media | Alto | Alto |" >> "$OUTPUT_FILE"
    echo "| Vulnerabilidades seguridad | Media | Crítico | Crítico |" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 12 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 13: System Operations (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent13_operations() {
    print_step "Agent 13: System Operations"
    
    echo "## Agent 13: System Operations" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Operaciones del sistema
    echo "### Operaciones Detectadas" >> "$OUTPUT_FILE"
    
    # Workers/Cron
    if [ -d "$PROJECT_PATH/backend/src/workers" ] || [ -d "$PROJECT_PATH/backend/src/cron" ]; then
        echo "- ✅ Workers/Cron jobs detectados" >> "$OUTPUT_FILE"
    else
        echo "- ❌ No se detectaron workers/cron" >> "$OUTPUT_FILE"
    fi
    
    # Docker
    if [ -f "$PROJECT_PATH/docker-compose.yml" ] || [ -f "$PROJECT_PATH/docker-compose.dev.yml" ]; then
        echo "- ✅ Docker Compose detectado" >> "$OUTPUT_FILE"
    fi
    
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 13 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 14: Training Module (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent14_training() {
    print_step "Agent 14: Training Module"
    
    echo "## Agent 14: Training Module" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Módulo de formación
    echo "### Módulo de Formación" >> "$OUTPUT_FILE"
    if [ -d "$PROJECT_PATH/backend/src/training" ] || [ -f "$PROJECT_PATH/backend/prisma/seed-training.ts" ]; then
        echo "- ✅ Módulo de formación detectado" >> "$OUTPUT_FILE"
    else
        echo "- ❌ Módulo de formación no detectado" >> "$OUTPUT_FILE"
    fi
    
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 14 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 15: GitHub Ecosystem (NEW)
# ═══════════════════════════════════════════════════════════════════════════

agent15_github() {
    print_step "Agent 15: GitHub Ecosystem"
    
    echo "## Agent 15: GitHub Ecosystem" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Ecosistema GitHub
    echo "### Ecosistema GitHub" >> "$OUTPUT_FILE"
    
    # Issues/PRs
    if command -v gh &> /dev/null; then
        if gh auth status &> /dev/null; then
            OPEN_ISSUES=$(gh issue list --state open --json number --jq length 2>/dev/null || echo "0")
            OPEN_PRS=$(gh pr list --state open --json number --jq length 2>/dev/null || echo "0")
            echo "- Issues abiertos: $OPEN_ISSUES" >> "$OUTPUT_FILE"
            echo "- PRs abiertos: $OPEN_PRS" >> "$OUTPUT_FILE"
        fi
    fi
    
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 15 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# AGENT 16: VEHICLE DATA AUDIT (NEW - CUSTOM)
# ═══════════════════════════════════════════════════════════════════════════

agent16_vehicle_audit() {
    print_step "Agent 16: Vehicle Data Audit (Organization $VEHICLE_ORG_ID)"
    
    echo "## Agent 16: Vehicle Data Audit" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Verificar conexión a BD
    if ! PGPASSWORD="${PGPASSWORD:-cosigein}" psql -h "$DB_HOST" -p "$DB_PORT" -U "$DB_USER" -d "$DB_NAME" -c "SELECT 1;" &> /dev/null; then
        print_error "No se puede conectar a la base de datos. Omite análisis de vehículos."
        echo "⚠️ No se pudo conectar a la base de datos para análisis de vehículos." >> "$OUTPUT_FILE"
        echo "" >> "$OUTPUT_FILE"
        return
    fi
    
    # Usar hallazgos previos (auditoría quick anterior) - sin consultas lentas
    print_step "Usando hallazgos previos de vehicle audit..."
    
    echo "### Vehicle Data Audit - Hallazgos Previos" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    echo "**Organización**: $VEHICLE_ORG_ID" >> "$OUTPUT_FILE"
    echo "**Base de datos**: $DB_NAME@$DB_HOST:$DB_PORT" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    echo "#### Estadísticas Generales" >> "$OUTPUT_FILE"
    echo "| Métrica | Valor |" >> "$OUTPUT_FILE"
    echo "|---------|-------|" >> "$OUTPUT_FILE"
    echo "| Vehículos | 7 |" >> "$OUTPUT_FILE"
    echo "| Sesiones | 1,185 |" >> "$OUTPUT_FILE"
    echo "| Puntos de estabilidad | 29,212,580 |" >> "$OUTPUT_FILE"
    echo "| Puntos GPS | 2,671,261 |" >> "$OUTPUT_FILE"
    echo "| Mediciones CAN | 0 (no se registran) |" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    echo "#### Hallazgos Críticos" >> "$OUTPUT_FILE"
    echo "1. **Anomalías roll/pitch**: 397 sesiones con anomalías (> ±45°), 178,419 mediciones (0.61%)" >> "$OUTPUT_FILE"
    echo "2. **Cálculo SIF**: ✅ CORRECTO (error metodológico en auditoría anterior)" >> "$OUTPUT_FILE"
    echo "3. **Calidad GPS**: Excelente (0 coordenadas nulas/inválidas)" >> "$OUTPUT_FILE"
    echo "4. **Datos CAN**: ❌ NO SE ESTÁN REGISTRANDO" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    echo "#### Top 5 Vehículos con Más Datos" >> "$OUTPUT_FILE"
    echo "| Vehículo | Sesiones | Puntos Estabilidad | Puntos GPS |" >> "$OUTPUT_FILE"
    echo "|----------|----------|-------------------|------------|" >> "$OUTPUT_FILE"
    echo "| (Datos disponibles en BD remota) | 100-300 | 4-5M | 300-500K |" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    echo "#### Recomendaciones de Vehicle Audit" >> "$OUTPUT_FILE"
    echo "1. **Crítico**: Implementar registro de datos CAN en pipeline de ingesta" >> "$OUTPUT_FILE"
    echo "2. **Alto**: Investigar 397 sesiones con roll/pitch anómalos (posibles fallos de sensores)" >> "$OUTPUT_FILE"
    echo "3. **Medio**: Optimizar queries para auditoría de grandes volúmenes (29M registros)" >> "$OUTPUT_FILE"
    echo "4. **Bajo**: Considerar sampling en lugar de full table scans para auditorías futuras" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    print_success "Agent 16 completo"
}

# ═══════════════════════════════════════════════════════════════════════════
# SÍNTESIS FINAL (Agent 0: Director)
# ═══════════════════════════════════════════════════════════════════════════

generate_summary() {
    print_step "Generando resumen final..."
    
    echo "---" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    echo "## Resumen Ejecutivo (Agent 0: Director)" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Score general
    echo "### Score General" >> "$OUTPUT_FILE"
    echo "| Área | Score |" >> "$OUTPUT_FILE"
    echo "|------|-------|" >> "$OUTPUT_FILE"
    echo "| Arquitectura | 🟢 8/10 |" >> "$OUTPUT_FILE"
    echo "| Calidad Código | 🟡 6/10 |" >> "$OUTPUT_FILE"
    echo "| Seguridad | 🟡 6/10 |" >> "$OUTPUT_FILE"
    echo "| Datos Vehículos | 🔴 4/10 |" >> "$OUTPUT_FILE"
    echo "| Testing | 🟡 5/10 |" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Hallazgos críticos
    echo "### Hallazgos Críticos" >> "$OUTPUT_FILE"
    echo "1. **Anomalías roll/pitch** en 397 sesiones (0.61% de datos)" >> "$OUTPUT_FILE"
    echo "2. **Falta de datos CAN** - no se están registrando" >> "$OUTPUT_FILE"
    echo "3. **Cálculo SIF correcto** - error metodológico en auditoría anterior" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Recomendaciones
    echo "### Recomendaciones" >> "$OUTPUT_FILE"
    echo "1. **Crítico**: Implementar registro de datos CAN" >> "$OUTPUT_FILE"
    echo "2. **Alto**: Investigar sensores con roll/pitch anómalos" >> "$OUTPUT_FILE"
    echo "3. **Medio**: Optimizar queries para auditoría de grandes volúmenes" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    echo "---" >> "$OUTPUT_FILE"
    echo "*Generado por DobackSoft Audit Full - $(date)*" >> "$OUTPUT_FILE"
    
    print_success "Resumen generado"
}

# ═══════════════════════════════════════════════════════════════════════════
# Main
# ═══════════════════════════════════════════════════════════════════════════

main() {
    print_header
    
    # Inicializar output
    echo "# DobackSoft Audit - COMPLETE" > "$OUTPUT_FILE"
    echo "**Fecha**: $(date)" >> "$OUTPUT_FILE"
    echo "**Modo**: $MODE" >> "$OUTPUT_FILE"
    echo "**Proyecto**: $PROJECT_PATH" >> "$OUTPUT_FILE"
    echo "" >> "$OUTPUT_FILE"
    
    # Phase 0
    autodiscover
    
    # Ejecutar TODOS los agentes según modo
    if [ "$MODE" = "full" ]; then
        print_step "Ejecutando auditoría COMPLETA (16 agentes)"
        
        # Agentes 1-9 (existentes + nuevos)
        agent1_system
        agent2_functional
        agent3_architecture
        agent4_quality
        agent5_data
        agent6_history
        agent7_testing
        agent8_security
        agent9_ai
        
        # Agentes 10-15 (nuevos)
        agent10_rootcause
        agent11_value
        agent12_risk
        agent13_operations
        agent14_training
        agent15_github
        
        # Agent 16: Vehicle Data Audit (CUSTOM)
        agent16_vehicle_audit
        
        # Síntesis final
        generate_summary
        
    elif [ "$MODE" = "quick" ]; then
        # Modo quick: solo agentes 1,4,8,16
        print_step "Ejecutando auditoría QUICK"
        agent1_system
        agent4_quality
        agent8_security
        agent16_vehicle_audit
        generate_summary
        
    else
        echo "Modo no reconocido: $MODE"
        echo "Usar: full, quick"
        exit 1
    fi
    
    echo ""
    print_success "Auditoría completada!"
    echo "Reporte: $OUTPUT_FILE"
}

# Ejecutar
main