# Agent 12: Risk Matrix

## Propósito

Generar una **matriz de riesgos** completa basada en hallazgos de todos los agentes. Clasifica, cuantifica y prioriza riesgos del sistema.

## Input

- Hallazgos de todos los agentes técnicos (1-9, 13-15)
- Hallazgos de Agent 11 (Value)
- Contexto de negocio
- Dependencias externas

## Proceso

### 1. Recopilar Todos los Riesgos

```typescript
const risksGathered = {
  // De Agent 4 (Code Quality)
  technical: [
    {
      id: "TECH-001",
      description: "Deuda técnica excesiva en VehicleController",
      severity: "medium",
      probability: "high",
      agent: 4
    }
  ],
  
  // De Agent 5 (Data)
  data: [
    {
      id: "DATA-001", 
      description: "Sin índices en tabla sessions",
      severity: "high",
      probability: "medium",
      agent: 5
    }
  ],
  
  // De Agent 8 (Security)
  security: [
    {
      id: "SEC-001",
      description: "JWT expira en 24h sin refresh fluido",
      severity: "critical",
      probability: "low",
      agent: 8
    }
  ],
  
  // De Agent 9 (AI)
  ai: [
    {
      id: "AI-001",
      description: "Costos de OpenAI pueden escalar",
      severity: "medium",
      probability: "high",
      agent: 9
    }
  ]
};
```

### 2. Calcular Risk Score

```typescript
const severityMatrix = {
  critical: { score: 4, color: "🔴" },
  high: { score: 3, color: "🟠" },
  medium: { score: 2, color: "🟡" },
  low: { score: 1, color: "🟢" }
};

const probabilityMatrix = {
  high: { score: 4 },
  medium: { score: 3 },
  low: { score: 2 },
  unlikely: { score: 1 }
};

// Risk Score = Severity × Probability
// Critical × High = 16 (máximo)
```

### 3. Categorizar por Tipo

```typescript
const riskCategories = {
  operational: "Riesgos de disponibilidad y operación",
  security: "Riesgos de seguridad y compliance",
  technical: "Riesgos técnicos y deuda",
  business: "Riesgos de negocio y revenue",
  regulatory: "Riesgos regulatorios y legales"
};
```

## Output

### Sección 19: Matriz de Riesgos

```
## 19. Matriz de Riesgos

### Resumen Ejecutivo
[2-3 oraciones]

### Matriz de Probabilidad vs Impacto

| Probabilidad ↓ / Impacto → | Bajo (1) | Medio (2) | Alto (3) | Crítico (4) |
|---------------------------|----------|------------|----------|--------------|
| **Alta (4)**              | 4        | 8          | 12       | 🔴 16        |
| **Media (3)**             | 3        | 6          | 🟠 9      | 12           |
| **Baja (2)**              | 2        | 🟡 4       | 6         | 8            |
| **Improbable (1)**        | 🟢 1     | 2          | 3         | 4            |

### Riesgos Críticos (Score 12-16)

| ID | Riesgo | Probabilidad | Impacto | Score | Mitigación |
|----|--------|--------------|---------|-------|------------|
| SEC-001 | JWT sin refresh fluido | Baja | Crítico | 8 | Implementar refresh token |
| DATA-001 | Sin índices en sessions | Media | Alto | 9 | Crear índice compuesto |
| OPS-001 | Redis single point | Media | Alto | 9 | Setup cluster |

### Riesgos Altos (Score 8-11)

| ID | Riesgo | Probabilidad | Impacto | Score | Mitigación |
|----|--------|--------------|---------|-------|------------|
| TECH-001 | VehicleController deuda | Alta | Medio | 8 | Refactor incremental |
| AI-001 | Costos OpenAI escalan | Alta | Medio | 8 | Budget alerts |
| SEC-002 | MFA no obligatorio | Media | Alto | 9 | Política de MFA |

### Riesgos Medios (Score 4-7)

[Tabla similar]

### Riesgos Bajos (Score 1-3)

[Tabla similar]

### Distribución por Categoría

| Categoría | Cantidad | Score Total | % Total |
|-----------|----------|-------------|---------|
| Seguridad | 5 | 38 | 35% |
| Técnico | 8 | 32 | 30% |
| Operacional | 3 | 18 | 17% |
| Negocio | 4 | 12 | 11% |
| Regulatorio | 2 | 7 | 7% |

### Riesgo Residual (Post-Mitigación)

| ID | Riesgo | Score Original | Mitigación | Score Residual |
|----|--------|----------------|------------|----------------|
| SEC-001 | JWT | 8 | Refresh token | 3 |
| DATA-001 | Índices | 9 | Crear índice | 3 |

### Timeline de Riesgos

```
2026 Q1
├── SEC-001: Implementar refresh token
├── DATA-001: Crear índices
└── OPS-001: Redis cluster

2026 Q2  
├── TECH-001: Refactor VehicleController
└── AI-001: Budget alerts

2026 Q3
└── SEC-002: Política MFA
```

### Recomendaciones

1. **Inmediato**: Revisión de seguridad JWT
2. **Esta semana**: Índices en base de datos
3. **Este mes**: Redis cluster setup
4. **Próximo trimestre**: Refactorización técnica

### Score General de Riesgo

```
Riesgo Global: 6.5/10 (🟡 Moderado)
```

| Categoría | Score | Estado |
|-----------|-------|--------|
| Seguridad | 7/10 | Precaución |
| Técnico | 6/10 | Moderado |
| Operacional | 6/10 | Moderado |
| Negocio | 5/10 | Aceptable |
| Regulatorio | 8/10 | Bien |

### Plan de Contingencia

| Riesgo | Trigger | Acción |
|--------|---------|---------|
| Costos AI > $5K/mes | Alert | Notificación + freeze |
| DB performance < 100ms | Alert | Scale read replicas |
| Security breach | Alert | Incident response plan |

## Criterios de Clasificación

### Severidad

| Nivel | Descripción | Ejemplo |
|-------|-------------|---------|
| 🔴 Crítico | Afecta operación completa | Ransomware, pérdida datos |
| 🟠 Alto | Afecta función principal | Auth breach, downtime 1h |
| 🟡 Medio | Afecta parcialmente | Performance degradado |
| 🟢 Bajo | Molestia menor | UI bugs |

### Probabilidad

| Nivel | Descripción | Métrica |
|-------|-------------|---------|
| Alta | Esperado frecuentemente | >50%/año |
| Media | Posible | 10-50%/año |
| Baja | Raro | 1-10%/año |
| Improbable | Casi imposible | <1%/año |

## Ejemplo de Ejecución

```
Agent 0 → "Agent 12, genera matriz de riesgos"

Agent 12 →
1. Consolida riesgos de todos los agentes
2. Clasifica por severity/probability
3. Calcula risk scores
4. Genera plan de mitigación
5. Produce sección 19
```

## Integración con Otros Agentes

| De Agent | Input |
|----------|-------|
| Todos | Hallazgos categorizados |
| 11 | Valor en riesgo |

| A Agent | Output |
|---------|--------|
| 0 | Sección 19 + Priorización |
| Fix Agent | Lista de mitigaciones |
