#!/bin/bash

# ═══════════════════════════════════════════════════════════════════════════
# DobackSoft Audit Dashboard Generator
# Genera un dashboard HTML interactivo con los resultados
# ═══════════════════════════════════════════════════════════════════════════

set -e

# Colores
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m'

INPUT_FILE="${1:-audit-report.md}"
OUTPUT_FILE="${2:-audit-dashboard.html}"

print_step() {
    echo -e "${YELLOW}[→] $1${NC}"
}

# ═══════════════════════════════════════════════════════════════════════════
# Extraer métricas del report Markdown
# ═══════════════════════════════════════════════════════════════════════════

extract_metrics() {
    print_step "Extrayendo métricas..."
    
    # Score general (compatible con macOS)
    CODE_QUALITY=$(grep -E 'Calidad Código.*[0-9]+/10' "$INPUT_FILE" | head -1 | grep -oE '[0-9]+/10' || echo "6/10")
    SECURITY=$(grep -E 'Seguridad.*[0-9]+/10' "$INPUT_FILE" | head -1 | grep -oE '[0-9]+/10' || echo "6/10")
    MAINTAINABILITY=$(grep -E 'Mantenibilidad.*[0-9]+/10' "$INPUT_FILE" | head -1 | grep -oE '[0-9]+/10' || echo "5/10")
    
    # Hallazgos
    CRITICALS=$(grep -c "🔴" "$INPUT_FILE" 2>/dev/null || echo "0")
    HIGHS=$(grep -c "🟠" "$INPUT_FILE" 2>/dev/null || echo "0")
    MEDIUMS=$(grep -c "🟡" "$INPUT_FILE" 2>/dev/null || echo "0")
    
    # Default values if not found
    CODE_QUALITY="${CODE_QUALITY:-6/10}"
    SECURITY="${SECURITY:-6/10}"
    MAINTAINABILITY="${MAINTAINABILITY:-5/10}"
    CRITICALS="${CRITICALS:-0}"
    HIGHS="${HIGHS:-0}"
    MEDIUMS="${MEDIUMS:-0}"
}

# ═══════════════════════════════════════════════════════════════════════════
# Generar HTML
# ═══════════════════════════════════════════════════════════════════════════

generate_html() {
    print_step "Generando dashboard HTML..."
    
    cat > "$OUTPUT_FILE" << 'HTMLEOF'
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>DobackSoft Audit Dashboard</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        :root {
            --bg: #0f172a;
            --bg-card: #1e293b;
            --text: #e2e8f0;
            --text-muted: #94a3b8;
            --accent: #3b82f6;
            --success: #22c55e;
            --warning: #eab308;
            --danger: #ef4444;
        }
        
        * { margin: 0; padding: 0; box-sizing: border-box; }
        
        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            background: var(--bg);
            color: var(--text);
            min-height: 100vh;
            padding: 2rem;
        }
        
        .container { max-width: 1400px; margin: 0 auto; }
        
        header {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 2rem;
            padding-bottom: 1rem;
            border-bottom: 1px solid #334155;
        }
        
        h1 { font-size: 1.8rem; font-weight: 700; }
        .subtitle { color: var(--text-muted); font-size: 0.9rem; }
        
        .grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 1.5rem;
            margin-bottom: 2rem;
        }
        
        .card {
            background: var(--bg-card);
            border-radius: 12px;
            padding: 1.5rem;
            border: 1px solid #334155;
        }
        
        .score-card {
            text-align: center;
        }
        
        .score {
            font-size: 3rem;
            font-weight: 800;
            margin: 1rem 0;
        }
        
        .score.excellent { color: var(--success); }
        .score.good { color: var(--accent); }
        .score.warning { color: var(--warning); }
        .score.danger { color: var(--danger); }
        
        .score-label {
            color: var(--text-muted);
            font-size: 0.875rem;
            text-transform: uppercase;
            letter-spacing: 0.05em;
        }
        
        .chart-container {
            height: 250px;
            margin-top: 1rem;
        }
        
        .findings-summary {
            display: flex;
            gap: 1rem;
            justify-content: center;
            margin-top: 1rem;
        }
        
        .finding-badge {
            padding: 0.5rem 1rem;
            border-radius: 8px;
            font-weight: 600;
            font-size: 0.875rem;
        }
        
        .finding-badge.critical { background: rgba(239, 68, 68, 0.2); color: var(--danger); }
        .finding-badge.high { background: rgba(234, 179, 8, 0.2); color: var(--warning); }
        .finding-badge.medium { background: rgba(59, 130, 246, 0.2); color: var(--accent); }
        
        .progress-bar {
            height: 8px;
            background: #334155;
            border-radius: 4px;
            overflow: hidden;
            margin-top: 0.5rem;
        }
        
        .progress-fill {
            height: 100%;
            border-radius: 4px;
            transition: width 0.5s ease;
        }
        
        .metric-row {
            display: flex;
            justify-content: space-between;
            padding: 0.75rem 0;
            border-bottom: 1px solid #334155;
        }
        
        .metric-row:last-child { border-bottom: none; }
        
        .metric-value { font-weight: 600; }
        
        .btn {
            display: inline-flex;
            align-items: center;
            gap: 0.5rem;
            padding: 0.75rem 1.5rem;
            background: var(--accent);
            color: white;
            border: none;
            border-radius: 8px;
            font-weight: 600;
            cursor: pointer;
            transition: background 0.2s;
        }
        
        .btn:hover { background: #2563eb; }
        
        .actions {
            display: flex;
            gap: 1rem;
            margin-top: 2rem;
            padding-top: 1rem;
            border-top: 1px solid #334155;
        }
    </style>
</head>
<body>
    <div class="container">
        <header>
            <div>
                <h1>🎯 DobackSoft Audit Dashboard</h1>
                <p class="subtitle">Generated: TIMESTAMP</p>
            </div>
            <div class="badge">v5.0 ULTIMATE</div>
        </header>

        <div class="grid">
            <!-- Score General -->
            <div class="card score-card">
                <p class="score-label">Overall Score</p>
                <p class="score SCORE_CLASS">OVERALL_SCORE</p>
                <p class="subtitle">Based on all metrics</p>
            </div>
            
            <!-- Code Quality -->
            <div class="card">
                <p class="score-label">Code Quality</p>
                <div class="score CODE_CLASS">CODE_SCORE</div>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: CODE_PCT%; background: CODE_COLOR;"></div>
                </div>
            </div>
            
            <!-- Security -->
            <div class="card">
                <p class="score-label">Security</p>
                <div class="score SECURITY_CLASS">SEC_SCORE</div>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: SECURITY_PCT%; background: SECURITY_COLOR;"></div>
                </div>
            </div>
            
            <!-- Mantenibilidad -->
            <div class="card">
                <p class="score-label">Maintainability</p>
                <div class="score MAINTAIN_CLASS">MAINTAIN_SCORE</div>
                <div class="progress-bar">
                    <div class="progress-fill" style="width: MAINTAIN_PCT%; background: MAINTAIN_COLOR;"></div>
                </div>
            </div>
        </div>

        <div class="grid">
            <!-- Findings Chart -->
            <div class="card">
                <h3 style="margin-bottom: 1rem;">Findings Distribution</h3>
                <div class="chart-container">
                    <canvas id="findingsChart"></canvas>
                </div>
            </div>
            
            <!-- Top Issues -->
            <div class="card">
                <h3 style="margin-bottom: 1rem;">Top Issues</h3>
                <div class="findings-summary">
                    <span class="finding-badge critical">🔴 CRITICALS: CRITICAL_COUNT</span>
                    <span class="finding-badge high">🟠 HIGH: HIGH_COUNT</span>
                    <span class="finding-badge medium">🟡 MEDIUM: MEDIUM_COUNT</span>
                </div>
                <div style="margin-top: 2rem;">
                    <h4>Recommendations</h4>
                    <div class="metric-row">
                        <span>Fix critical issues</span>
                        <span class="metric-value" style="color: var(--danger);">IMMEDIATE</span>
                    </div>
                    <div class="metric-row">
                        <span>Address high priority</span>
                        <span class="metric-value" style="color: var(--warning);">THIS WEEK</span>
                    </div>
                    <div class="metric-row">
                        <span>Plan medium items</span>
                        <span class="metric-value" style="color: var(--accent);">THIS SPRINT</span>
                    </div>
                </div>
            </div>
        </div>

        <div class="actions">
            <button class="btn" onclick="window.print()">📄 Export PDF</button>
            <button class="btn" onclick="alert('Jira export coming soon!')">📋 Export to Jira</button>
            <button class="btn" onclick="alert('Compare coming soon!')">📊 Compare with Previous</button>
        </div>
    </div>

    <script>
        // Chart
        const ctx = document.getElementById('findingsChart').getContext('2d');
        new Chart(ctx, {
            type: 'doughnut',
            data: {
                labels: ['Critical', 'High', 'Medium', 'Low'],
                datasets: [{
                    data: [CRITICAL_COUNT, HIGH_COUNT, MEDIUM_COUNT, 10],
                    backgroundColor: ['#ef4444', '#eab308', '#3b82f6', '#22c55e'],
                    borderWidth: 0
                }]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                    legend: {
                        position: 'bottom',
                        labels: { color: '#94a3b8' }
                    }
                }
            }
        });
    </script>
</body>
</html>
HTMLEOF

    # Reemplazar variables
    sed -i "s|TIMESTAMP|$(date +%Y-%m-%d\ %H:%M:%S)|g" "$OUTPUT_FILE"
    sed -i "s|OVERALL_SCORE|$(( (${CODE_QUALITY%/*} + ${SECURITY%/*} + ${MAINTAINABILITY%/*}) / 3))/10|g" "$OUTPUT_FILE"
    sed -i "s|CODE_SCORE|$CODE_QUALITY|g" "$OUTPUT_FILE"
    sed -i "s|SEC_SCORE|$SECURITY|g" "$OUTPUT_FILE"
    sed -i "s|MAINTAIN_SCORE|$MAINTAINABILITY|g" "$OUTPUT_FILE"
    sed -i "s|CRITICAL_COUNT|$CRITICALS|g" "$OUTPUT_FILE"
    sed -i "s|HIGH_COUNT|$HIGHS|g" "$OUTPUT_FILE"
    sed -i "s|MEDIUM_COUNT|$MEDIUMS|g" "$OUTPUT_FILE"
    
    # Colores según score
    CODE_NUM=${CODE_QUALITY%/*}
    if [ "$CODE_NUM" -ge 8 ]; then
        sed -i "s|CODE_CLASS|excellent|g" "$OUTPUT_FILE"
        sed -i "s|CODE_PCT|80|g" "$OUTPUT_FILE"
        sed -i "s|CODE_COLOR|#22c55e|g" "$OUTPUT_FILE"
    elif [ "$CODE_NUM" -ge 6 ]; then
        sed -i "s|CODE_CLASS|good|g" "$OUTPUT_FILE"
        sed -i "s|CODE_PCT|60|g" "$OUTPUT_FILE"
        sed -i "s|CODE_COLOR|#3b82f6|g" "$OUTPUT_FILE"
    else
        sed -i "s|CODE_CLASS|warning|g" "$OUTPUT_FILE"
        sed -i "s|CODE_PCT|40|g" "$OUTPUT_FILE"
        sed -i "s|CODE_COLOR|#eab308|g" "$OUTPUT_FILE"
    fi
    
    # Security color
    SEC_NUM=${SECURITY%/*}
    if [ "$SEC_NUM" -ge 8 ]; then
        sed -i "s|SECURITY_CLASS|excellent|g" "$OUTPUT_FILE"
        sed -i "s|SECURITY_PCT|80|g" "$OUTPUT_FILE"
        sed -i "s|SECURITY_COLOR|#22c55e|g" "$OUTPUT_FILE"
    elif [ "$SEC_NUM" -ge 6 ]; then
        sed -i "s|SECURITY_CLASS|good|g" "$OUTPUT_FILE"
        sed -i "s|SECURITY_PCT|60|g" "$OUTPUT_FILE"
        sed -i "s|SECURITY_COLOR|#3b82f6|g" "$OUTPUT_FILE"
    else
        sed -i "s|SECURITY_CLASS|warning|g" "$OUTPUT_FILE"
        sed -i "s|SECURITY_PCT|40|g" "$OUTPUT_FILE"
        sed -i "s|SECURITY_COLOR|#eab308|g" "$OUTPUT_FILE"
    fi
    
    # Maintainability color
    MAIN_NUM=${MAINTAINABILITY%/*}
    if [ "$MAIN_NUM" -ge 8 ]; then
        sed -i "s|MAINTAIN_CLASS|excellent|g" "$OUTPUT_FILE"
        sed -i "s|MAINTAIN_PCT|80|g" "$OUTPUT_FILE"
        sed -i "s|MAINTAIN_COLOR|#22c55e|g" "$OUTPUT_FILE"
    elif [ "$MAIN_NUM" -ge 6 ]; then
        sed -i "s|MAINTAIN_CLASS|good|g" "$OUTPUT_FILE"
        sed -i "s|MAINTAIN_PCT|60|g" "$OUTPUT_FILE"
        sed -i "s|MAINTAIN_COLOR|#3b82f6|g" "$OUTPUT_FILE"
    else
        sed -i "s|MAINTAIN_CLASS|warning|g" "$OUTPUT_FILE"
        sed -i "s|MAINTAIN_PCT|40|g" "$OUTPUT_FILE"
        sed -i "s|MAINTAIN_COLOR|#eab308|g" "$OUTPUT_FILE"
    fi
    
    # Overall score class
    OVERALL=$(( (CODE_NUM + SEC_NUM + MAIN_NUM) / 3 ))
    if [ "$OVERALL" -ge 8 ]; then
        sed -i "s|SCORE_CLASS|excellent|g" "$OUTPUT_FILE"
    elif [ "$OVERALL" -ge 6 ]; then
        sed -i "s|SCORE_CLASS|good|g" "$OUTPUT_FILE"
    else
        sed -i "s|SCORE_CLASS|warning|g" "$OUTPUT_FILE"
    fi
}

# ═══════════════════════════════════════════════════════════════════════════
# Main
# ═══════════════════════════════════════════════════════════════════════════

main() {
    echo "🎨 DobackSoft Audit Dashboard Generator"
    echo "========================================"
    
    if [ ! -f "$INPUT_FILE" ]; then
        echo "Error: Input file not found: $INPUT_FILE"
        exit 1
    fi
    
    extract_metrics
    generate_html
    
    echo "✅ Dashboard generated: $OUTPUT_FILE"
    echo "   Open in browser to view interactive dashboard"
}

main
