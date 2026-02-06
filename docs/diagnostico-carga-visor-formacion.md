# Diagnóstico de carga – Visor Formación (`formacion/visor`)

**Página:** Visor (ruta `formacion/visor`)  
**Componente principal:** `SessionsAndRoutesView`  
**Fecha:** 2026-02-05  

---

## A) Cálculos en backend

| Ítem | Estado | Notas |
|------|--------|--------|
| KPIs y totales | ✅ | No se usa resumen KPIs en el visor. Totales por día vienen de `GET /api/telemetry-v2/sessions/daily-summary` (totalDistanceKm, totalDurationSeconds, totalEvents, severity, avgSpeed, maxSpeed). |
| Agregaciones por severidad | ✅ | Vienen en la respuesta de `daily-summary` (`severity: { grave, moderada, leve }`). Frontend solo filtra/mapea para UI. |
| Métricas derivadas | ✅ | Promedios y máximos vienen del backend. El único `useMemo` pesado es `stabilityDataForCharts`, que solo se ejecuta cuando `chartsExpanded` (lazy). |
| Resúmenes por pestaña | ✅ | Resúmenes diarios vienen de `daily-summary`. `timelineSessionIds` hace `.find`/`.filter` sobre `dailySummaries` y `sessions` (listas ya acotadas por vehículo/fecha). |

---

## B) Reducción de tiempos de respuesta

| Ítem | Estado | Notas |
|------|--------|--------|
| Cache en backend | ✅ | `GET /api/telemetry-v2/sessions` y `GET /api/telemetry-v2/sessions/daily-summary` usan `unifiedCacheMiddleware`. No se envía `refresh`/`force` en carga inicial. |
| Bootstrap único | ⚠️ | Hoy hay **2 llamadas** al cargar: `useSessionsData` → `/sessions` y `loadDailySummaries` → `/sessions/daily-summary`. Valorar un `GET /api/telemetry-v2/visor/bootstrap?vehicleId=&startDate=&endDate=` que devuelva `{ sessions, dailySummary }` en una sola respuesta. |
| Respuestas precalculadas | ✅ | daily-summary ya agrega en backend por vehículo y día. |
| Paginación y límites | ✅ | `useSessionsData` usa `page` y `limit` (50). Listas largas no se piden completas. |

---

## C) Comportamiento del frontend

| Ítem | Estado | Notas |
|------|--------|--------|
| Sin force en carga normal | ✅ | En la petición al montar no se añade `force` ni `refresh`. Comentarios en código: "Sin refresh en carga inicial; usar caché." |
| Lazy de pestañas | ✅ | `useStabilityDataForSession` solo cuando `chartsExpanded`. `useNarratives` solo cuando `narrativesExpanded`. |
| Un request por vista activa | ✅ | Timeline se pide cuando hay `timelineSessionIds` (tras tener dailySummaries). Daily report solo para ADMIN y con vehicleId/date. |
| React Query | ✅ | `useSessionsData`: staleTime 60s, gcTime 5min. Sin `refetchInterval` innecesario. |

---

## D) Otros aspectos de rendimiento

| Ítem | Estado | Notas |
|------|--------|--------|
| Tamaño de payload | ✅ | Respuestas con estructura definida; no se piden campos “por si acaso”. |
| Compresión | ✅ | Backend usa `compression()` en `app.ts` (gzip). |
| No bloquear hilo principal | ✅ | Cálculos pesados (PDF) ya delegados; datos vienen del backend. |
| Métricas | ⚠️ | No hay endpoint de diagnósticos con tiempo por bloque para esta vista. Valorar añadir en backend tiempos de cálculo de daily-summary/sessions. |

---

## Resumen de mejoras aplicadas / recomendadas

1. **Aplicado:** Logs de la ruta de carga inicial de daily-summary pasados a `logger.debug` donde corresponda para no penalizar producción.
2. **Recomendado:** Endpoint bootstrap visor que devuelva en una llamada `sessions` + `dailySummary` para el rango de fechas/vehículo, reduciendo round-trips al cargar.
3. **Opcional:** Endpoint de diagnósticos (o cabeceras/metadata) con tiempo de cálculo de cada bloque (sessions, daily-summary) para detectar cuellos de botella.
