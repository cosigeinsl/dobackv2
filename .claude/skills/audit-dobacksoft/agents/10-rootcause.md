# Agent 10: Root Cause Analysis

## Propósito

Realizar **análisis de causa raíz** de los problemas encontrados: aplicar técnicas de "5 Porqués", "Ishikawa", y "Sequence of Events" para llegar al fondo de los issues.

## Input

- Hallazgos de todos los agentes (problemas identificados)
- Logs y errores del sistema
- Incidencias históricas
- Código problemático

## Proceso

### 1. Técnicas de Análisis

```typescript
const techniques = {
  // 5 Porqués - Profundizar 5 niveles
  fiveWhys: {
    problem: "N+1 queries en dashboard",
    why1: "Porque se hacen queries en loop",
    why2: "Porque no hay include/join",
    why3: "Porque el modelo no tiene relaciones",
    why4: "Porque se siguió ORM sin entender",
    why5: "Porque no hubo code review de queries",
    rootCause: "Falta de conocimiento en Prisma"
  },
  
  // Ishikawa - Diagrama de pez
  ishikawa: {
    categories: [
      "Método",      // Procesos
      "Máquina",    // Herramientas
      "Material",   // Datos
      "Medio",      // Ambiente
      "Medición",   // Métricas
      "Personal"    // Gente
    ]
  },
  
  // Sequence of Events - Timeline
  sequence: {
    steps: [
      { time: "10:00", event: "Upload de archivo" },
      { time: "10:01", event: "Parser inicia" },
      { time: "10:05", event: "Timeout en query" },
      { time: "10:05", event: "Error 500" }
    ]
  }
};
```

### 2. Categorizar Causas

```typescript
const causeCategories = {
  process: "Falta de proceso o proceso roto",
  knowledge: "Falta de conocimiento/experiencia",
  tool: "Herramienta inadecuada",
  communication: "Falta de comunicación",
  priority: "Priorización incorrecta",
  architecture: "Decisión arquitectónica",
  resource: "Falta de recursos"
};
```

### 3. Análisis de patterns

```typescript
const patterns = {
  // Problemas recurrentes
  recurring: [
    {
      symptom: "N+1 queries",
      rootCause: "Desconocimiento Prisma",
      occurrence: 12,
      fix: "Code review + training"
    },
    {
      symptom: "Memory leaks",
      rootCause: "Event listeners sin cleanup",
      occurrence: 5,
      fix: "Lint rule + testing"
    }
  ],
  
  // Anti-patterns
  antiPatterns: [
    "try-catch vacío",
    "any sin justificación",
    "console.log en producción",
    "Sync en request handler"
  ]
};
```

## Output

### Sección 17: Análisis Causal

```
## 17. Análisis Causal

### Resumen
[2-3 oraciones]

### Problemas Críticos - Análisis Profundo

#### PROBLEMA 1: Performance degraded en uploads

**Síntoma**: Timeouts en uploads > 10MB

**5 Porqués**:
1. ¿Por qué timeout? → Query tarda > 30s
2. ¿Por qué tarda? → N+1 queries (50+)
3. ¿Por qué N+1? → Loop en lugar de bulk
4. ¿Por qué loop? → Código copy-pasteado
5. ¿Por qué copy-paste? → Sin code review

**🔴 Causa Raíz**: Falta de code review + conocimiento Prisma

**Solución**: 
- Implementar PR reviews obligatorios
- Training en Prisma
- tooling: Query analyzer

---

#### PROBLEMA 2: Memory leaks en WebSocket

**Síntoma**: Memoria crece continuamente

**Ishikawa**:
```
                    ┌──────────┐
                    │ Memory   │
                    │  Leak    │
                    └────┬─────┘
                         │
    ┌─────────┬──────────┼──────────┬─────────┐
    │         │          │          │         │
┌───▼──┐ ┌───▼──┐ ┌───▼──┐ ┌───▼──┐ ┌───▼──┐
│Método │ │Máquina│ │Material│ │Medición│ │Personal│
└───┬───┘ └──┬───┘ └──┬───┘ └──┬───┘ └──┬───┘
    │        │        │        │        │
    ▼        ▼        ▼        ▼        ▼
 Event     No      Missing    No       No
 listener  cleanup 监控      alerts  training
```

**🔴 Causa Raíz**: Event listeners no se limpian

**Solución**:
- Hook de cleanup obligatorio
- Monitoring de memoria
- Testing de memoria

---

### Patrones Recurrentes

| Síntoma | Frecuencia | Causa Raíz | Fix |
|---------|------------|------------|-----|
| N+1 queries | 12 | Conocimiento | Training |
| Memory leaks | 5 | Proceso | Lint rule |
| Auth issues | 8 | Documentación | Checklist |
| Missing validation | 15 | Proceso | Schema |

### Matriz Causa-Efecto

| Causa | Efecto | Problemas | Frecuencia |
|-------|--------|-----------|------------|
| Falta code review | Bugs en prod | 8 | Alta |
| Sin tests | Regression | 12 | Alta |
| Conocimiento | Bad practices | 15 | Alta |
| Deadlines | Shortcuts | 6 | Media |
| Sin documentación | Onboarding | 4 | Media |

### Costos por Causa

| Causa | Impacto $ | Occurrences | Costo Total |
|-------|-----------|-------------|--------------|
| N+1 queries | $50K | 12 | $600K |
| Auth bugs | $100K | 8 | $800K |
| Memory leaks | $30K | 5 | $150K |

### Recomendaciones

1. **Inmediato**: Code review obligatorio
2. **Esta semana**: Training Prisma
3. **Este mes**: Lint rules + tests
4. **Continuo**: Metrics y alerts

### Acciones Correctivas

| # | Acción | Responsable | Fecha | Status |
|---|--------|-------------|-------|--------|
| 1 | Training Prisma | Tech Lead | 2026-04 | 🔄 |
| 2 | PR review checklist | Team | 2026-04 | ✅ |
| 3 | Memory monitoring | DevOps | 2026-05 | 🔄 |

### Conclusión

La causa raíz más común es **falta de conocimiento + proceso**.
No son problemas técnicos, son problemas de proceso y gente.

---

## Técnicas Utilizadas

### 5 Porqués
1. Ask "why" 5 times
2. Get to root cause
3. Address root cause, not symptoms

### Ishikawa (Diagrama Pescado)
1. Identify problem
2. List 6 categories
3. Find causes in each
4. Identify root causes

### Sequence of Events
1. Timeline of events
2. Find where it broke
3. Identify failure point

## Ejemplo de Ejecución

```
Agent 0 → "Agent 10, analiza causa raíz de N+1 queries"

Agent 10 →
1. Aplica 5 Porqués
2. Construye Ishikawa
3. Identifica patrones
4. Genera recomendaciones
5. Produce sección 17
```

## Integración con Otros Agentes

| De Agent | Input |
|----------|-------|
| 4 | Code quality issues |
| 5 | Data issues |
| 7 | Test failures |
| 8 | Security issues |

| A Agent | Output |
|---------|--------|
| 0 | Sección 17 + acciones |
| Fix Agent | Root cause + fix |
