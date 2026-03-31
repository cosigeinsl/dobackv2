# Agent 4: Code Quality

## Propósito

Analizar la **calidad del código** del proyecto: métricas, deuda técnica, clean code, y recomendaciones de mejora.

## Input

- Código fuente del proyecto
- Configuraciones (tsconfig, eslint, prettier)
- Tests existentes
- Historial de commits recientes

## Proceso

### 1. Métricas Automáticas

```typescript
const codeMetrics = {
  // Lenguajes
  languages: {
    typescript: { files: 450, lines: 120000, percentage: 85 },
    javascript: { files: 20, lines: 3000, percentage: 2 },
    other: { files: 60, lines: 18000, percentage: 13 }
  },
  
  // TypeScript
  typescript: {
    anyUsage: 342,
    anyPercentage: "0.28%",
    strictMode: true,
    unusedExports: 45,
    unusedImports: 78
  },
  
  // Complejidad
  complexity: {
    avgFunctionLength: 25,
    maxFunctionLength: 150,
    cyclomaticAvg: 2.3,
    cyclomaticMax: 18,
    cognitiveAvg: 4.1,
    cognitiveMax: 25
  },
  
  // Deuda
  debt: {
    todoCount: 89,
    fixmeCount: 23,
    hackCount: 5,
    consoleLogCount: 156,
    totalDebtPoints: 450
  }
};
```

### 2. Análisis de Patrones

```typescript
const patterns = {
  // Buenos patrones encontrados
  good: [
    "Uso consistente de async/await",
    "Tipado con interfaces",
    "Middleware bien estructurado",
    "Services con responsabilidad única"
  ],
  
  // Patrones a mejorar
  improve: [
    "Controller gigante en VehicleController (500+ líneas)",
    "Duplicación en calculateDistance",
    "Validación inconsistente entre controladores"
  ]
};
```

### 3. Clean Code Checklist

| Criterio | Estado | Score |
|----------|--------|-------|
| Nombres descriptivos | ✓ | 8/10 |
| Funciones pequeñas | ⚠️ | 6/10 |
| DRY | ⚠️ | 5/10 |
| Tests primero | ✗ | 3/10 |
| Comentarios significativos | ✓ | 7/10 |
| Formato consistente | ✓ | 8/10 |

## Output

### Sección 9: Calidad de Código

```
## 9. Calidad de Código

### Resumen
[2-3 oraciones sobre el estado general]

### Métricas Cuantitativas

| Métrica | Valor | Status |
|---------|-------|--------|
| Total archivos | 530 | - |
| Líneas de código | 141,000 | - |
| TypeScript % | 85% | ✅ |
| TypeScript strict | Yes | ✅ |
| Ratio any | 0.28% | ✅ |
| Complejidad ciclomática avg | 2.3 | ✅ |
| Deuda técnica (puntos) | 450 | ⚠️ |

### Análisis por Módulo

| Módulo | Calidad | Deuda | Recomendación |
|--------|---------|-------|---------------|
| backend/src/controllers | 6/10 | 180 pts | Refactor VehicleController |
| backend/src/services | 8/10 | 45 pts | Mantener |
| backend/src/middleware | 7/10 | 30 pts | Extraer validación |
| frontend/src/pages | 5/10 | 120 pts | Componentización |

### Hallazgos de Calidad

#### 🔴 Críticos
- [ ] Controller con 500+ líneas (VehicleController)
- [ ] TestsCoverage < 50% en paths críticos

#### 🟠 Altos
- [ ] 342 usos de `: any`
- [ ] 156 console.log sin logger
- [ ] Duplicación en funciones de distancia

#### 🟡 Medios
- [ ] 89 TODOs pendientes
- [ ] 45 exports sin usar
- [ ] Inconsistencia en validación

### Recomendaciones

1. **Inmediato**: Extraer VehicleController en múltiples controladores
2. **Corto plazo**: Reemplazar console.log por logger
3. **Medio plazo**: Reducir `: any` a < 100 casos
4. **Largo plazo**: Implementar testing strategy

### Score General

```
Calidad de Código: 6.5/10 (🟡)
```

### Histórico

| Métrica | Q4 2025 | Q1 2026 | Cambio |
|---------|----------|----------|--------|
| Deuda pts | 520 | 450 | -13% |
| Ratio any | 0.45% | 0.28% | -38% |
| Complejidad avg | 2.8 | 2.3 | -18% |
```

## Criterios de Scoring

| Score | Descripción |
|-------|-------------|
| 9-10 | Excelente - Best practices |
| 7-8 | Bueno - Minor improvements |
| 5-6 | Regular - Technical debt |
| 3-4 | Malo - Refactor needed |
| 1-2 | Crítico - Rewrite |

## Herramientas Recomendadas

```bash
# Análisis estático
npx tsc --noEmit
npx eslint .
npx tsc-analyze

# Complejidad
npx complexity-report ./src

# Deuda técnica
npx tech-debt-metrics

# Tests
npm run test -- --coverage
```

## Ejemplo de Ejecución

```
Agent 0 → "Agent 4, analiza calidad de código del backend"

Agent 4 →
1. Ejecuta análisis estático
2. Calcula métricas
3. Identifica deuda
4. Genera sección 9
```
