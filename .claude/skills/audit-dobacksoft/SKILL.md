---
name: audit-dobacksoft
description: >
  Auditoría forense adversarial de DobackSoft V3. Sistema multiagente especializado con
  protocolo de doble ciego. Produce Documento Maestro defendible ante dirección.
  Incluyemodo Quick Audit, Script Standalone, Dashboard HTML, Jira Integration,
  Historical Tracking y Multi-idioma.
  Trigger: "audit dobacksoft", "auditoría completa", "auditoría forense", "quick audit",
  "auditar proyecto", "revisar código"
license: Apache-2.0
metadata:
  author: gentleman-programming
  version: "5.0-ULTIMATE"
---

## Propósito

**No somos programadores - somos profesionales del software.**

Esta skill genera una auditoría que demuestra:
- **Metodología rigurosa** - proceso sistemático verificable
- **Pensamiento arquitectónico** - decisiones con trade-offs explícitos
- **Orientación a negocio** - cada finding tiene impacto en el producto
- **Madurez profesional** - evidencia, no opiniones

**El documento maestro debe impresionar a dirección y ser defendible ante auditoría externa.**

---

## Flujo de Empleado (Self-Service)

Cualquier empleado de Cosigein SL con acceso al repo puede ejecutar esta auditoría.
El flujo es OBLIGATORIO y se ejecuta en este orden:

### Paso 1: Presentación del Empleado

Al iniciar la auditoría, el agente DEBE hacer estas preguntas antes de continuar:

1. **Nombre completo** — para la rama y la presentación
2. **Rol en Cosigein SL** — developer, QA, devops, PM, etc.
3. **Experiencia** — años de experiencia, tecnologías que domina
4. **Objetivo de la auditoría** — qué espera encontrar o aprender
5. **Modo de auditoría** — Quick, Full, Security, o Control Total Extremo

**STOP: No continuar hasta tener respuestas a las 5 preguntas.**

### Paso 2: Crear Rama de Trabajo

```bash
git checkout -b audit/<nombre-empleado>-<YYYY-MM-DD>
# Ejemplo: audit/antonio-hermoso-2026-03-31
```

### Paso 3: Ejecutar Auditoría

Según el modo elegido, ejecutar las fases correspondientes (ver Modos de Ejecución abajo).

### Paso 4: Resolver Findings

El empleado revisa los hallazgos y resuelve lo que pueda. Cada fix se commitea en la rama.
El agente AYUDA al empleado a resolver, NO resuelve solo.

### Paso 5: Generar Presentación Todo-en-Uno

Al finalizar, generar `presentation/<nombre-empleado>-audit-<YYYY-MM-DD>.md` con:

```markdown
# Auditoría DobackSoft V3 — [Nombre Empleado]
## Fecha: [YYYY-MM-DD]

---

## Sobre Mí
- **Nombre**: [nombre]
- **Rol**: [rol en Cosigein SL]
- **Experiencia**: [resumen]
- **Objetivo de esta auditoría**: [objetivo]

---

## Resumen Ejecutivo
[1 párrafo con el estado general del sistema]

### Métricas Clave
| Métrica | Valor |
|---------|-------|
| Archivos totales | X |
| Líneas de código | X |
| % TypeScript | X% |
| Modelos Prisma | X |
| Controllers | X |
| Services | X |
| Tests | X |
| Score Seguridad | X/10 |
| Score Calidad | X/10 |

---

## Hallazgos Principales
### CRITICAL
[tabla con findings CRITICAL]

### HIGH
[tabla con findings HIGH]

### MEDIUM / LOW
[resumen agrupado]

---

## Qué Resolví
[Lista de findings que el empleado resolvió, con:]
- Finding ID y descripción
- Archivo(s) modificado(s)
- Commit hash
- Explicación de la solución

---

## Qué Aprendí
[Reflexión personal sobre lo descubierto — esto es CLAVE para la evaluación]

---

## Plan de Remediación Propuesto
[Priorización de lo que queda pendiente, con estimaciones]

---

## Apéndice: Evidencias
[Fragmentos de código, capturas, logs que respaldan los hallazgos]
```

### Paso 6: Commit y PR

```bash
git add presentation/<nombre>-audit-<fecha>.md
git add docs/CALIDAD/<documento-maestro>.md
git commit -m "audit: [nombre] — auditoría [modo] DobackSoft V3"
# El empleado decide si abre PR o no
```

---

## Modos de Ejecución

### Modo 1: Quick Audit (5 segundos)
Para auditorías rápidas, revisiones de PR, due diligence.

```bash
./scripts/audit.sh quick /path/to/project report.md
```

**Agentes**: 1 (System) + 4 (Code Quality) + 8 (Security)
**Output**: 2-3 páginas

### Modo 2: Full Audit (30+ minutos)
Auditoría completa con todos los agentes.

```bash
./scripts/audit.sh full /path/to/project report.md
# O con Claude Code
```

**Agentes**: Todos (0-15)
**Output**: 50+ páginas

### Modo 3: Security Audit
Solo aspectos de seguridad.

```bash
./scripts/audit.sh security /path/to/project report.md
```

**Agentes**: 8 (Security) + 5 (Data)
**Output**: 10-15 páginas

### Modo 4: Control Total Extremo
Auditoría COMPLETA con máximo rigor. Todos los agentes + Judgment Day doble ciego + cross-validations + fix agent.

**Agentes**: Todos (0-15) con protocolo Judgment Day completo
**Output**: 60+ páginas + presentación + plan de remediación por sprints

---

## 🛠️ Scripts Disponibles

| Script | Uso | Output |
|--------|-----|--------|
| `scripts/audit.sh` | CLI básico | Markdown |
| `scripts/audit-html.sh` | Dashboard HTML | HTML interactivo |
| `scripts/audit-jira.sh` | Export a Jira | JSON para import |
| `scripts/audit-compare.sh` | Comparar auditorías | Diff report |

---

## Arquitectura del Sistema

```
┌────────────────────────────────────────────────────────────────────┐
│                 audit-dobacksoft v4.0 (OPTIMIZED)                 │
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
│    ├─ Agent 5: Data & Persistence                                 │
│    ├─ Agent 7: Testing                                            │
│    ├─ Agent 8: Security                                           │
│    ├─ Agent 9: AI Integration                                     │
│    ├─ Agent 13: System Operations                                 │
│    ├─ Agent 14: Training Module                                   │
│    └─ Agent 15: GitHub Ecosystem                                  │
├────────────────────────────────────────────────────────────────────┤
│  FASE C: SÍNTESIS (Agent 0)                                        │
│    └─ Absorbe: Code Quality + Chronology + Root Cause + Value + Risk │
├────────────────────────────────────────────────────────────────────┤
│  FASE D: DOCUMENTO MAESTRO                                          │
│    └─ Agent 0: Director (síntesis + cross-validation)              │
└────────────────────────────────────────────────────────────────────┘
```

## Motor: Judgment Day

Cada agente se ejecuta con **2 jueces ciegos**:
- Parallel blind review (delegation asíncrono)
- Verdict: CONFIRMED / SUSPECT / CONTRADICTION
- Fix Agent para confirmados
- Re-judge (máximo 2 iteraciones)

**Hereda de:** `judgment-day` skill

---

## Modos de Ejecución

### Modo Completo (Default)
Ejecuta todas las fases y agentes. Genera documento de 50+ páginas.

### Modo Quick Audit (Lite)
Para auditorías rápidas cuando no hay tiempo para el proceso completo.

```
PHASE 0 — EXPLORATION (Quick)
  Step 0: Auto-detect stack (package.json)
  Step 1: Quick structure map

PHASE B — QUICK AUDIT
  Step 1: Agent 1 (System) → Quick scan
  Step 2: Agent 8 (Security) → Quick scan
  Step 3: Agent 4 (Code Quality) → Quick scan

OUTPUT: Quick Report (2-3 páginas)
  - Resumen Ejecutivo
  - Top 5 Hallazgos
  - Score General
  - Recomendaciones Inmediatas
```

**Cuándo usar Quick Audit**:
- Revisión de PR
- Auditoría de seguridad exprés
- Due diligence rápido
- Checkpoint de estado

**Cuándo NO usar Quick Audit**:
- Auditoría completa
- Presentación a dirección
- Compliance externo

---

## Fases de Ejecución (Completo)

```
PHASE 0 — EXPLORATION (Autodiscover)
  Step 0: Auto-detect stack (package.json, tsconfig, estructura)
  Step 1: Map project structure (backend/, frontend/, prisma/)
  Step 2: Identify modules (routes, controllers, services)

PHASE A — RECONSTRUCTION
  Step 3: Agent 1 → JD judges → Synthesize
  Step 4: Agent 2 + Agent 3 → parallel pairs → Synthesize
  Step 5: Cross-validate 1↔2, 1↔3

PHASE B — DEEP AUDIT
  Step 6: Agents 4,5,6 → 3 pairs → Synthesize
  Step 7: Agents 7,8,9 → 3 pairs → Synthesize
  Step 8: Agent 13 → JD judges → Synthesize
  Step 9: Agent 14 → JD judges → Synthesize
  Step 9b: Agent 15 → JD judges → Synthesize
  Step 10: Cross-validate 4↔5, 4↔9, 7↔13, 14↔8, 15↔6

PHASE C — CAUSAL ANALYSIS
  Step 11: Agents 10,11,12 → 3 pairs → Synthesize
  Step 12: Cross-validate 5↔10, 6↔11, 7↔12, 10↔ALL

PHASE D — MASTER DOCUMENT
  Step 13: Collect confirmed CRITICALs
  Step 14: Fix Agent → apply fixes
  Step 15: Re-judge affected
  Step 16: Agent 0 → Master Document (18+ sections)
```

---

## Reglas Forenses

| Regla | Descripción |
|-------|-------------|
| **Evidencia** | Toda afirmación requiere prueba verificable |
| **Certeza** | Niveles: CONFIRMED FACT / REASONED INFERENCE / HYPOTHESIS |
| **Atribución** | Problemas por capa responsable (no personas) |
| **Impacto** | Todo finding tiene impacto de negocio cuantificado |
| **No-blame** | Analizamos sistemas, no personas |
| **Reproducible** | Cualquier modelo/IDE puede ejecutar la misma auditoría |

---

## Autodiscover (Phase 0 - CRÍTICO)

La auditoría debe descubirir el proyecto, NO depender de contexto hardcodeado.

### Stack Detection
- **Backend**: Buscar `package.json`, detectar Express/Fastify, TypeScript
- **Frontend**: Buscar `package.json`, detectar React/Angular/Vue, Vite/Webpack
- **DB**: Leer `prisma/schema.prisma` o `*.sql` migrations
- **Auth**: Buscar JWT, OAuth, middleware de auth
- **Queue**: Buscar BullMQ, Redis, workers

### Structure Mapping
```
 backend/src/         → Controllers, Services, Routes, Middleware
 frontend/src/       → Pages, Components, Store, Hooks
 prisma/             → Schema, Migrations
 workers/           → Background jobs
 cron/               → Scheduled tasks
 websocket/          → Real-time handlers
```

### Module Discovery
- Listar TODOS los controllers → dominios funcionales
- Listar TODAS las rutas → APIs expuestas
- Listar TODOS los servicios → responsabilidades
- Listar TODOS los modelos Prisma → datos del sistema

**El resultado de Phase 0 es la "verdad" del proyecto - sin hardcoded assumptions.**

---

## Agentes (Módulos)

| Agent | Nombre | Propósito |
|-------|--------|-----------|
| 0 | Director | Coordinación, síntesis, validación cruzada |
| 1 | System Reconstruction | Arquitectura física: archivos, dependencias, estructura |
| 2 | Functional Map | Dominios de negocio: qué hace el sistema |
| 3 | Architecture & Patterns | Decisiones de diseño, patrones usados |
| 4 | Code Quality | Métricas, clean code, deuda técnica |
| 5 | Data & Persistence | Prisma, queries, performance, migraciones |
| 6 | Tech History | Evolución del código, decisiones históricas |
| 7 | Testing | Cobertura, calidad de tests, strategy |
| 8 | Security | Auth, vulnerabilidades, multi-tenant |
| 9 | AI Integration | OpenAI, uso de IA, prompts, costos |
| 10 | Root Cause Analysis | Análisis causal de problemas |
| 11 | **Value Delivered** | ROI, impacto de negocio, valor por feature |
| 12 | Risk Matrix | Matriz de riesgos, scoring |
| 13 | System Operations | Workers, cron, WebSocket, PDF engine |
| 14 | Training Module | Módulo formación separado |
| 15 | GitHub Ecosystem | Issues, PRs, commits, actions, contributors |

---

## Output: Documento Maestro (18+ Secciones)

```
SECCIÓN EJECUTIVA
1. Resumen Ejecutivo (1 página max)
2. Hallazgos Críticos (priorizados por impacto)

METODOLOGÍA
3. Alcance y Enfoque
4. Proceso de Auditoría
5. Herramientas y Técnicas

RECONSTRUCCIÓN
6. Arquitectura del Sistema (Agent 1)
7. Mapa Funcional (Agent 2)
8. Decisiones de Diseño (Agent 3)

AUDITORÍA TÉCNICA
9. Calidad de Código (Agent 4)
10. Datos y Persistencia (Agent 5)
11. Historia Técnica (Agent 6)
12. Testing y Fiabilidad (Agent 7)
13. Seguridad (Agent 8)
14. Integración IA (Agent 9)
15. Operaciones (Agent 13)
16. Módulo Training (Agent 14)

ANÁLISIS
17. Análisis Causal (Agent 10)
18. Valor Entregado (Agent 11)
19. Matriz de Riesgos (Agent 12)

REMEDIACIÓN
20. Plan de Acción
21. Priorización
22. Estimación de Esfuerzo

APÉNDICES
A. Evidencias Detalladas
B. Veredicto de Jueces
C. Items Escalados
D. Contradicciones
E. Glosario
```

---

## Criterios de Findings

### CRITICAL (Debe arreglarse ya)
- Bypass de autenticación/autorización
- Exposición de secrets
- SQL injection, XSS
- Datos de clientes expuestos
- Pérdida de datos potencial

### HIGH (Arreglar en sprint actual)
- N+1 queries sin índice
- Falta de validación de inputs
- Error handling inconsistente
- Performance degradada

### MEDIUM (Arreglar en siguiente sprint)
- Deuda técnica (`: any` sin justificación)
- Código duplicado
- Missing tests en paths críticos

### LOW / SUGGESTION
- Mejoras de code style
- Refactors menores
- Documentación

---

## Métricas de Calidad (Autocalculate)

La auditoría debe calcular automáticamente:

| Métrica | Cómo |
|---------|------|
| **% TypeScript** | Archivos .ts / total |
| **Coverage** | Lines covered / total (de tests) |
| **Debt ratio** | `: any` + console.log / total líneas |
| **API surface** | Rutas públicas vs protegidas |
| **Test coverage** | % archivos con tests |
| **Security score** | Rutas auth / total |
| **Multi-tenant compliance** | Rutas con req.orgId / rutas protegidas |

---

## Lenguaje

- **ES**: "Auditoría iniciada", "Jueces en paralelo", "Hallazgo confirmado: [evidencia]"
- **EN**: "Audit initiated", "Both judges working", "Finding confirmed: [evidence]"

---

## Nota sobre Valor Profesional

Esta auditoría NO es solo técnica - es una **herramienta de demostración de valor**.

El documento debe:
- Ser legible por dirección (no solo devs)
- Cuantificar impacto de negocio
- Mostrar metodología rigurosa
- Demostrar profesionalismo extremo

**Cada finding debe responder: "¿Y esto qué impacto tiene en el negocio?"**
