# Jira Integration Template

## Overview

Este template define el formato de exportación para crear tickets en Jira/Linear desde los hallazgos de la auditoría.

## Formato JSON

```json
{
  "project": "DOBACK",
  "issues": [
    {
      "type": "Bug",
      "summary": "[CRITICAL] SQL Injection vulnerability in user input",
      "description": "## Finding\n\nThe user input in endpoint /api/users is not sanitized...\n\n## Evidence\n\n```typescript\n// Vulnerable code\nconst query = `SELECT * FROM users WHERE id = ${userId}`;\n```\n\n## Recommendation\n\nUse parameterized queries or ORM\n\n## Priority\n- Severity: Critical\n- Impact: High\n- Effort: Medium",
      "priority": "Highest",
      "labels": ["security", "critical", "audit"],
      "components": ["backend"],
      "customFields": {
        "Severity": "Critical",
        "AuditSource": "DobackSoft Audit v5.0",
        "RootCause": "Input validation",
        "EffortEstimate": "M"
      }
    }
  ]
}
```

## Mapeo de Severidad

| Audit Severity | Jira Priority | Linear Priority |
|----------------|---------------|-----------------|
| 🔴 Critical | Highest | Urgent |
| 🟠 High | High | High |
| 🟡 Medium | Medium | Medium |
| 🟢 Low | Low | Backlog |

## Mapeo de Tipo

| Tipo | Jira Type | Linear Type |
|------|-----------|-------------|
| Security | Bug | Issue |
| Performance | Improvement | Issue |
| Code Quality | Technical Debt | Issue |
| Architecture | Story | Epic |

## Script de Export

```bash
# Usage: ./scripts/audit-jira.sh audit-report.md

#!/bin/bash
INPUT="$1"
OUTPUT="jira-import.json"

# Extract findings and generate JSON
jq -n \
  --arg title "$(grep -m1 '# ' "$INPUT")" \
  --arg criticals "$(grep -c '🔴' "$INPUT")" \
  '{
    project: "DOBACK",
    issues: [
      {
        type: "Bug",
        summary: "Audit findings: \($criticals) critical issues",
        priority: "Highest"
      }
    ]
  }' > "$OUTPUT"

echo "Exported to $OUTPUT"
```

## GitHub Issues Export

```json
{
  "project": "dobackv2",
  "issues": [
    {
      "title": "[AUDIT] Critical: SQL Injection",
      "body": "## Finding\n\n...",
      "labels": ["security", "critical", "audit"]
    }
  ]
}
```

## Linear Export

```json
{
  "team": "engineering",
  "issues": [
    {
      "title": "Fix SQL Injection vulnerability",
      "description": "## Finding\n\n...",
      "priority": 0,
      "labels": ["security", "audit"]
    }
  ]
}
```

## Automatización

### GitHub Actions

```yaml
name: Audit to Issues
on:
  workflow_dispatch:
    inputs:
      report:
        description: 'Audit report file'
        required: true

jobs:
  create-issues:
    runs-on: ubuntu-latest
    steps:
      - name: Create issues
        uses: actions/github-script@v6
        with:
          script: |
            const fs = require('fs');
            const report = fs.readFileSync('${{ github.event.inputs.report }}', 'utf8');
            // Parse and create issues
```

### CLI Tool

```bash
# Export audit findings as Jira tickets
npx audit-to-jira --file audit.md --project DOBACK --dry-run

# Export to Linear
npx audit-to-linear --file audit.md --team engineering
```

## Configuración

```yaml
# .audit-jira.yaml
jira:
  host: your-company.atlassian.net
  project: DOBACK
  issueType: Bug
  priorityMapping:
    critical: Highest
    high: High
    medium: Medium
    low: Low

linear:
  team: engineering
  priorityUrgent: 0
  priorityHigh: 1
  priorityMedium: 2
  priorityLow: 3

github:
  owner: hermoso92
  repo: dobackv2
  label: audit
```

## Ejemplo Completo

Input (audit.md):
```markdown
## Hallazgos

### 🔴 CRITICAL: SQL Injection

El input del usuario no está sanitizado...

### 🟠 HIGH: Missing indexes

La tabla sessions no tiene índices...
```

Output (jira-import.json):
```json
{
  "project": "DOBACK",
  "issues": [
    {
      "type": "Bug",
      "summary": "[CRITICAL] SQL Injection vulnerability",
      "description": "## Finding\n\nEl input del usuario no está sanitizado...",
      "priority": "Highest",
      "labels": ["security", "critical", "audit"]
    },
    {
      "type": "Improvement", 
      "summary": "[HIGH] Missing database indexes",
      "description": "## Finding\n\nLa tabla sessions no tiene índices...",
      "priority": "High",
      "labels": ["performance", "high", "audit"]
    }
  ]
}
```
