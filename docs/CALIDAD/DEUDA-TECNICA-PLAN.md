# Plan de Deuda Técnica — DobackSoft V3

**Fecha:** 2026-04-03 | **Post-auditoría v9.0-CLOSABLE (20/20 findings cerrados)**

## Contexto

Después de cerrar los 20 findings de seguridad/integridad en los 7 bloques, quedan 3 áreas de deuda técnica que requieren decisión de producto, no de seguridad.

---

## 1. God Components (Frontend)

### Qué son
Componentes de >1,500 líneas que mezclan lógica, estado, presentación y efectos:

| Componente | Líneas | Qué hace |
|-----------|--------|----------|
| `SessionsAndRoutesView.tsx` | 3,439 | Vista de sesiones + rutas + mapa + filtros + export |
| `IngestionDashboard.tsx` | 2,743 | Dashboard de ingesta + estado de procesamiento |
| `DebugDailyAnalysis.tsx` | 1,874 | Análisis diario de debug |
| `Perfil.tsx` | 1,534 | Perfil de usuario + config |
| `ReportesUnificadosPage.tsx` | 1,447 | Reportes + generación + descarga |

### Riesgo
- NO es un riesgo de seguridad — es un riesgo de mantenibilidad
- Cualquier cambio en estos componentes puede romper funcionalidad no relacionada
- Imposible de testear unitariamente
- Onboarding de nuevos devs es lento

### Opciones

**A) Refactor progresivo (recomendado)**
- Extraer hooks custom por dominio: `useSessionFilters`, `useMapState`, `useIngestionStatus`
- Separar en componentes presentacionales + containers
- Un componente por sprint, empezando por `SessionsAndRoutesView` (el más grande)
- **Esfuerzo:** 2-3 sprints de 1 semana
- **Riesgo:** Bajo si se hace con tests de regresión

**B) Reescritura total**
- Rediseñar la UI desde cero con Atomic Design
- **Esfuerzo:** 4-8 semanas
- **Riesgo:** Alto — feature parity difícil de garantizar

**C) Aceptar (status quo)**
- No tocar hasta que haya un motivo de negocio
- **Esfuerzo:** 0
- **Riesgo:** Acumula deuda, cada cambio es más caro

### Mi recomendación
**Opción A.** `SessionsAndRoutesView` primero — es el más usado y el más frágil.

---

## 2. TypeScript strict:false (Backend)

### Qué es
`tsconfig.json` del backend tiene `strict: false`. Esto desactiva:
- `strictNullChecks` — variables pueden ser null sin aviso
- `noImplicitAny` — parámetros sin tipo son `any` implícito
- `strictPropertyInitialization` — propiedades de clase no inicializadas

Resultado: ~1,900 errores TS si se activa strict.

### Riesgo
- Bugs silenciosos por null no checkeado
- `any` se propaga — pierde el beneficio de TypeScript
- NO es un riesgo de seguridad directo, pero dificulta la detección de bugs

### Opciones

**A) Migración incremental (recomendado)**
1. Activar `strictNullChecks` primero (el más impactante)
2. Arreglar por carpeta: `middleware/` → `services/` → `controllers/` → `routes/`
3. Después activar `noImplicitAny`
4. Último: `strictPropertyInitialization`
- **Esfuerzo:** 3-4 sprints de 1 semana
- **Riesgo:** Medio — puede romper cosas, requiere tests

**B) Strict desde cero en código nuevo**
1. Crear `tsconfig.strict.json` que extiende el base con strict:true
2. Nuevos archivos y refactors lo usan
3. Archivos viejos mantienen el tsconfig base
- **Esfuerzo:** 1 día de setup + continuo
- **Riesgo:** Bajo — no toca lo existente

**C) Aceptar**
- No tocar. La deuda de `any` está documentada (~1,151 ocurrencias en 215 archivos)
- **Esfuerzo:** 0
- **Riesgo:** Sigue acumulando

### Mi recomendación
**Opción B** como primera fase (inmediata, sin riesgo), después **Opción A** progresivo.

---

## 3. Test Coverage 0% en Pipeline de Ingesta

### Qué es
`IngestionService.ts` (3,416L), `UnifiedFileProcessorV2.ts` (2,685L), parsers, event detectors — el core del producto — no tienen tests automatizados.

### Riesgo
- Cualquier cambio puede romper la ingesta silenciosamente
- No hay regresión checks después de refactors (como el de StabilityProcessor v2)
- Los cálculos de estabilidad — que pueden ir a juicio — no tienen tests de validación matemática
- **ESTE ES EL RIESGO MÁS ALTO de la deuda técnica**

### Opciones

**A) Tests de integración end-to-end (recomendado)**
1. Crear fixtures: archivos CSV reales de cada tipo (ESTABILIDAD, GPS, ROTATIVO)
2. Test: upload CSV → parse → process → verificar output en DB
3. Cubrir: happy path + malformed data + multi-session + multi-tenant isolation
4. Framework: Jest + Prisma test client
- **Esfuerzo:** 2-3 semanas
- **Riesgo:** Bajo — no toca código, solo añade tests

**B) Tests unitarios de cálculos (complementario a A)**
1. StabilityProcessor v2: ya tiene 12 tests — expandir a edge cases
2. MeasurementSanitizer: tests con datos reales de spikes
3. Parsers: tests con CSVs corruptos, truncados, encoding roto
- **Esfuerzo:** 1 semana
- **Riesgo:** Nulo

**C) Tests de validación judicial (para el tema de estabilidad)**
1. Crear dataset de referencia: valores calculados a mano con fórmulas conocidas
2. Test: mismos inputs → mismos outputs → documentar como "golden test"
3. Versionar el dataset: si el algoritmo cambia, el test falla hasta que se actualice el golden
- **Esfuerzo:** 1 semana
- **Riesgo:** Nulo — es documentación ejecutable

### Mi recomendación
**Opción B primero** (1 semana, complementa lo que ya hicimos), después **Opción C** (golden tests judiciales), después **Opción A** (integración E2E).

---

## Orden de prioridad global

| # | Qué | Por qué primero | Esfuerzo |
|---|-----|-----------------|----------|
| 1 | **Tests de cálculos (B+C)** | Auditabilidad judicial, el sistema puede matar gente si calcula mal | 2 semanas |
| 2 | **TS strict en código nuevo (2.B)** | Sin riesgo, mejora inmediata en código nuevo | 1 día |
| 3 | **God components refactor (1.A)** | SessionsAndRoutesView primero | 2-3 sprints |
| 4 | **Tests E2E pipeline (3.A)** | Requiere fixtures reales | 2-3 semanas |
| 5 | **TS strict migración (2.A)** | Después de tener tests | 3-4 sprints |
