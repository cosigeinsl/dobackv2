# MES 4 — Entrega (PRs implementados)

**Objetivo Mes 4:** Tendencias KPIs (backend + tab en Dashboard), limpieza de mocks y valores hardcoded en Perfil, DailyOperativeReport, useDashboardParks y NewExecutiveKPIDashboardReal. Documentación única al cierre.

---

## PR-M4-1 — Backend GET /api/trends/kpis (agregación 30/90/365 días)

**Archivos**
- `backend/src/routes/trends.ts` (nuevo)
- `backend/src/routes/index.ts` (registro del router)

**Resumen**
- `GET /api/trends/kpis?period=30|90|365` (default 30). Requiere `authenticate` + `requireOrg`.
- Consulta `daily_kpi` por `organizationId` (req.orgId) y rango de fechas (últimos N días).
- Agregación por día (suma de todos los vehículos de la org). Respuesta: `{ success, period, from, to, series: [{ date, totalTimeOperational, totalDistanceKm, totalEvents, clave0Minutes…clave5Minutes, … }] }`.

**Comandos de verificación**
```powershell
# Sin auth → 401
curl -s -o Nul -w "%{http_code}" http://localhost:9998/api/trends/kpis
# Esperado: 401

# Con cookie de sesión (tras login):
curl -s -b "accessToken=..." "http://localhost:9998/api/trends/kpis?period=30"
# Esperado: 200, JSON con success: true, period: 30, series: [...]
```

**DoD**
- [x] Devuelve series temporales reales desde `daily_kpi`.
- [x] Parámetro `period` 30, 90 o 365 días; filtro por organización.

---

## PR-M4-2 — Frontend: tab Tendencias en Dashboard

**Archivos**
- `frontend/src/components/Dashboard/TrendsTab.tsx` (nuevo)
- `frontend/src/pages/UnifiedDashboard.tsx` (ruta, TabPanel, getRouteForTab)
- `frontend/src/components/Navigation.tsx` (enlace Tendencias en Panel)
- `frontend/src/routes.tsx` (ruta `/dashboard/tendencias`)

**Resumen**
- Nueva pestaña "Tendencias" en el Panel de Control: ruta `/dashboard/tendencias`, tabIndex 6 (ADMIN) / 5 (MANAGER).
- `TrendsTab` consume `GET /api/trends/kpis?period=30|90|365`, selector de período y tres gráficos Recharts (distancia km/día, tiempo operacional min/día, eventos/día).
- Gráficas con datos reales; filtro de fecha vía período.

**Comandos de verificación**
```powershell
# Manual: login → Panel de Control → Tendencias (o ir a /dashboard/tendencias).
# Comprobar selector 30/90/365 días y que los gráficos cargan (o "No hay datos" si no hay daily_kpi).
```

**DoD**
- [x] Gráficas con datos reales desde el backend.
- [x] Filtros de período (30, 90, 365 días).

---

## PR-M4-3 — Perfil y DailyOperativeReport: quitar mocks y hardcoded

**Archivos**
- `frontend/src/pages/Perfil.tsx`
- `frontend/src/components/Dashboard/DailyOperativeReportTab.tsx`
- `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardParks.ts`
- `frontend/src/components/kpi/NewExecutiveKPIDashboardReal.tsx`

**Resumen**
- **Perfil:** En error de `/api/users/:id/activity` o `/api/users/:id/sessions` se devuelve `[]`; eliminados mockActivities y mock de sesiones.
- **DailyOperativeReportTab:** `stabilityPercentage` calculado (100 - penalización por severidad); comparación con período anterior usando `comparisonResponse.data` (avgDistance, avgEvents, avgSpeedPeriod); id de evento sin Math.random (event.id o `event-${sessionId}-${i}`).
- **useDashboardParks:** `averageTimeOutside` calculado desde pares EXIT→ENTER por vehículo en eventos de hoy, o 0; eliminado valor hardcoded 2.5.
- **NewExecutiveKPIDashboardReal:** activacionesClave2 e incidents desde datos de sesión (clave2Minutes, eventsCount, severity); rotativoPct desde rotativoMinutes/totalMinutes o realKPIs; eliminados todos los Math.random() en KPIs.

**Comandos de verificación**
```powershell
# Grep: no mock de actividad ni sesiones en Perfil
# grep -n "mockActivities\|mock.*session" frontend/src/pages/Perfil.tsx
# Esperado: sin resultados

# Grep: stabilityPercentage ya no es 0 hardcoded en DailyOperativeReportTab
# grep -n "stabilityPercentage: 0" frontend/src/components/Dashboard/DailyOperativeReportTab.tsx
# Esperado: sin resultados (se calcula)

# Grep: Math.random en NewExecutiveKPIDashboardReal
# grep -n "Math.random" frontend/src/components/kpi/NewExecutiveKPIDashboardReal.tsx
# Esperado: sin resultados
```

**DoD**
- [x] 0 mockActivities en Perfil; 0 sesiones mock.
- [x] stabilityPercentage calculado (no hardcoded 0).
- [x] avgDistance/avgSpeed de comparación desde datos del API cuando existan.
- [x] KPIs en NewExecutiveKPIDashboardReal sin Math.random().
- [x] useDashboardParks sin 2.5 hardcoded (cálculo o 0).

---

## Resumen de comandos (checklist rápido)

```powershell
# Backend compila
cd backend; npx tsc --noEmit
# Esperado: exit 0

# Trends API (con backend y sesión)
curl -s "http://localhost:9998/api/trends/kpis?period=30" -b "accessToken=..."
# Esperado: 200 y JSON con series (o 401 sin cookie)

# Frontend: sin mocks en Perfil
# grep -n "mockActivities\|return \[\s*{ id: '1'" frontend/src/pages/Perfil.tsx
# Esperado: vacío
```

---

**Cierre Mes 4:** M4-1, M4-2, M4-3 implementados. Documento único: `docs/00-GENERAL/MES4-ENTREGA.md`. Siguiente fase: Mes 5 (Notificaciones + E2E).
