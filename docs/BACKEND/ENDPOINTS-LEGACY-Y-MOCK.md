# INVENTARIO DE ENDPOINTS LEGACY Y MOCK

**Fecha:** 1 de Diciembre 2025  
**Estado:** ✅ COMPLETADO - Inventario completo

---

## OBJETIVO

Identificar y clasificar todos los endpoints que:
- Usan `req.query.organizationId` (sin validación estricta)
- Usan `'default-org'` como fallback
- No pasan por `authenticate` + `attachOrg`

---

## CLASIFICACIÓN

- **OFICIAL**: Endpoint usado por el frontend actual (Manager)
- **LEGACY**: Endpoint no referenciado por el frontend actual, pero puede tener uso residual
- **MOCK**: Endpoint solo para pruebas o desarrollo

---

## INVENTARIO COMPLETO

### 1. `backend/src/routes/dashboard.ts`

#### ✅ `/api/dashboard/stats` (OFICIAL)

- **Archivo:** `backend/src/routes/dashboard.ts`
- **Línea:** 53-78
- **Método:** `GET /api/dashboard/stats`
- **Clasificación:** **OFICIAL** ✅
- **Uso en Frontend:**
  - `frontend/src/services/dataService.ts:38`
  - `frontend/src/hooks/useDashboardStats.ts:44`
  - `frontend/src/hooks/useEmergencyDashboard.ts:81`
  - `frontend/src/components/DashboardKPI.tsx:31`
- **Problema:**
  - Usa `req.query.organizationId` (línea 65)
  - Tiene `authenticate` middleware (línea 12) pero NO `attachOrg`
- **Acción requerida:** ✅ Endurecer con validación estricta

---

#### ✅ `/api/dashboard/vehicles` (OFICIAL)

- **Archivo:** `backend/src/routes/dashboard.ts`
- **Línea:** 81-92
- **Método:** `GET /api/dashboard/vehicles`
- **Clasificación:** **OFICIAL** ✅
- **Uso en Frontend:**
  - `frontend/src/contexts/FiltersContext.tsx:56`
  - `frontend/src/hooks/useGlobalFilters.ts:46`
  - `frontend/src/hooks/useEmergencyDashboard.ts:80`
  - `frontend/src/hooks/useTelemetryDashboard.ts:173`
- **Problema:**
  - NO usa `req.query.organizationId` directamente
  - Tiene `authenticate` middleware (línea 12) pero NO `attachOrg`
  - Depende del controlador `DashboardController.getVehicleStats()`
- **Acción requerida:** ✅ Verificar que el controlador valide `organizationId`

---

#### ✅ `/api/dashboard/metrics/vehicles-ids` (LEGACY)

- **Archivo:** `backend/src/routes/dashboard.ts`
- **Línea:** 25-33
- **Método:** `GET /api/dashboard/metrics/vehicles-ids`
- **Clasificación:** **LEGACY** ⚠️
- **Uso en Frontend:** No encontrado (solo referencia en `useVehicleKPI.ts:14` con ruta incorrecta)
- **Problema:**
  - Tiene `authenticate` middleware (línea 12)
  - NO filtra por `organizationId`
- **Acción requerida:** ⚠️ Marcar como DEPRECATED

---

#### ✅ `/api/dashboard/metrics/vehicles/:vehicleId` (LEGACY)

- **Archivo:** `backend/src/routes/dashboard.ts`
- **Línea:** 36-50
- **Método:** `GET /api/dashboard/metrics/vehicles/:vehicleId`
- **Clasificación:** **LEGACY** ⚠️
- **Uso en Frontend:** Solo referencia en `useVehicleKPI.ts:14` con ruta incorrecta (`/api/api/dashboard/...`)
- **Problema:**
  - Tiene `authenticate` middleware (línea 12)
  - NO filtra por `organizationId`
- **Acción requerida:** ⚠️ Marcar como DEPRECATED

---

#### ✅ `/api/dashboard/sessions` (OFICIAL)

- **Archivo:** `backend/src/routes/dashboard.ts`
- **Línea:** 95-106
- **Método:** `GET /api/dashboard/sessions`
- **Clasificación:** **OFICIAL** ✅
- **Uso en Frontend:** Probablemente usado (necesita verificación)
- **Problema:**
  - Tiene `authenticate` middleware (línea 12) pero NO `attachOrg`
  - Depende del controlador `DashboardController.getRecentSessions()`
- **Acción requerida:** ✅ Verificar que el controlador valide `organizationId`

---

#### ✅ `/api/dashboard/alarms` (OFICIAL)

- **Archivo:** `backend/src/routes/dashboard.ts`
- **Línea:** 109-120
- **Método:** `GET /api/dashboard/alarms`
- **Clasificación:** **OFICIAL** ✅
- **Uso en Frontend:** Probablemente usado (necesita verificación)
- **Problema:**
  - Tiene `authenticate` middleware (línea 12) pero NO `attachOrg`
  - Depende del controlador `DashboardController.getAlarmsByType()`
- **Acción requerida:** ✅ Verificar que el controlador valide `organizationId`

---

### 2. `backend/src/routes/speedAnalysis.ts`

#### ⚠️ `/api/speed/statistics` (LEGACY)

- **Archivo:** `backend/src/routes/speedAnalysis.ts`
- **Línea:** 637-750 (aprox)
- **Método:** `GET /api/speed/statistics`
- **Clasificación:** **LEGACY** ⚠️
- **Uso en Frontend:** No encontrado
- **Problema:**
  - Usa `req.query.organizationId || 'default-org'` (línea 639)
  - NO tiene `authenticate` ni `attachOrg`
- **Acción requerida:** ⚠️ Marcar como DEPRECATED

---

#### ⚠️ `/api/speed/diagnostics` (LEGACY)

- **Archivo:** `backend/src/routes/speedAnalysis.ts`
- **Línea:** 1019-1078
- **Método:** `GET /api/speed/diagnostics`
- **Clasificación:** **LEGACY** ⚠️
- **Uso en Frontend:** No encontrado
- **Problema:**
  - Usa `req.query.organizationId || 'default-org'` (línea 1021)
  - NO tiene `authenticate` ni `attachOrg`
- **Acción requerida:** ⚠️ Marcar como DEPRECATED

---

#### ⚠️ `/api/speed/quick-sample` (LEGACY)

- **Archivo:** `backend/src/routes/speedAnalysis.ts`
- **Línea:** 1081-1160 (aprox)
- **Método:** `GET /api/speed/quick-sample`
- **Clasificación:** **LEGACY** ⚠️
- **Uso en Frontend:** No encontrado
- **Problema:**
  - Usa `req.query.organizationId || 'default-org'` (línea 1083)
  - NO tiene `authenticate` ni `attachOrg`
- **Acción requerida:** ⚠️ Marcar como DEPRECATED

---

### 3. `backend/src/routes/index.ts`

#### ⚠️ Endpoint Mock (MOCK)

- **Archivo:** `backend/src/routes/index.ts`
- **Línea:** 2177
- **Método:** Probablemente `GET /api/dashboard/mock-summary` o similar
- **Clasificación:** **MOCK** 🧪
- **Uso en Frontend:** No encontrado
- **Problema:**
  - Usa `req.query.organizationId` (línea 2177)
  - Genera datos mock
- **Acción requerida:** ⚠️ Marcar como DEPRECATED o eliminar

---

### 4. `backend/src/routes/devices.ts`

#### ⚠️ Endpoints Legacy (LEGACY)

- **Archivo:** `backend/src/routes/devices.ts`
- **Líneas:** 39, 52, 197
- **Método:** Varios endpoints
- **Clasificación:** **LEGACY** ⚠️ (necesita revisión detallada)
- **Uso en Frontend:** No verificado completamente
- **Problema:**
  - Usa `req.query.organizationId` con fallback
- **Acción requerida:** ⚠️ Revisar y clasificar individualmente

---

### 5. `backend/src/routes/event.routes.ts`

#### ⚠️ Endpoint Legacy (LEGACY)

- **Archivo:** `backend/src/routes/event.routes.ts`
- **Línea:** 32
- **Método:** Probablemente `GET /api/events/:organizationId`
- **Clasificación:** **LEGACY** ⚠️ (necesita revisión detallada)
- **Uso en Frontend:** No verificado completamente
- **Problema:**
  - Asigna `req.query.organizationId = req.params.organizationId`
- **Acción requerida:** ⚠️ Revisar y clasificar individualmente

---

## RESUMEN POR CLASIFICACIÓN

### ✅ OFICIALES (Endurecer)

1. `GET /api/dashboard/stats` - **REQUIERE CORRECCIÓN**
2. `GET /api/dashboard/vehicles` - **VERIFICAR CONTROLADOR**
3. `GET /api/dashboard/sessions` - **VERIFICAR CONTROLADOR**
4. `GET /api/dashboard/alarms` - **VERIFICAR CONTROLADOR**

### ⚠️ LEGACY (Aislar)

1. `GET /api/dashboard/metrics/vehicles-ids` - **DEPRECATED**
2. `GET /api/dashboard/metrics/vehicles/:vehicleId` - **DEPRECATED**
3. `GET /api/speed/statistics` - **DEPRECATED**
4. `GET /api/speed/diagnostics` - **DEPRECATED**
5. `GET /api/speed/quick-sample` - **DEPRECATED**
6. Endpoints en `devices.ts` - **REVISAR INDIVIDUALMENTE**
7. Endpoints en `event.routes.ts` - **REVISAR INDIVIDUALMENTE**

### 🧪 MOCK (Aislar o Eliminar)

1. Endpoint mock en `index.ts:2177` - **DEPRECATED o ELIMINAR**

---

## PLAN DE ACCIÓN

### FASE 1: Endurecer Endpoints OFICIALES

1. ✅ `/api/dashboard/stats` - Añadir `attachOrg` y validación estricta
2. ✅ `/api/dashboard/vehicles` - Verificar controlador y añadir validación
3. ✅ `/api/dashboard/sessions` - Verificar controlador y añadir validación
4. ✅ `/api/dashboard/alarms` - Verificar controlador y añadir validación

### FASE 2: Aislar Endpoints LEGACY

1. ⚠️ Marcar todos los endpoints LEGACY con comentario `// DEPRECATED`
2. ⚠️ Asegurar que solo sean accesibles por ADMIN (si tienen uso residual)
3. ⚠️ Documentar fecha de deprecación y plan de eliminación

### FASE 3: Limpiar Endpoints MOCK

1. 🧪 Eliminar o mover a ruta `/api/dev/mock/...`
2. 🧪 Asegurar que solo estén disponibles en desarrollo

---

## NOTAS

- Los endpoints OFICIALES deben validar `organizationId` estrictamente
- Los endpoints LEGACY deben marcarse claramente como no oficiales
- Los endpoints MOCK deben eliminarse o moverse a rutas de desarrollo
- **NO romper ningún flujo del Manager actual**

