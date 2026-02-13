# Auditoría completa: Fechas por página y endpoint

**Fecha:** 2026-02-13  
**Objetivo:** Revisar página por página, endpoint por endpoint, el filtrado de fechas para garantizar consistencia (Madrid para un solo día).

---

## 1. Páginas del Dashboard (UnifiedDashboard)

| Tab | Componente | Rol |
|-----|------------|-----|
| 0 | KPIsTab | Todos |
| 1 | EstadosYTiemposTab | Solo ADMIN |
| 2 | BlackSpotsTab | Todos |
| 3 | SpeedAnalysisTab | Todos |
| 4 | SessionsSimpleView | Todos |
| 5 | SessionsAndRoutesView (Visor Operativo) | Solo ADMIN |
| 6 | TrendsTab | Todos |

---

## 2. Endpoints por página y estado de fechas

### 2.1 Tab 0: Panel de Control (KPIsTab)

| Endpoint | Llamado desde | Filtrado fechas | Estado |
|----------|---------------|-----------------|--------|
| `GET /api/kpis/summary` | useKPIsData → loadKPIData | parseDates → parseDateRangeForFilter | OK |

---

### 2.2 Tab 1: Estados y Tiempos (EstadosYTiemposTab)

| Endpoint | Llamado desde | Filtrado fechas | Estado |
|----------|---------------|-----------------|--------|
| `GET /api/operational-keys/estados-summary` | fetchEstadosData (params.from, params.to) | parseDateRangeForFilter | OK |

**Nota:** El sub-tab "Timeline" usa OperationalKeysTab que llama a /summary y /timeline (ver 2.2b).

### 2.2b OperationalKeysTab (sub-tab Timeline en Estados y Tiempos)

| Endpoint | Llamado desde | Filtrado fechas | Estado |
|----------|---------------|-----------------|--------|
| `GET /api/operational-keys/summary` | OperationalKeysTab.cargarDatos | parseDateRangeForFilter | OK |
| `GET /api/operational-keys/timeline` | OperationalKeysTab.cargarDatos | parseDateRangeForFilter | OK |

---

### 2.3 Tab 2: Puntos Negros (BlackSpotsTab)

| Endpoint | Llamado desde | Filtrado fechas | Estado |
|----------|---------------|-----------------|--------|
| `GET /api/hotspots/summary` | useBlackSpotsData (primary) | clusterEventsPostGIS → parseDateRangeForFilter | OK |
| `GET /api/hotspots/critical-points` | useBlackSpotsData (fallback) | parseDateRangeForFilter | OK |
| `GET /api/hotspots/ranking` | useBlackSpotsData (fallback) | clusterEventsPostGIS + fallback parseDateRangeForFilter | OK |

---

### 2.4 Tab 3: Velocidad (SpeedAnalysisTab)

| Endpoint | Llamado desde | Filtrado fechas | Estado |
|----------|---------------|-----------------|--------|
| `GET /api/speed/summary` | useSpeedData | parseDateRangeForFilter | OK |
| `GET /api/speed/violations` | (no directo en tab; usado en SessionsSimpleView al clic) | parseDateRangeForFilter | OK |

---

### 2.5 Tab 4: Sesiones (SessionsSimpleView)

| Endpoint | Llamado desde | Filtrado fechas | Estado |
|----------|---------------|-----------------|--------|
| `GET /api/sessions` | useQuery (startDate, endDate) | getSessionsPayload → getMadridDayBounds | OK |
| `GET /api/sessions/summary-by-session` | useQuery (startDate, endDate) | parseDateRangeForFilter | OK |
| `GET /api/speed/violations` | Al hacer clic en sesión (sessionDate) | parseDateRangeForFilter | OK |

---

### 2.6 Tab 5: Visor Operativo (SessionsAndRoutesView)

| Endpoint | Llamado desde | Filtrado fechas | Estado |
|----------|---------------|-----------------|--------|
| `GET /api/telemetry-v2/visor/bootstrap` | useVisorBootstrap | getSessionsPayload + getDailySummaryPayload → getMadridDayBounds | OK |
| `GET /api/sessions/timeline` | useSessionsTimeline (sessionIds) | No filtra por fecha (usa sessionIds) | N/A |
| `GET /api/speed/violations` | loadSpeedViolations (from, to) | parseDateRangeForFilter | OK |
| `GET /api/session-route/:id` o TelemetryAPI.getRouteOverview | loadDailyRoute | No filtra por fecha (sesión concreta) | N/A |
| `GET /api/sessions/daily-report` | reportParams (vehicleId, date) | getMadridDayBounds (YYYY-MM-DD) | OK |

---

### 2.7 Tab 6: Tendencias (TrendsTab)

| Endpoint | Llamado desde | Filtrado fechas | Estado |
|----------|---------------|-----------------|--------|
| `GET /api/trends/kpis` | useQuery (period: 30/90/365) | period-based, no fecha usuario | N/A |

---

## 3. Otros endpoints con fechas (fuera del dashboard principal)

| Endpoint | Usado por | Filtrado fechas | Estado |
|----------|-----------|-----------------|--------|
| `GET /api/sessions/ranking` | useSessionsRanking | parseDateRangeForFilter | OK |
| `GET /api/sessions/daily-report` | SessionsAndRoutesView, DataConsistencyChecker, MonthlyReportGenerator, DailyOperativeReportTab | getMadridDayBounds (YYYY-MM-DD) | OK |
| `GET /api/sessions/events-summary` | (sessionId day-{vehicleId}-{date}) | getMadridDayBounds para sesiones day-* | OK |
| `GET /api/telemetry-v2/sessions/all` | TelemetryAPI.getAllSessions | `new Date(from)`, `toDate.setHours(23,59,59,999)` | **UTC** |
| `GET /api/telemetry-v2/sessions/:id/points/range` | getRouteRange (rango dentro sesión) | `new Date(from)`, `new Date(to)` | Rango con hora, no día |
| `GET /api/telemetry-v2/sessions/:id/speed-violations` | Por sesión | `new Date(from)`, `new Date(to)` | Rango con hora |
| `GET /api/telemetry-v2/events/list` | Lista eventos | `new Date(from)`, `new Date(to)` | **UTC** |

---

## 4. Endpoints en speedAnalysis.ts (corregidos 2026-02-13)

| Líneas | Contexto | Estado |
|--------|----------|--------|
| Diag block | Diagnóstico (if diag) en /violations | Usa dateFrom/dateToExclusive del scope (parseDateRangeForFilter) |
| /statistics | DEPRECATED | parseDateRangeForFilter |
| /critical-zones | Zonas críticas de velocidad | parseDateRangeForFilter |

---

## 5. Resumen de inconsistencias pendientes (actualizado 2026-02-13)

| Endpoint | Estado |
|----------|--------|
| `/api/sessions/daily-report` | **Corregido** – getMadridDayBounds |
| `/api/sessions/events-summary` | **Corregido** – getMadridDayBounds para day-* |
| `/api/speed/critical-zones` | **Corregido** – parseDateRangeForFilter |
| `/api/speed/statistics` | **Corregido** – parseDateRangeForFilter (deprecated) |
| `/api/telemetry-v2/sessions/all` | **Corregido** – parseDateRangeForFilter (2026-02-13) |
| `GET /api/telemetry-v2/events` | **Corregido** – parseDateRangeForFilter (2026-02-13) |

---

## 6. Endpoints verificados como correctos

- `/api/kpis/summary` (vía parseDates)
- `/api/operational-keys/estados-summary`
- `/api/operational-keys/summary`
- `/api/operational-keys/timeline`
- `/api/hotspots/summary` (clusterEventsPostGIS)
- `/api/hotspots/critical-points` (principal + fallback)
- `/api/hotspots/ranking` (principal + fallback)
- `/api/speed/summary`
- `/api/speed/violations`
- `/api/speed/critical-zones` (parseDateRangeForFilter, 2026-02-13)
- `/api/speed/statistics` (parseDateRangeForFilter, deprecated)
- `/api/sessions`
- `/api/sessions/summary-by-session`
- `/api/sessions/ranking`
- `/api/sessions/daily-report` (getMadridDayBounds, 2026-02-13)
- `/api/sessions/events-summary` (getMadridDayBounds para day-*, 2026-02-13)
- `/api/telemetry-v2/visor/bootstrap` (getSessionsPayload, getDailySummaryPayload)
- `/api/telemetry-v2/sessions/all` (parseDateRangeForFilter, 2026-02-13)
- `GET /api/telemetry-v2/events` (parseDateRangeForFilter, 2026-02-13)

---

## 7. Recomendaciones (actualizado 2026-02-13)

1. ~~**Prioridad alta:** Corregir `/api/sessions/daily-report`~~ → **Hecho** (getMadridDayBounds).
2. ~~**Prioridad media:** Corregir `/api/sessions/events-summary`~~ → **Hecho** (getMadridDayBounds para day-*).
3. ~~**Auditoría speedAnalysis**~~ → **Hecho** (critical-zones, statistics, diag block).
4. ~~**Prioridad baja:** Revisar `/api/telemetry-v2/sessions/all` y `/api/telemetry-v2/events`~~ → **Hecho** (parseDateRangeForFilter).
