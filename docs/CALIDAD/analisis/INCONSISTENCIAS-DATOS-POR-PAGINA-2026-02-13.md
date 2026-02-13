# Análisis: Inconsistencias de Datos entre Páginas del Dashboard

**Fecha:** 2026-02-13  
**Vehículo:** demo028  
**Día:** 07/12/2025  
**Problema:** Ninguna página cuadra con otra; todas muestran datos distintos para los mismos filtros.

---

## 1. Datos Observados (capturas de pantalla)

| Página | Graves | Moderadas | Leves | Total Estabilidad | Total Velocidad |
|--------|--------|-----------|-------|-------------------|-----------------|
| **Panel de Control** | 17 | 57 | 182 | 256 | — |
| **Puntos Negros** | 16 | 64 | 138 | 218 | — |
| **Velocidad** | 3 | 2 | 6 | — | 11 |
| **Sesiones** (suma 2 sesiones) | — | 27 | 42 | 69 estabilidad | 41 velocidad |

**Conclusión:** Los números no coinciden en ninguna combinación.

---

## 2. Fuentes de Datos por Página

| Página | Endpoint principal | Tabla/Fuente | Lógica de clasificación |
|--------|--------------------|--------------|-------------------------|
| Panel de Control | `GET /api/kpis/summary` | `stability_events` vía `KPIStabilityService` | **Omite** eventos con SI null/0 o SI ≥ 0.50. Usa `normalizeSI` + umbrales. |
| Puntos Negros | `GET /api/hotspots/summary` | `stability_events` con clustering | Clustering espacial-temporal. Estadísticas = suma de clusters o query raw. |
| Velocidad | `GET /api/speed/summary` | `speed_violations` | Episodios (agrupación). No usa `stability_events`. |
| Sesiones | `GET /api/sessions` + `GET /api/sessions/summary-by-session` | `stability_events` + `speed_violations` | `resolveStabilitySeverityForEvent` (cuenta todos). |

---

## 3. Causas Raíz Identificadas

### 3.1 Estabilidad: Panel vs Puntos Negros vs Sesiones

1. **Panel (KPIStabilityService):**
   - Omite eventos con `normalizeSI(rawSi) === null || === 0` (salvo fallback desde `stabilityMeasurement`)
   - Omite eventos con SI ≥ 0.50
   - Usa `fetchStabilityEventsForCounts` (filtro por `timestamp`, no por `session_id` cuando hay fechas)

2. **Sesiones (summary-by-session):**
   - Cuenta **todos** los eventos de `stability_events`
   - Usa `resolveStabilitySeverityForEvent` (severity → SI → type)
   - Nunca omite eventos

3. **Puntos Negros (hotspots):**
   - Agrupa eventos en clusters (radio 30m, ventana 60s)
   - Estadísticas: suma de `severity_counts` de clusters o query SQL con clasificación distinta
   - La clasificación SQL puede diferir de `resolveStabilitySeverityForEvent`

### 3.2 Velocidad: Velocidad vs Sesiones

1. **Velocidad (speed/summary):**
   - Usa `speed_violations` (episodios calculados)
   - Filtro por `timestamp` en rango

2. **Sesiones (summary-by-session):**
   - Usa `speed_violations` filtradas por timestamp
   - Asigna a sesiones por `sessionId`
   - Solo cuenta violaciones de sesiones que están en el conjunto de sesiones (filtradas por `startTime`)

Si una sesión empieza antes del rango pero tiene violaciones dentro del rango, la página Velocidad la cuenta pero Sesiones puede no incluir esa sesión (o incluirla si `startTime` está en el rango). Con fechas unificadas (Madrid) esto debería estar alineado, pero la lógica de filtrado de sesiones vs violaciones puede seguir divergiendo.

### 3.3 Conjunto de sesiones

- **Panel/KPIs:** `fetchSessions` por `startTime` en rango (dateFrom, dateToExclusive)
- **Sesiones:** `summary-by-session` filtra sesiones por `startTime` en rango
- **Hotspots:** Clustering sobre eventos; no filtra explícitamente por sesiones
- **Velocidad:** No filtra por sesiones; solo por `timestamp` de violaciones

Si el conjunto de sesiones considerado difiere, los conteos divergen.

---

## 4. Plan de Unificación (Prioridad)

### 4.1 Prioridad Alta: Estabilidad

**Objetivo:** Panel, Puntos Negros y Sesiones muestran los mismos totales de eventos de estabilidad (grave, moderada, leve).

**Acciones:**
1. Extraer `resolveStabilitySeverityForEvent` a un módulo compartido (`utils/stabilitySeverity.ts` o similar).
2. Modificar `KPIStabilityService` para:
   - Contar **todos** los eventos (no omitir por SI null/0 o SI ≥ 0.50).
   - Usar la misma función de clasificación que `summary-by-session`.
3. Verificar que hotspots use la misma clasificación en su query de estadísticas.

### 4.2 Prioridad Media: Velocidad

**Objetivo:** Velocidad y Sesiones muestran el mismo total de excesos para el mismo rango.

**Acciones:**
1. Asegurar que ambos usen el mismo filtro de fechas (ya unificado con `parseDateRangeForFilter`).
2. Revisar si `summary-by-session` debe incluir violaciones de sesiones que empiezan fuera del rango pero tienen violaciones dentro (o viceversa). Decidir criterio único.

### 4.3 Prioridad Baja: Métricas de actividad

Horas, km, velocidad promedio: ya documentado en `ANALISIS-INCONSISTENCIAS-DATOS-PANEL-VISOR-2026-02-13.md`. Requiere unificación de `DailySummaryService` en una fase posterior.

---

## 5. Resumen Ejecutivo

Las inconsistencias se deben a:
- **Múltiples fuentes** (KPIStabilityService, hotspots, summary-by-session, speed/summary).
- **Lógica distinta** (un servicio omite eventos, otro cuenta todos; clasificación de severidad no unificada).
- **Clustering** en Puntos Negros que agrupa eventos y puede alterar totales.

La corrección de fechas (Madrid para un día) ya está aplicada. El siguiente paso es **unificar la clasificación y el conteo de eventos de estabilidad** para que Panel, Puntos Negros y Sesiones muestren los mismos números.
