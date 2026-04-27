# DobackSoft Audit System v5.0 ULTIMATE

> Sistema de auditoría forense multiagente con protocolo de doble ciego. Produce Documento Maestro defendible ante dirección.

## ⚡ Quick Start

```bash
# Quick Audit (5 segundos)
./scripts/audit.sh quick ~/repos/dobackv2 report.md

# Full Audit (con Claude Code)
# "audit dobacksoft"
```

## 🎯Qué es Esto?

**DobackSoft Audit** es un sistema de auditoría que transforma la revisión de código en un proceso:
- **Metodológico** — proceso sistemático verificable
- **Profesional** — documento defendible ante dirección
- **Automatizado** — scripts standalone sin necesidad de IA
- **Multi-perspectiva** — 16 agentes especializados

## 🏗️ Arquitectura

```
┌────────────────────────────────────────────────────────────────────┐
│                 audit-dobacksoft v5.0 ULTIMATE                    │
├────────────────────────────────────────────────────────────────────┤
│  FASE 0: EXPLORACIÓN (Autodiscover)                               │
│    └─ Detectar stack, estructura, módulos                         │
├────────────────────────────────────────────────────────────────────┤
│  FASE A: RECONSTRUCCIÓN                                            │
│    ├─ Agent 1: System Reconstruction                               │
│    ├─ Agent 2: Functional Map                                      │
│    └─ Agent 3: Architecture & Patterns                             │
├────────────────────────────────────────────────────────────────────┤
│  FASE B: AUDITORÍA TÉCNICA (paralelo)                              │
│    ├─ Agent 4: Code Quality                                        │
│    ├─ Agent 5: Data & Persistence                                  │
│    ├─ Agent 6: Tech History                                        │
│    ├─ Agent 7: Testing                                             │
│    ├─ Agent 8: Security                                             │
│    ├─ Agent 9: AI Integration                                      │
│    ├─ Agent 13: System Operations                                  │
│    ├─ Agent 14: Training Module                                   │
│    └─ Agent 15: GitHub Ecosystem                                  │
├────────────────────────────────────────────────────────────────────┤
│  FASE C: ANÁLISIS                                                  │
│    ├─ Agent 10: Root Cause Analysis                               │
│    ├─ Agent 11: Value Delivered                                    │
│    └─ Agent 12: Risk Matrix                                       │
├────────────────────────────────────────────────────────────────────┤
│  FASE D: DOCUMENTO MAESTRO                                          │
│    └─ Agent 0: Director (síntesis)                                │
└────────────────────────────────────────────────────────────────────┘
```

## 📋 Agentes (16)

| Agent | Nombre | Propósito |
|-------|--------|-----------|
| 0 | Director | Coordinación, síntesis |
| 1 | System Reconstruction | Arquitectura física |
| 2 | Functional Map | Dominios de negocio |
| 3 | Architecture & Patterns | Decisiones de diseño |
| 4 | Code Quality | Métricas, deuda técnica |
| 5 | Data & Persistence | Prisma, queries |
| 6 | Tech History | Evolución del código |
| 7 | Testing | Cobertura, calidad |
| 8 | Security | Auth, vulnerabilidades |
| 9 | AI Integration | OpenAI, costos |
| 10 | Root Cause Analysis | Análisis causal |
| 11 | **Value Delivered** | ROI, impacto negocio |
| 12 | Risk Matrix | Matriz de riesgos |
| 13 | System Operations | Workers, cron |
| 14 | Training Module | Módulo formación |
| 15 | GitHub Ecosystem | Issues, PRs |

## 🚀 Modos de Ejecución

### Modo 1: Quick Audit (5 segundos)
```bash
./scripts/audit.sh quick /path/to/project report.md
```
- Autodiscover
- Agents 1, 4, 8
- Output: 2-3 páginas

### Modo 2: Full Audit (30+ minutos)
```bash
./scripts/audit.sh full /path/to/project report.md
```
- Todos los agentes
- 50+ páginas

### Modo 3: Security Audit
```bash
./scripts/audit.sh security /path/to/project report.md
```
- Agents 8, 5
- Output: 10-15 páginas

### Modo 4: Con Claude Code
```
"audit dobacksoft"
"Audita el proyecto completo"
```

## 📁 Estructura

```
audit-dobacksoft/
├── SKILL.md              # Skill principal
├── agents/               # Definiciones de agentes
│   ├── 00-director.md
│   ├── 04-codequality.md
│   ├── 11-value.md
│   └── ...
├── scripts/              # Scripts CLI
│   ├── audit.sh         # Principal
│   ├── audit-compare.sh # Comparar auditorías
│   └── audit-html*.sh   # Dashboard HTML
├── templates/            # Templates
│   ├── config.yaml      # Configuración
│   └── jira-export.md  # Jira integration
└── i18n/               # Multi-idioma
    ├── es.json
    ├── en.json
    └── fr.json
```

## 🎨 Features

- ✅ **16 Agentes especializados**
- ✅ **Modo Quick Audit** (5 seg)
- ✅ **Script Standalone** (sin IA)
- ✅ **Dashboard HTML** interactivo
- ✅ **Jira/Linear Integration**
- ✅ **Historical Comparison**
- ✅ **Template System**
- ✅ **Multi-idioma** (ES/EN/FR)
- ✅ **Judgment Day** (revisión dual)

## 📊 Output

El documento maestro incluye:

1. Resumen Ejecutivo
2. Hallazgos Críticos
3. Metodología
4. Arquitectura
5. Calidad de Código
6. Seguridad
7. Testing
8. Datos
9. Historia Técnica
10. Análisis Causal
11. Valor Entregado
12. Matriz de Riesgos
13. Plan de Acción
14. ...y más

## 🔧 Configuración

### Templates

```yaml
# .audit.yaml
template: executive  # executive, technical, compliance, security
output: markdown     # markdown, html, pdf, json
language: es        # es, en, fr
```

### Jira Integration

```bash
# Exportar hallazgos a Jira
./scripts/audit-jira.sh report.md
```

## 📈 Ejemplo de Output

```markdown
# DobackSoft Audit Report
**Fecha**: 2026-03-31
**Modo**: quick

---

## Resumen Ejecutivo

Auditoría rápida del sistema DobackSoft.

### Score General

| Área | Score |
|------|-------|
| Calidad Código | 🟡 6/10 |
| Seguridad | 🟡 6/10 |
| Mantenibilidad | 🟡 5/10 |

---

## Recomendaciones

1. **Inmediato**: Revisar hallazgos críticos
2. **Corto plazo**: Reducir deuda técnica
3. **Medio plazo**: Mejorar coverage de tests
```

## 🛠️ Requisitos

- Bash 4+
- Git (opcional)
- Claude Code (para modo completo)

## 📝 Licencia

Apache 2.0

## 👤 Autor

Gentleman Programming

---

**¿Preguntas?** Abre un issue en GitHub.
