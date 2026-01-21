# ✅ Checklist de Migración al Sistema Unificado

**Última actualización:** Diciembre 2025

---

## 📊 ESTADO GENERAL

```
[████████░░] 40% Completado
```

### Por Módulo

| Módulo | Estado | Progreso |
|--------|--------|----------|
| Panel de Control (KPIs) | ⚠️ Parcial | [██░░░░░░░░] 20% |
| Puntos Negros | ✅ Completo | [██████████] 100% |
| Velocidad | ✅ Completo | [██████████] 100% |
| Sesiones | ⚠️ Parcial | [██████░░░░] 60% |
| Telemetría | ❌ Pendiente | [░░░░░░░░░░] 0% |
| Estabilidad | ❌ Pendiente | [░░░░░░░░░░] 0% |
| IA | ❌ Pendiente | [░░░░░░░░░░] 0% |

---

## 🔴 TAREAS CRÍTICAS (Semana 1)

### TAREA 1: Migrar KPIsTab
- [ ] Reemplazar `useKPIs` por `useKPIsData`
- [ ] Transformar datos al formato esperado
- [ ] Verificar que KPIs se muestran correctamente
- [ ] Verificar que cache funciona
- [ ] Verificar que filtros globales se aplican
- [ ] Tests pasan
- [ ] Sin regresiones visuales

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`  
**Asignado:** _Pendiente_  
**Estado:** ⏳ Pendiente

---

### TAREA 2: Migrar NewExecutiveKPIDashboard
- [ ] Reemplazar `useKPIs` por `useKPIsData`
- [ ] Crear funciones de transformación
- [ ] Verificar TV Wall funciona
- [ ] Verificar cálculos de estados
- [ ] Verificar que cache mejora rendimiento
- [ ] Tests pasan
- [ ] Sin regresiones visuales

**Archivo:** `frontend/src/components/kpi/NewExecutiveKPIDashboard.tsx`  
**Asignado:** _Pendiente_  
**Estado:** ⏳ Pendiente

---

### TAREA 3: Aplicar Cache a Endpoints Críticos
- [ ] `/api/kpis/summary` → `unifiedCacheMiddleware`
- [ ] `/api/kpis/calculate` → `unifiedCacheMiddleware`
- [ ] `/api/hotspots/critical-points` → `unifiedCacheMiddleware`
- [ ] `/api/hotspots/ranking` → `unifiedCacheMiddleware`
- [ ] `/api/speed/violations` → `unifiedCacheMiddleware`
- [ ] `/api/speed/critical-zones` → `unifiedCacheMiddleware`
- [ ] `/api/telemetry-v2/sessions` → `unifiedCacheMiddleware`
- [ ] `/api/telemetry-v2/sessions/daily-summary` → `unifiedCacheMiddleware`
- [ ] Verificar headers X-Cache-Status
- [ ] Verificar TTL correcto
- [ ] Verificar invalidación funciona

**Archivos:** 
- `backend/src/routes/kpiCalculation.ts`
- `backend/src/routes/hotspots.ts`
- `backend/src/routes/speedAnalysis.ts`
- `backend/src/routes/telemetry-v2.ts`

**Asignado:** _Pendiente_  
**Estado:** ⏳ Pendiente

---

## 🟡 TAREAS ALTAS (Semana 2)

### TAREA 4: Migrar UnifiedTelemetria
- [ ] Reemplazar `useSessions` por `useSessionsData`
- [ ] Implementar paginación (50 por página)
- [ ] Agregar controles de paginación en UI
- [ ] Manejar estado de carga
- [ ] Verificar que solo carga 50 sesiones inicialmente
- [ ] Verificar que paginación funciona
- [ ] Verificar que cache funciona
- [ ] Tests pasan

**Archivo:** `frontend/src/pages/UnifiedTelemetria.tsx`  
**Asignado:** _Pendiente_  
**Estado:** ⏳ Pendiente

---

### TAREA 5: Migrar UnifiedAI
- [ ] Reemplazar fetch directo por `apiService.get`
- [ ] Agregar React Query para cache
- [ ] Reemplazar todos los fetch (explanations, stats, patterns)
- [ ] Agregar manejo de errores consistente
- [ ] Verificar que datos se cargan correctamente
- [ ] Verificar que cache funciona
- [ ] Verificar manejo de errores
- [ ] Tests pasan

**Archivo:** `frontend/src/pages/UnifiedAI.tsx`  
**Asignado:** _Pendiente_  
**Estado:** ⏳ Pendiente

---

### TAREA 6: Migrar useDashboardMaps
- [ ] Reemplazar llamadas API directas por hooks unificados
- [ ] Usar `useBlackSpotsData` para puntos negros
- [ ] Usar `useSpeedData` para violaciones
- [ ] Eliminar lógica de carga manual
- [ ] Mantener compatibilidad con componentes
- [ ] Verificar que datos se cargan
- [ ] Verificar que cache funciona
- [ ] Verificar que filtros se aplican
- [ ] Tests pasan

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/hooks/useDashboardMaps.ts`  
**Asignado:** _Pendiente_  
**Estado:** ⏳ Pendiente

---

## 🟢 TAREAS MEDIAS (Semana 3)

### TAREA 7: Unificar Sistemas de Cache
- [ ] Migrar todos los endpoints a `unifiedCacheMiddleware`
- [ ] Deprecar `dashboardCache`, `aiCache`, `mapDataCache`
- [ ] Unificar invalidación de cache
- [ ] Crear estadísticas unificadas
- [ ] Documentar sistema de cache
- [ ] Tests pasan

**Archivos:** 
- `backend/src/middleware/optimization.ts`
- Todos los archivos de rutas

**Asignado:** _Pendiente_  
**Estado:** ⏳ Pendiente

---

### TAREA 8: Documentar Endpoints Legacy
- [ ] Marcar endpoints deprecated
- [ ] Crear guía de migración
- [ ] Documentar alternativas
- [ ] Plan de eliminación

**Archivos:** 
- `backend/src/routes/index.ts`
- `docs/API/ENDPOINTS-LEGACY.md`

**Asignado:** _Pendiente_  
**Estado:** ⏳ Pendiente

---

## 📊 MÉTRICAS DE SEGUIMIENTO

### Cache Hit Rate
```
Objetivo: >70%
Actual: ~40%
```

### Endpoints con Cache
```
Objetivo: 90%
Actual: 30%
```

### Componentes Migrados
```
Objetivo: 100%
Actual: 40%
```

### Tiempos de Carga
- KPIs: Objetivo <1.5s | Actual: _Medir_
- Sesiones: Objetivo <2s | Actual: _Medir_
- Puntos Negros: Objetivo <1s | Actual: _Medir_

---

## 🧪 TESTS REQUERIDOS

### Tests Unitarios
- [ ] Transformación de datos KPIs
- [ ] Hooks unificados
- [ ] Cache middleware

### Tests de Integración
- [ ] Flujo completo de carga KPIs
- [ ] Flujo completo de carga Sesiones
- [ ] Invalidación de cache
- [ ] Filtros globales

### Tests de Rendimiento
- [ ] Tiempos de carga antes/después
- [ ] Cache hit rate
- [ ] Uso de memoria

---

## 📝 NOTAS

### Problemas Encontrados
- _Agregar aquí problemas encontrados durante la migración_

### Decisiones Técnicas
- _Agregar aquí decisiones importantes tomadas_

### Lecciones Aprendidas
- _Agregar aquí lecciones aprendidas durante la migración_

---

## 🎯 PRÓXIMOS PASOS

1. Asignar tareas críticas
2. Comenzar con TAREA 1 (KPIsTab)
3. Medir métricas antes de comenzar
4. Actualizar checklist diariamente

---

**Última actualización:** Diciembre 2025

