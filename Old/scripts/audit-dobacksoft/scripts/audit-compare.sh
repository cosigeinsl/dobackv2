#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════
# DobackSoft Audit Historical Comparison
# Compara auditorías anteriores para ver evolución
# ═══════════════════════════════════════════════════════════════════════════

set -e

AUDIT_DIR="${1:-.audits}"
CURRENT="${2:-audit-report.md}"
OUTPUT="${3:-comparison-report.md}"

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

print_step() {
    echo -e "${YELLOW}[→] $1${NC}"
}

# ═══════════════════════════════════════════════════════════════════════════
# Extraer scores
# ═══════════════════════════════════════════════════════════════════════════

extract_scores() {
    local file="$1"
    
    # Extraer scores
    CODE=$(grep -oP 'Code Quality.*?\d+/10' "$file" | grep -oP '\d+' | head -1 || echo "0")
    SECURITY=$(grep -oP 'Security.*?\d+/10' "$file" | grep -oP '\d+' | head -1 || echo "0")
    MAINTAIN=$(grep -oP 'Maintainability.*?\d+/10' "$file" | grep -oP '\d+' | head -1 || echo "0")
    OVERALL=$(( (CODE + SECURITY + MAINTAIN) / 3 ))
    
    # Contar findings
    CRITICALS=$(grep -c "🔴" "$file" 2>/dev/null || echo "0")
    HIGHS=$(grep -c "🟠" "$file" 2>/dev/null || echo "0")
    MEDIUMS=$(grep -c "🟡" "$file" 2>/dev/null || echo "0")
    
    # Fecha
    DATE=$(grep -oP '\d{4}-\d{2}-\d{2}' "$file" | head -1 || echo "unknown")
    
    echo "$DATE|$CODE|$SECURITY|$MAINTAIN|$OVERALL|$CRITICALS|$HIGHS|$MEDIUMS"
}

# ═══════════════════════════════════════════════════════════════════════════
# Comparar
# ═══════════════════════════════════════════════════════════════════════════

compare() {
    print_step "Buscando auditorías anteriores..."
    
    # Buscar auditorías previas
    if [ ! -d "$AUDIT_DIR" ]; then
        mkdir -p "$AUDIT_DIR"
        echo "Created $AUDIT_DIR directory"
    fi
    
    # Guardar auditoría actual
    cp "$CURRENT" "$AUDIT_DIR/audit-$(date +%Y%m%d).md"
    
    # Listar auditorías
    AUDITS=$(ls -t "$AUDIT_DIR"/audit-*.md 2>/dev/null | head -5)
    
    if [ -z "$AUDITS" ]; then
        echo "No previous audits found. This is the first one."
        exit 0
    fi
    
    print_step "Comparando con auditorías anteriores..."
    
    # Header
    cat > "$OUTPUT" << 'EOF'
# Audit Comparison Report

## Summary

| Date | Overall | Code | Security | Maintain | Criticals | Highs |
|------|---------|------|----------|----------|-----------|-------|
EOF
    
    # Comparar cada auditoría
    for audit in $AUDITS; do
        data=$(extract_scores "$audit")
        DATE=$(echo "$data" | cut -d'|' -f1)
        CODE=$(echo "$data" | cut -d'|' -f2)
        SECURITY=$(echo "$data" | cut -d'|' -f3)
        MAINTAIN=$(echo "$data" | cut -d'|' -f4)
        OVERALL=$(echo "$data" | cut -d'|' -f5)
        CRITICALS=$(echo "$data" | cut -d'|' -f6)
        HIGHS=$(echo "$data" | cut -d'|' -f7)
        MEDIUMS=$(echo "$data" | cut -d'|' -f8)
        
        echo "| $DATE | $OVERALL/10 | $CODE/10 | $SECURITY/10 | $MAINTAIN/10 | $CRITICALS | $HIGHS |" >> "$OUTPUT"
    done
    
    # Añadir comparativa con anterior
    echo "" >> "$OUTPUT"
    echo "## Trends" >> "$OUTPUT"
    echo "" >> "$OUTPUT"
    
    # Calcular tendencia
    if [ $(echo "$AUDITS" | wc -l) -gt 1 ]; then
        PREV=$(echo "$AUDITS" | tail -1)
        CURR=$(echo "$AUDITS" | head -1)
        
        PREV_DATA=$(extract_scores "$PREV")
        CURR_DATA=$(extract_scores "$CURR")
        
        PREV_OVERALL=$(echo "$PREV_DATA" | cut -d'|' -f5)
        CURR_OVERALL=$(echo "$CURR_DATA" | cut -d'|' -f5)
        
        DIFF=$((CURR_OVERALL - PREV_OVERALL))
        
        if [ "$DIFF" -gt 0 ]; then
            echo "✅ **Overall Score**: +$DIFF points (improved)" >> "$OUTPUT"
        elif [ "$DIFF" -lt 0 ]; then
            echo "🔴 **Overall Score**: $DIFF points (degraded)" >> "$OUTPUT"
        else
            echo "🟡 **Overall Score**: No change" >> "$OUTPUT"
        fi
        
        # Findings comparison
        PREV_CRIT=$(echo "$PREV_DATA" | cut -d'|' -f6)
        CURR_CRIT=$(echo "$CURR_DATA" | cut -d'|' -f6)
        
        DIFF_CRIT=$((CURR_CRIT - PREV_CRIT))
        
        if [ "$DIFF_CRIT" -lt 0 ]; then
            echo "✅ **Critical Issues**: $DIFF_CRIT (fixed)" >> "$OUTPUT"
        elif [ "$DIFF_CRIT" -gt 0 ]; then
            echo "🔴 **Critical Issues**: +$DIFF_CRIT (new)" >> "$OUTPUT"
        else
            echo "🟡 **Critical Issues**: No change" >> "$OUTPUT"
        fi
    fi
    
    echo "" >> "$OUTPUT"
    echo "## Recommendations" >> "$OUTPUT"
    echo "" >> "$OUTPUT"
    echo "1. Continue addressing critical issues" >> "$OUTPUT"
    echo "2. Track progress in next audits" >> "$OUTPUT"
    echo "3. Review trend charts" >> "$OUTPUT"
}

# ═══════════════════════════════════════════════════════════════════════════
# Main
# ═══════════════════════════════════════════════════════════════════════════

main() {
    echo "📊 DobackSoft Audit Comparison Tool"
    echo "===================================="
    
    if [ ! -f "$CURRENT" ]; then
        echo "Error: Current audit not found: $CURRENT"
        exit 1
    fi
    
    compare
    
    echo "✅ Comparison report: $OUTPUT"
    echo "   Previous audits saved in: $AUDIT_DIR"
}

main
