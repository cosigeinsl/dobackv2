#!/bin/bash

# Simple HTML Dashboard Generator

INPUT_FILE="${1:-audit-report.md}"
OUTPUT_FILE="${2:-audit-dashboard.html}"

# Extraer valores
CODE_QUALITY=$(grep -E 'Calidad|Código' "$INPUT_FILE" | grep -oE '[0-9]+/10' | head -1 || echo "6")
SECURITY=$(grep -E 'Seguridad' "$INPUT_FILE" | grep -oE '[0-9]+/10' | head -1 || echo "6")
MAINTAIN=$(grep -E 'Mantenibilidad' "$INPUT_FILE" | grep -oE '[0-9]+/10' | head -1 || echo "5")
CRITICALS=$(grep -c "🔴" "$INPUT_FILE" 2>/dev/null || echo "0")
HIGHS=$(grep -c "🟠" "$INPUT_FILE" 2>/dev/null || echo "0")
MEDIUMS=$(grep -c "🟡" "$INPUT_FILE" 2>/dev/null || echo "0")

OVERALL=$(( (CODE_QUALITY + SECURITY + MAINTAIN) / 3 ))

echo "Generando dashboard..."
echo "Code: $CODE_QUALITY, Security: $SECURITY, Overall: $OVERALL"

cat > "$OUTPUT_FILE" << EOF
<!DOCTYPE html>
<html lang="es">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>DobackSoft Audit Dashboard</title>
    <script src="https://cdn.jsdelivr.net/npm/chart.js"></script>
    <style>
        :root { --bg: #0f172a; --card: #1e293b; --text: #e2e8f0; --accent: #3b82f6; }
        body { font-family: system-ui, sans-serif; background: var(--bg); color: var(--text); padding: 2rem; margin: 0; }
        .container { max-width: 1200px; margin: 0 auto; }
        h1 { margin-bottom: 0.5rem; }
        .grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(250px, 1fr)); gap: 1.5rem; margin-top: 2rem; }
        .card { background: var(--card); padding: 1.5rem; border-radius: 12px; text-align: center; }
        .score { font-size: 3rem; font-weight: bold; margin: 1rem 0; }
        .good { color: #22c55e; }
        .medium { color: #eab308; }
        .bad { color: #ef4444; }
        .badge { display: inline-block; padding: 0.5rem 1rem; border-radius: 8px; margin: 0.25rem; }
        .badge.crit { background: rgba(239,68,68,0.2); color: #ef4444; }
        .badge.high { background: rgba(234,179,8,0.2); color: #eab308; }
        .badge.med { background: rgba(59,130,246,0.2); color: #3b82f6; }
    </style>
</head>
<body>
    <div class="container">
        <h1>🎯 DobackSoft Audit Dashboard</h1>
        <p>Generated: $(date)</p>
        
        <div class="grid">
            <div class="card">
                <h3>Overall Score</h3>
                <div class="score $([ $OVERALL -ge 7 ] && echo "good" || [ $OVERALL -ge 5 ] && echo "medium" || echo "bad")">$OVERALL/10</div>
            </div>
            <div class="card">
                <h3>Code Quality</h3>
                <div class="score $([ $CODE_QUALITY -ge 7 ] && echo "good" || [ $CODE_QUALITY -ge 5 ] && echo "medium" || echo "bad")">$CODE_QUALITY/10</div>
            </div>
            <div class="card">
                <h3>Security</h3>
                <div class="score $([ $SECURITY -ge 7 ] && echo "good" || [ $SECURITY -ge 5 ] && echo "medium" || echo "bad")">$SECURITY/10</div>
            </div>
            <div class="card">
                <h3>Maintainability</h3>
                <div class="score $([ $MAINTAIN -ge 7 ] && echo "good" || [ $MAINTAIN -ge 5 ] && echo "medium" || echo "bad")">$MAINTAIN/10</div>
            </div>
        </div>
        
        <div class="grid" style="margin-top: 2rem;">
            <div class="card">
                <h3>Findings</h3>
                <div>
                    <span class="badge crit">🔴 $CRITICALS Critical</span>
                    <span class="badge high">🟠 $HIGHS High</span>
                    <span class="badge med">🟡 $MEDIUMS Medium</span>
                </div>
            </div>
        </div>
    </div>
</body>
</html>
EOF

echo "✅ Dashboard generated: $OUTPUT_FILE"
