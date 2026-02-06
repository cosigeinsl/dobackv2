# PLAN CTO -- DobackSoft (StabilSafe V3)

**Fecha:** 6 de febrero de 2026  
**Rol:** CTO/Product Owner con autoridad total  
**Horizonte:** 6 meses (febrero - julio 2026)  
**Base:** Radiografia real del sistema (8 auditorias, codigo, no opiniones)

---

## 1. PREMISAS NO NEGOCIABLES

### P1. Nada con datos inventados se muestra a un cliente

Si una pantalla tiene mocks, Math.random(), hardcoded values o fallbacks silenciosos, se oculta del menu hasta que use datos reales. No hay excepcion.

"Visible" = ruta incluida en Navigation.tsx (o el generador de menu actual) + accesible por role gating normal. Rutas no enlazadas no cuentan.

**Metrica:** 0 pantallas visibles con datos inventados. Rutas visibles = las listadas en Navigation.tsx (`grep -E "path:|to:" frontend/src/components/Navigation.tsx`). Sobre los componentes de esas rutas, grep de mocks/Math.random/hardcoded = 0.

### P2. Seguridad antes que features

Ningun endpoint queda sin auth. Ninguna query de datos de tenant queda sin organizationId. Esto se cumple ANTES de tocar cualquier otra cosa.

**Metrica:** 0 endpoints sin middleware `authenticate` excepto: GET /health, POST /api/auth/login, POST /api/auth/register (si existe), POST /api/auth/refresh (si existe). 0 queries Prisma a tablas de tenant sin `where: { organizationId }`. Verificable con script de auditoria automatizado. Aplica a rutas HTTP activas en produccion; scripts de seed, migraciones y jobs internos quedan fuera siempre que no esten expuestos via HTTP.

### P3. Lo que funciona no se rompe

MANAGER es lo que vende hoy. Cualquier cambio pasa primero por verificar que las 8 pantallas MANAGER siguen OK con las 5 pruebas (carga, filtros, datos, tenant, export).

**Metrica:** Checklist de 8 pantallas MANAGER pasada manualmente tras cada sprint. A partir de Mes 3, tests E2E automatizados para las 5 pantallas criticas.

### P4. Compilacion limpia siempre

Frontend y backend compilan sin errores con `tsc --noEmit`. No se mergea codigo que rompa compilacion.

**Metrica:** `tsc --noEmit` sale con exit code 0 en ambos. Pre-commit hook lo verifica.

### P5. Una sola fuente de verdad para el estado

Cada pantalla tiene un estado documentado (OK / Parcial / Roto) con evidencia. Se revisa cada 2 semanas. El documento `RADIOGRAFIA-REAL-SISTEMA.md` es la referencia, no la memoria.

**Metrica:** Documento actualizado cada 2 semanas con diff verificable.

### P6. Prohibicion de fallbacks silenciosos (regla tecnica)

- **Frontend:** Si falta `VITE_API_URL` (o equivalente), **crash controlado** con mensaje visible al usuario (no fallback a localhost).
- **Core:** Prohibido `.catch(()=>{})` en rutas/core (SessionsAndRoutesView, staticMapService, llamadas a APIs criticas). DoD: reemplazado por log + rethrow o UI de error.
- **ErrorBoundary:** Mostrar "sin datos" solo cuando la API responde 404/204; en error de red o 5xx mostrar mensaje de error, no contenido fake.

**DoD Mes 1 o 2:** Verificacion con grep + revision de ErrorBoundary y config API (`frontend/src/config/api.ts`).

### Exito a 6 meses (febrero -> julio 2026)

| Metrica | Valor objetivo | Como se mide |
|---------|---------------|--------------|
| Pantallas MANAGER OK | 8/8 | Checklist 5 pruebas |
| Pantallas ADMIN MVP OK | 6/6 | Checklist 5 pruebas |
| Endpoints sin auth | 0 | Script de auditoria |
| Queries sin orgId en rutas activas | 0 | Script de auditoria |
| Errores TS blocking | 0 | `tsc --noEmit` exit 0 |
| Pantallas con mocks visibles | 0 | grep en componentes de menu |
| Health check pasando | 3/3 (db, app, dependencies) | GET /health |
| Tests E2E criticos pasando | 10+ | Suite automatizada |
| Demo reproducible desde seed | Si | `npm run seed` + checklist |
| Tiempo de respuesta p95 endpoints criticos | <2s | Logs estructurados |

---

## 2. PLAN MES A MES

### GATE 0 (1 dia) — Contencion inmediata

**Objetivo:** Ninguna ruta critica accesible en produccion sin auth.

**Tareas:**
- Deshabilitar o encapsular en `NODE_ENV === 'development'`: `create-superadmin`, `create-test-organization`, todo `processing.ts`, `upload/analyze-cmadrid`, `upload/files`.
- Anadir `authenticate` a todas esas rutas (aunque sea temporal).

**DoD:** En produccion (`NODE_ENV=production`) esas rutas devuelven 404 o 401. En desarrollo siguen disponibles.

**Archivos afectados:** `backend/src/routes/auth.ts`, `backend/src/routes/processing.ts`, `backend/src/routes/upload.ts`.

**Si GATE 0 no se cumple, no se inicia Mes 1.**

---

### MES 1: GATE -- Sellar seguridad y compilacion

**Objetivo:** 0 vulnerabilidades criticas, compilacion limpia, demo MANAGER estable.

| Semana | Tarea | Entregable | Definition of Done |
|--------|-------|------------|-------------------|
| 1 | Fix 4 errores TS blocking | Compilacion limpia FE+BE | `tsc --noEmit` exit 0 ambos |
| 1 | Proteger processing.ts (auth + orgId en todos) | 0 endpoints sin auth en processing | Todos los endpoints devuelven 401 sin token |
| 1 | Proteger create-superadmin, create-test-organization | 0 endpoints admin abiertos | POST sin token devuelve 401 |
| 1 | Proteger upload/files, upload/analyze-cmadrid, upload/recent-sessions | 0 upload sin auth | Todos devuelven 401 sin token |
| 1 | Borrar 18 debug fetch a 127.0.0.1:7242 | 0 fetch a localhost debug | `grep -r "127.0.0.1:7242" frontend/` = 0 resultados |
| 1 | Fix localhost:7777 en WebfleetReportGenerator | Reports usan API_BASE_URL | Endpoint configurable |
| 1 | Anadir requireOrg a clean-all-sessions, executive-dashboard, admin/* | 0 rutas criticas sin requireOrg | Test manual: request sin orgId devuelve 403 |
| 2 | npm audit fix ambos proyectos | Vulnerabilidades high parcheadas | `npm audit` sin high severity |
| 2 | Ocultar pantallas con mocks del menu (ver seccion 5) | Menu ADMIN limpio | Solo pantallas OK/Parcial-fixable visibles |
| 1-2 | Middleware unico `resolveOrg()`: orgId del JWT (primaria), `X-Organization-ID` solo si coincide con token, setear `req.orgId` siempre, rechazar si no hay orgId | Una sola fuente de org en backend | Ningun handler lee `req.user.organizationId`; todos usan `req.orgId`. resolveOrg soporta: (1) User request: orgId desde JWT; (2) Internal/job: orgId desde X-Organization-ID cuando existe X-Internal-Job-Secret valido (backend-to-backend; secret en env). Endpoints de ingesta no se rompen. |
| 2 | Refactor: reemplazar en handlers y controladores `req.user?.organizationId` por `req.orgId` | Codigo unificado | `grep -r "req\.user\.organizationId" backend/src/` = 0 (o solo en resolveOrg) |
| 2-3 | Checklist 5 pruebas para 8 pantallas MANAGER | Documento firmado | Cada pantalla pasa las 5 pruebas con evidencia |
| 3-4 | Seed script con demo dataset realista | Demo reproducible | `npm run seed` crea 10 vehiculos, 30 sesiones, eventos |

**GATE de salida del Mes 1:**
- [ ] `tsc --noEmit` exit 0 en frontend Y backend
- [ ] 0 endpoints sin authenticate excepto: GET /health, POST /api/auth/login, POST /api/auth/register, POST /api/auth/refresh
- [ ] 0 queries criticas sin organizationId
- [ ] 0 debug fetch a localhost en codigo
- [ ] 0 pantallas con mocks visibles en menu
- [ ] 8 pantallas MANAGER pasan checklist 5 pruebas
- [ ] Demo dataset reproducible desde seed
- [ ] Middleware `resolveOrg()` activo; todos los handlers de tenant usan solo `req.orgId`

**Regla resolveOrg:** Si resolveOrg no puede resolver orgId de forma segura, la request falla con 403. No existe fallback.

**Si el GATE no se pasa, no se avanza al Mes 2.**

### Modo DEMO (DEMO_MODE=true)

- Banner visible "DEMO" en la UI.
- Endpoints destructivos bloqueados aunque haya auth: clean-all-sessions, reset, delete-all-data (devuelven 403 o 409 en modo demo).
- processing/reset y processing/start desactivados salvo admin + confirmacion explicita.
- Datos seed activos y documentados (como en seed script). Evita confundir demo con produccion en ferias/visitas.

**DoD opcional:** Variable de entorno `DEMO_MODE` leida en backend y frontend; cuando true, aplicar las restricciones anteriores. DEMO_MODE solo puede activarse por variable de entorno en backend; no existe toggle desde UI.

---

### MES 2: Arreglar las 2 pantallas ROTAS + Alertas

**Objetivo:** Mantenimiento, Reportes y Alertas pasan de Roto/Parcial a OK.

| Tarea | Esfuerzo | DoD |
|-------|---------|-----|
| Backend: CRUD `/api/maintenance/tasks` (create, read, update, delete, stats) | 3 dias | Endpoints devuelven datos de BD, no mocks |
| Backend: CRUD `/api/maintenance/schedules` | 2 dias | Idem |
| Frontend MaintenanceManager: borrar mockMaintenanceTasks, mockSchedules, mockStats | 1 dia | `grep -r "mock" MaintenanceManager.tsx` = 0 |
| Frontend MaintenanceManager: conectar a APIs reales | 2 dias | Pasa 5 pruebas |
| Backend: CRUD `/api/alert-rules` (create, read, update, delete, toggle) | 2 dias | Endpoints devuelven datos BD |
| Frontend AlertsManager: borrar mockAlertRules, reemplazar setTimeout por API | 2 dias | Acciones llaman API real |
| Frontend ReportesUnificadosPage: conectar historial a `/api/reports` real | 2 dias | `grep "mockReports" ReportesUnificadosPage.tsx` = 0 |
| Frontend ReportesUnificadosPage: conectar plantillas a API real | 1 dia | `grep "mockAutomated" ReportesUnificadosPage.tsx` = 0 |

**DoD Mes 2:**
- [ ] MaintenanceManager: 5 pruebas OK
- [ ] AlertsManager: 5 pruebas OK (reglas reales, acciones reales)
- [ ] ReportesUnificadosPage: 5 pruebas OK (historial y plantillas reales)
- [ ] 0 mocks en pantallas visibles del menu

---

### Hardening minimo del pipeline (Mes 2.5 / Mes 3)

**Objetivo:** Evitar doble procesamiento, perdida de datos y agregados incorrectos antes de tendencias y notificaciones.

| Tarea | DoD |
|-------|-----|
| **Idempotencia por sesion:** Lock o chequeo por `(vehicleId, startTime)` o `sessionHash` antes de crear sesion; si ya existe, no duplicar | Subir mismo archivo dos veces no crea dos sesiones identicas |
| **Reintento de post-proceso fallido:** Usar tabla `ProcessingLog` o estado en IngestionJob; cola o job que reintente post-proceso (EventDetectorWithGPS, speed, geofences) si fallo | Si post-proceso falla, hay reintento al menos 1 vez y estado visible |
| **Transaccion:** Crear sesion + insertar metadata (o primer batch) en una transaccion Prisma; batches siguientes con manejo de error y rollback/retry segun politica | Creacion de sesion + metadata atomica |

**Archivos:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`, `backend/src/services/upload/UploadPostProcessor.ts`, `backend/src/services/IngestionService.ts`.

---

### MES 3: ADMIN MVP 6 bloques + Observabilidad basica

**Objetivo:** Menu ADMIN simplificado y funcional. Primeros health checks.

| Tarea | Esfuerzo | DoD |
|-------|---------|-----|
| Reorganizar Navigation.tsx: 6 bloques MVP (ver seccion 9) | 2 dias | Menu ADMIN tiene 6 categorias, nada mas |
| Cada bloque pasa checklist 5 pruebas | 3 dias | Documento con evidencias |
| Health endpoint mejorado: `/health` con db, redis, disk, uptime | 1 dia | GET /health devuelve JSON con status por componente |
| Logs estructurados: requestId + organizationId + userId en cada request | 2 dias | Middleware en app.ts, logs JSON con campos obligatorios |
| Metricas basicas: latencia por endpoint (middleware) | 2 dias | GET /api/observability/metrics devuelve p50/p95/p99 |
| Alertas internas: endpoint con latencia >2s se loguea como warning | 1 dia | Logs muestran SLOW_ENDPOINT para >2s |

**DoD Mes 3:**
- [ ] Menu ADMIN: 6 bloques, todos pasan 5 pruebas
- [ ] GET /health devuelve estado de db + app + deps
- [ ] Logs tienen requestId, organizationId, userId, duration
- [ ] p95 latency medible por endpoint

---

### MES 4: Tendencias + Limpiar Parciales

**Objetivo:** Dashboard de tendencias real. Pantallas Parcial pasan a OK.

| Tarea | Esfuerzo | DoD |
|-------|---------|-----|
| Backend: `/api/trends/kpis` (agregacion 30/90/365 dias) | 3 dias | Devuelve series temporales reales |
| Frontend: tab Tendencias en Dashboard | 3 dias | Graficas Recharts con datos reales, filtros fecha |
| Fix Perfil: borrar mock fallbacks, mostrar "sin datos" si API falla | 1 dia | 0 mocks en Perfil.tsx |
| Fix SessionsSimpleView: dar export completo a MANAGER | 2 dias | MANAGER puede exportar sesion como ADMIN |
| Fix CasosEstudioPage: integrar useGlobalFilters para fecha | 1 dia | Filtro fecha funciona |
| Fix Analytics: anadir filtros fecha/vehiculo | 1 dia | Filtros globales afectan datos |

**DoD Mes 4:**
- [ ] Tab Tendencias visible con datos reales
- [ ] MANAGER: 8/8 OK (todos Parcial corregidos)
- [ ] 0 mock fallbacks en pantallas visibles

---

### MES 5: Notificaciones + Tests E2E

**Objetivo:** El sistema avisa. Tests automatizados protegen lo existente.

| Tarea | Esfuerzo | DoD |
|-------|---------|-----|
| Backend: modelo Notification en Prisma + CRUD API | 2 dias | Tabla + endpoints |
| Backend: triggers para eventos severos, umbrales, geofence | 3 dias | Notificacion se crea automaticamente |
| Frontend: centro de notificaciones (badge + lista + marcar leido) | 3 dias | Centro visible, datos reales |
| Frontend: preferencias de notificacion por usuario | 2 dias | UserConfig guarda preferencias |
| Tests E2E: 10 flujos criticos (login, dashboard, sesiones, visor, upload, admin) | 5 dias | Suite pasa en CI |

**DoD Mes 5:**
- [ ] Centro de notificaciones funcional (datos reales)
- [ ] Al menos 1 trigger automatico generando notificaciones
- [ ] 10 tests E2E pasando

---

### MES 6: API documentada + Hardening + Cierre

**Objetivo:** Sistema integrable, mantenible, entregable.

| Tarea | Esfuerzo | DoD |
|-------|---------|-----|
| OpenAPI 3.0 spec para 30 endpoints principales | 3 dias | `/api/docs` sirve Swagger UI |
| Rate limiting en endpoints publicos | 1 dia | 429 tras umbral |
| Backup + restore probado | 2 dias | Restore funciona en entorno limpio |
| Migraciones Prisma saneadas (squash si necesario) | 2 dias | `prisma migrate deploy` limpio |
| Documentacion final: que funciona, que esta oculto, que falta | 2 dias | Documento actualizado |
| Checklist final de todas las pantallas | 2 dias | Evidencias por pantalla |

**DoD Mes 6 (cierre):**
- [ ] Swagger UI accesible en /api/docs
- [ ] Backup y restore probados
- [ ] Todas las metricas de exito del punto 1 cumplidas
- [ ] Documento final entregado

---

## 3. REALIDAD VENDIBLE HOY (10 cosas sin mentir)

| # | Que se ensena | Ruta | Endpoints reales | Evidencia datos reales | Riesgo conocido |
|---|---------------|------|-----------------|----------------------|-----------------|
| 1 | **Dashboard KPIs ejecutivos** con filtros globales, modo TV Wall, export PDF | `/dashboard` | `/api/kpis/summary`, `/api/telemetry-v2/sessions`, `/api/stability/*` | useOptimizedDashboard, FilteredPageWrapper, DashboardErrorBoundary | Ninguno critico |
| 2 | **Mapa de puntos negros** con calor, ranking, severidad | `/dashboard/puntos-negros` | `/api/stability/events/heatmap`, `/api/hotspots/ranking` | useBlackSpotsData, datos de stability_events reales | Ninguno critico |
| 3 | **Analisis de velocidad** con violaciones DGT, mapa con trazas, zonas criticas | `/dashboard/velocidad` | `/api/kpis/speeding`, `/api/speed/violations`, `/api/speed/critical-zones` | useSpeedData, datos de speed_violations reales | Ninguno critico |
| 4 | **Sesiones y recorridos** con timeline, rutas GPS, narrativas IA | `/dashboard/sesiones` | `/api/telemetry-v2/sessions`, `/api/sessions/timeline` | SessionsAndRoutesView (ADMIN), SessionsSimpleView (MANAGER) | MANAGER ve vista simplificada (export limitado) |
| 5 | **Visor operativo** con reproduccion, mapa, 3D, guardar caso, evaluar | `/formacion/visor` | `/api/telemetry-v2/sessions/*`, `/api/sessions/timeline` | SessionsAndRoutesView completo | 18 debug fetch a localhost (a borrar en Mes 1) |
| 6 | **Comparador dual** lado a lado con sincronizacion | `/formacion/comparador` | `/api/stability/session/:id/data` | ComparisonPage sin mocks | Ninguno critico |
| 7 | **Subida manual de archivos** con validacion y progreso | `/formacion/subida-manual` | `/api/vehicles`, `/api/mass-upload/upload-multiple` | SubidaManualPage, upload real | Ninguno critico |
| 8 | **Gestion de vehiculos** CRUD completo | `/vehicles` | vehicleService.* (CRUD), sessionService.* | UnifiedVehicles sin mocks | Ninguno critico |
| 9 | **Gestion de geocercas** CRUD completo con mapa | `/geofences` | `/api/geofences` (CRUD), `/api/geofences/events` | GeofencesManager sin mocks | Ninguno critico |
| 10 | **Ingesta automatica** con monitoring de jobs y procesamiento | `/ingestion` | `/api/ingestion/*` (14 endpoints) | IngestionDashboard sin mocks | Ninguno critico |

**Estas 10 cosas son demostrables hoy con datos reales. No hay mocks ni datos inventados en ninguna.**

---

## 4. RIESGOS CRITICOS (P0/P1)

### P0 -- Arreglar ANTES de cualquier demo o despliegue

| # | Riesgo | Archivo:Linea | Impacto | Hotfix contencion | Fix definitivo |
|---|--------|--------------|---------|-------------------|---------------|
| 1 | **create-superadmin sin auth** -- cualquiera puede crear un admin | `backend/src/routes/auth.ts` (POST /create-superadmin) | Escalada de privilegios total | Comentar la ruta o anadir if(NODE_ENV==='development') | Borrar endpoint o proteger con secret + ADMIN auth |
| 2 | **create-test-organization sin auth** -- cualquiera puede crear orgs | `backend/src/routes/auth.ts` (POST /create-test-organization) | Creacion descontrolada de tenants | Comentar la ruta | Borrar o proteger |
| 3 | **processing.ts entero sin auth** -- 8 endpoints abiertos | `backend/src/routes/processing.ts` (todas las rutas) | Exposicion de todas las sesiones de todos los tenants + borrado masivo | Anadir `authenticate, requireOrg` a todas las rutas | Refactorizar: auth + orgId en cada query |
| 4 | **processing.ts queries sin orgId** -- 7 queries a Session sin filtro | `backend/src/routes/processing.ts` L:14,24,54,187,231,239,264 | Fuga cross-organization + borrado cross-org | Anadir `where: { organizationId }` | Refactorizar queries + tests |
| 5 | **clean-all-sessions sin requireOrg** -- borra sesiones de cualquier org | `backend/src/routes/index.ts` (POST /clean-all-sessions) | Borrado masivo cross-org | Anadir requireOrg middleware | Anadir requireOrg + confirmacion |

### P1 -- Arreglar en Mes 1

| # | Riesgo | Archivo:Linea | Impacto | Hotfix | Fix definitivo |
|---|--------|--------------|---------|--------|---------------|
| 6 | **upload/files sin auth** -- lista archivos del filesystem | `backend/src/routes/upload.ts` | Exposicion de nombres de archivo | Anadir authenticate | authenticate + requireOrg |
| 7 | **upload/analyze-cmadrid sin auth** -- acceso filesystem | `backend/src/routes/upload.ts` | Lectura arbitraria de archivos | Anadir authenticate | authenticate + validacion de path |
| 8 | **18 debug fetch a 127.0.0.1:7242** -- leak de datos internos | `frontend/src/components/sessions/SessionsAndRoutesView.tsx`, `frontend/src/services/staticMapService.ts` | IDs de sesion, vehiculo, filtros visibles en DevTools | Borrar las 18 lineas | Borrar o wrap en if(DEV) |
| 9 | **executive-dashboard sin requireOrg** -- datos sin filtro | `backend/src/routes/index.ts` GET /executive-dashboard | Datos de todas las orgs en respuesta | Anadir requireOrg | requireOrg + cache por org |
| 10 | **Prisma onDelete:SetNull en campo required** -- delete de instructor rompe constraint | `prisma/schema.prisma` L:1443 | Delete de usuario falla con error BD | Cambiar a onDelete:Restrict | Hacer campo optional o Cascade |

---

## 5. MENTIRAS DEL SISTEMA

Lista completa de datos inventados en pantallas visibles.

| # | Pantalla | Mentira | Archivo:Linea | Decision |
|---|----------|---------|--------------|----------|
| 1 | MaintenanceManager | `mockMaintenanceTasks` -- tareas de mantenimiento inventadas | `MaintenanceManager.tsx` L:163 | **OCULTAR** del menu hasta Mes 2 fix |
| 2 | MaintenanceManager | `mockMaintenanceSchedules` -- programaciones inventadas | `MaintenanceManager.tsx` L:240 | **OCULTAR** |
| 3 | MaintenanceManager | `mockMaintenanceStats` -- estadisticas inventadas | `MaintenanceManager.tsx` L:282 | **OCULTAR** |
| 4 | ReportesUnificadosPage | `mockReports` -- historial de reportes inventado | `ReportesUnificadosPage.tsx` L:243 | **OCULTAR** del menu hasta Mes 2 fix |
| 5 | ReportesUnificadosPage | `mockAutomatedTemplates` -- plantillas inventadas | `ReportesUnificadosPage.tsx` L:287 | **OCULTAR** |
| 6 | AlertsManager | `mockAlertRules` -- reglas de alerta inventadas | `AlertsManager.tsx` L:155-257 | **OCULTAR** del menu hasta Mes 2 fix |
| 7 | AlertsManager | setTimeout en acciones (delete, toggle, acknowledge, resolve) | `AlertsManager.tsx` L:407,419,433,454 | **OCULTAR** |
| 8 | UnifiedAI | `aiModules` metricas hardcoded (explanations:15, suggestions:8, confidence:92) | `UnifiedAI.tsx` L:162-208 | **OCULTAR** del menu |
| 9 | UnifiedAI | `Math.random()` en confidenceScore via setInterval | `UnifiedAI.tsx` L:228-231 | **OCULTAR** |
| 10 | UnifiedAI | Tab "Analisis Avanzado" con ListItems estaticos | `UnifiedAI.tsx` tab index | **OCULTAR** |
| 11 | ObservabilityPage | `mockSystemHealth` fallback silencioso | `ObservabilityPage.tsx` L:131 | **OCULTAR** del menu hasta Mes 3 |
| 12 | ObservabilityPage | `mockSystemMetrics` fallback silencioso | `ObservabilityPage.tsx` L:171 | **OCULTAR** |
| 13 | ObservabilityPage | `mockLogs` fallback silencioso | `ObservabilityPage.tsx` L:213 | **OCULTAR** |
| 14 | ObservabilityPage | `mockAlerts` fallback silencioso | `ObservabilityPage.tsx` L:268 | **OCULTAR** |
| 15 | ObservabilityPage | `mockTestSuites` fallback silencioso | `ObservabilityPage.tsx` L:303 | **OCULTAR** |
| 16 | Perfil | `mockActivities` -- 7 actividades fake | `Perfil.tsx` L:230-273 | **REEMPLAZAR** por "Sin actividad reciente" si API falla |
| 17 | Perfil | Mock sessions -- 3 sesiones fake | `Perfil.tsx` L:290-294 | **REEMPLAZAR** por "Sin sesiones recientes" |
| 18 | Perfil | Stats fallback role-based inventado (totalSessions:45) | `Perfil.tsx` L:341-345 | **REEMPLAZAR** por "Datos no disponibles" |
| 19 | Perfil | `assignedVehicles` siempre hardcoded (25 ADMIN, 8 otros) | `Perfil.tsx` L:330 | **REEMPLAZAR** por query real o "N/A" |
| 20 | DailyOperativeReportTab | `stabilityPercentage: 0` hardcoded | `DailyOperativeReportTab.tsx` L:283 | **REEMPLAZAR** por calculo real |
| 21 | DailyOperativeReportTab | avgDistance = totalDistance (promedio = total) | `DailyOperativeReportTab.tsx` L:304 | **REEMPLAZAR** por calculo correcto |
| 22 | DailyOperativeReportTab | avgSpeed = avgSpeed * 0.1 (velocidad al 10%) | `DailyOperativeReportTab.tsx` L:318 | **REEMPLAZAR** por calculo correcto |
| 23 | useDashboardParks | `averageTimeOutside = 2.5` hardcoded | `useDashboardParks.ts` L:55 | **REEMPLAZAR** por calculo real |
| 24 | NewExecutiveKPIDashboardReal | incidents/clave2/rotativo con Math.random() | componente KPI | **REEMPLAZAR** por datos de KPIs reales |

### Resumen de decisiones

| Decision | Cantidad | Pantallas afectadas |
|----------|---------|-------------------|
| **OCULTAR del menu** | 15 items (6 pantallas) | Maintenance, Reports, Alerts, AI, Observability |
| **REEMPLAZAR por dato real o "sin datos"** | 9 items (3 pantallas) | Perfil, DailyOperativeReport, DashboardParks, KPIDashboardReal |

---

## 6. CORE DEL PRODUCTO (piezas que si fallan rompen todo)

### Core 1: Pipeline de ingesta (archivo -> sesion -> eventos)

| Aspecto | Detalle |
|---------|---------|
| **Servicios** | UnifiedFileProcessorV2, UploadPostProcessor, EventDetectorWithGPS, speedAnalyzer |
| **Tablas** | Session, GpsMeasurement, StabilityMeasurement, RotativoMeasurement, stability_events, speed_violations, operational_state_segments |
| **Dependencias** | Prisma, multer, parsers (GPS/Estabilidad/Rotativo), TomTom API (speed limits), PostGIS (geofences) |
| **Puntos fragiles** | Sin transacciones (commits parciales), sin locking (procesamiento concurrente), errores de post-proceso silenciosos, memoria en event detection |
| **Test minimo** | Upload 4 archivos (GPS+EST+ROT+CAN) -> verificar Session creada, GpsMeasurement.count > 0, stability_events.count > 0, speed_violations.count >= 0, operational_state_segments.count > 0 |

### Core 2: KPIs Summary (lo que ve el MANAGER en Dashboard)

| Aspecto | Detalle |
|---------|---------|
| **Servicios** | KPIsSummaryService, KPITimelineService, KPIActivityService, KPIStabilityService, KPIQualityService |
| **Tablas** | operational_state_segments, stability_events, Session, GpsMeasurement, DataQualityMetrics |
| **Dependencias** | Pipeline de ingesta (Core 1), filtros globales (fecha/vehiculo/parque/org) |
| **Puntos fragiles** | Calculo on-demand (lento para rangos grandes), no precomputado, cache que puede quedar stale |
| **Test minimo** | GET /api/kpis/summary con orgId + rango fecha -> verificar que devuelve states, activity, stability con datos coherentes (no nulls, no zeros cuando hay sesiones) |

### Core 3: Sistema de autenticacion y multi-tenant

| Aspecto | Detalle |
|---------|---------|
| **Servicios** | AuthService, middleware authenticate, middleware requireOrg |
| **Tablas** | User, Organization |
| **Dependencias** | JWT, bcrypt, cookies httpOnly |
| **Puntos fragiles** | Token expiry handling, refresh token flow, organizationId extraccion inconsistente (req.orgId vs req.user.organizationId vs X-Organization-ID) |
| **Test minimo** | Login -> verificar token. Request con token de org A no devuelve datos de org B. Request sin token devuelve 401. |

### Core 4: Filtros globales frontend

| Aspecto | Detalle |
|---------|---------|
| **Servicios** | FiltersContext, useGlobalFilters hook, GlobalFiltersBar component |
| **Tablas** | N/A (frontend state) |
| **Dependencias** | AuthContext (organizationId), vehiculos cargados, localStorage para persistencia |
| **Puntos fragiles** | Algunas pantallas no usan useGlobalFilters (Estabilidad, Telemetria, AI, Analytics, RouteAnalysis), sincronizacion de filtros entre tabs |
| **Test minimo** | Cambiar vehiculo en filtro -> verificar que Dashboard, Puntos Negros, Velocidad, Sesiones actualizan datos. Cambiar fecha -> idem. |

### Core 5: Interceptor axios (multi-tenant automatico)

| Aspecto | Detalle |
|---------|---------|
| **Servicios** | api.ts (instancia axios), setupInterceptors, tokenStore |
| **Tablas** | N/A |
| **Dependencias** | AuthContext, tokenStore.getCurrentUser() |
| **Puntos fragiles** | Si tokenStore no tiene user, X-Organization-ID no se envia. Refresh token race condition. |
| **Test minimo** | Verificar que TODA request autenticada incluye header X-Organization-ID. |

---

## 7. PRIORIZACION BRUTAL (20+ items)

| # | Item | Categoria | Impacto cliente | Esfuerzo fix | Prioridad |
|---|------|-----------|----------------|-------------|-----------|
| 1 | processing.ts sin auth (8 endpoints) | **ROTO** | Fuga total de datos + borrado cross-org | 2h | **DIA 1** |
| 2 | create-superadmin sin auth | **ROTO** | Escalada privilegios | 15min | **DIA 1** |
| 3 | create-test-organization sin auth | **ROTO** | Creacion descontrolada de tenants | 15min | **DIA 1** |
| 4 | 4 errores TS blocking (FE+BE no compilan) | **ROTO** | No se puede hacer build | 30min | **DIA 1** |
| 5 | 18 debug fetch a localhost | **ROTO** | Leak datos + latencia en prod | 15min | **DIA 1** |
| 6 | clean-all-sessions sin requireOrg | **ROTO** | Borrado cross-org | 10min | **DIA 1** |
| 7 | MaintenanceManager 100% mock | **INCORRECTO** | Cliente ve datos inventados | 5 dias | Mes 2 |
| 8 | ReportesUnificadosPage 100% mock | **INCORRECTO** | Cliente ve reportes inventados | 3 dias | Mes 2 |
| 9 | AlertsManager reglas y acciones mock | **INCORRECTO** | Cliente crea reglas que no existen | 4 dias | Mes 2 |
| 10 | AI metricas Math.random() + hardcoded | **INCORRECTO** | Cliente ve confianza que cambia sola | Ocultar: 5min | Mes 1 (ocultar) |
| 11 | Observability 5 mock fallbacks silenciosos | **INCORRECTO** | Sistema parece sano cuando puede no estarlo | Ocultar: 5min | Mes 1 (ocultar) |
| 12 | Perfil mock fallbacks (actividad, stats) | **INCORRECTO** | Usuario ve actividad inventada | 2h | Mes 2 |
| 13 | stabilityPercentage hardcoded 0 | **INCORRECTO** | Informe dice 0% estabilidad siempre | 1h | Mes 2 |
| 14 | avgDistance = totalDistance | **INCORRECTO** | Promedio = total, dato absurdo | 30min | Mes 2 |
| 15 | upload endpoints sin auth (3) | **FRAGIL** | Listado archivos filesystem | 1h | Mes 1 |
| 16 | executive-dashboard sin requireOrg | **FRAGIL** | Datos de todas las orgs | 10min | Mes 1 |
| 17 | Prisma onDelete:SetNull en required | **FRAGIL** | Delete instructor falla | 15min | Mes 1 |
| 18 | localhost:7777 en WebfleetReportGenerator | **FRAGIL** | Reports download falla en prod | 5min | Mes 1 |
| 19 | averageTimeOutside = 2.5 hardcoded | **INCORRECTO** | Dato inventado en parques | 1h | Mes 2 |
| 20 | KPIs incidents/rotativo Math.random() | **INCORRECTO** | KPIs parcialmente fake | 2h | Mes 2 |
| 21 | 1,041 `as any` | **DEUDA** | Type safety anulada | Gradual | Mes 3-6 |
| 22 | 2,821 `: any` | **DEUDA** | Contratos sin tipado | Gradual | Mes 3-6 |
| 23 | Vulnerabilidades npm (25 high) | **DEUDA** | Seguridad de dependencias | 5min | Mes 1 |
| 24 | WebSocket TODOs (5 stubs) | **DEUDA** | Real-time no existe | Feature | Mes 5+ |
| 25 | .catch(()=>{}) silenciando errores (20x) | **DEUDA** | Zero diagnostico | 1h | Mes 3 |

---

## 8. TOP 5 FIXES DEL PRIMER MES

### Fix 1: Proteger processing.ts + endpoints auth criticos

**Por que desbloquea:** Cierra la vulnerabilidad mas grave del sistema. Sin esto, cualquier request anonima puede ver todas las sesiones de todos los tenants y borrar datos. Ningun despliegue ni demo es seguro sin este fix.

| Detalle | Valor |
|---------|-------|
| **Tiempo** | 3 horas |
| **Archivos** | `backend/src/routes/processing.ts`, `backend/src/routes/auth.ts`, `backend/src/routes/index.ts` |
| **Cambios** | Anadir `authenticate, requireOrg` a todos los handlers de processing.ts. Proteger o eliminar create-superadmin y create-test-organization. Anadir requireOrg a clean-all-sessions y executive-dashboard. |
| **Validacion** | curl sin token a cada endpoint -> 401. curl con token org A -> solo datos org A. curl POST /create-superadmin -> 401. |

### Fix 2: Resolver 4 errores TypeScript blocking

**Por que desbloquea:** Sin compilacion limpia, no hay CI/CD, no hay pre-commit hooks, no hay garantia de que el codigo que se edita no rompe otra cosa.

| Detalle | Valor |
|---------|-------|
| **Tiempo** | 30 minutos |
| **Archivos** | `frontend/src/components/Dashboard/DailyOperativeReportTab.tsx` (borrar L:830-833), `backend/src/routes/index.ts` (borrar import duplicado L:83), `backend/src/services/IngestionService.ts` (borrar metodo duplicado L:2089, ampliar return type L:311) |
| **Validacion** | `tsc --noEmit` exit 0 en ambos proyectos. |

### Fix 3: Borrar debug fetch + fix localhost hardcoded

**Por que desbloquea:** Elimina leak de datos internos en produccion y arregla reports download que siempre falla.

| Detalle | Valor |
|---------|-------|
| **Tiempo** | 20 minutos |
| **Archivos** | `frontend/src/components/sessions/SessionsAndRoutesView.tsx` (borrar 11 fetch a 127.0.0.1), `frontend/src/services/staticMapService.ts` (borrar 7 fetch), `frontend/src/components/reports/WebfleetReportGenerator.tsx` (usar API_BASE_URL en L:203) |
| **Validacion** | `grep -r "127.0.0.1:7242" frontend/` = 0. `grep -r "localhost:7777" frontend/` = 0. |

### Fix 4: Ocultar 6 pantallas con mocks del menu ADMIN

**Por que desbloquea:** Cualquier demo deja de mostrar datos inventados. El menu ADMIN pasa a ser confiable: si esta visible, funciona.

| Detalle | Valor |
|---------|-------|
| **Tiempo** | 1 hora |
| **Archivos** | `frontend/src/components/Navigation.tsx` (comentar items de IA, Observabilidad, Mantenimiento sub-tab, Alertas sub-tab, Reportes, Analisis Avanzado) |
| **Validacion** | Login como ADMIN -> verificar que solo aparecen los 6 bloques MVP. Las rutas siguen accesibles por URL directa (para desarrollo). |

### Fix 5: npm audit fix + seed dataset

**Por que desbloquea:** Parchea 25 vulnerabilidades high y permite demos reproducibles.

| Detalle | Valor |
|---------|-------|
| **Tiempo** | 2 dias (audit: 5min, seed: 2 dias) |
| **Archivos** | `frontend/package.json`, `backend/package.json`, `backend/src/database/seeds/initial.ts` (o nuevo seed script) |
| **Validacion** | `npm audit` sin high. `npm run seed` crea datos y dashboard muestra KPIs coherentes. |

---

## 9. MVP ADMIN REAL (6 pantallas)

### Las 6 pantallas que merecen existir

| # | Bloque | Ruta | Endpoints reales | DoD (5 pruebas) |
|---|--------|------|-----------------|-----------------|
| 1 | **Vehiculos** | `/vehicles` | vehicleService CRUD, sessionService | Carga OK, N/A filtros, datos reales, tenant OK, CRUD OK |
| 2 | **Geofences** | `/geofences` | `/api/geofences` CRUD, `/api/geofences/events` | Carga OK, filtros locales, datos reales, tenant OK, CRUD+mapa OK |
| 3 | **Usuarios y Org** | `/administration` | `/api/parks` CRUD, `/api/users` CRUD | Carga OK, N/A filtros, datos reales con orgId explicito, tenant OK, CRUD OK |
| 4 | **Ingesta** | `/ingestion` | `/api/ingestion/*` (14 endpoints) | Carga OK, filtros locales, datos reales, tenant OK, acciones (start/stop/scan) OK |
| 5 | **Diagnostico** | `/system-status` + `/diagnostics` | `/api/system/status`, `/api/kpis/summary`, `/api/vehicles` | Carga OK, N/A filtros, datos reales, tenant OK (diagnostics), N/A export |
| 6 | **Reportes** | `/reports` | `/api/reports` CRUD, `/api/automated-reports/templates` | Carga OK, N/A filtros, datos reales (TRAS FIX Mes 2), tenant OK, genera+descarga OK |
| 7 | **Seguridad / Accesos** (opcional) | `/administration` (tab) o `/system-status` (seccion) | Ver roles/permisos efectivos, ultimos logins, lista de "endpoints peligrosos deshabilitados" | Carga OK, N/A filtros, datos reales, tenant OK, solo lectura |

Bloque 7 (Seguridad/Accesos) es opcional pero recomendado: no es feature de negocio, es control para que ADMIN vea que los endpoints criticos estan deshabilitados en prod y quien ha entrado.

### Lo que se OCULTA del menu (no se borra, solo no visible)

| Pantalla oculta | Razon concreta | Cuando se recupera |
|-----------------|---------------|-------------------|
| IA (`/ai`) | Math.random() en confidenceScore, metricas hardcoded | Cuando metricas vengan de API real |
| Observabilidad (`/observability`) | 5 mock fallbacks silenciosos que muestran sistema "sano" cuando no lo es | Cuando se implemente observabilidad real (Mes 3) |
| Analytics (`/analytics`) | Sin filtros fecha/vehiculo, valor limitado | Cuando se integre useGlobalFilters |
| Route Analysis (`/route-analysis`) | Sin filtros, endpoints parciales | Cuando pase 5 pruebas |
| Knowledge Base (`/knowledge-base`) | Funcional pero no es MVP para operacion | Mes 4+ si hay demanda |
| Directorio (`/inicio`) | Catalogo estatico que no aporta valor operativo | No prioritario |
| Estabilidad separada (`/stability`) | Duplica lo que esta en Dashboard | Si se necesita vista dedicada |
| Telemetria separada (`/telemetry`) | Duplica lo que esta en Dashboard | Si se necesita vista dedicada |
| Alertas (`/alerts`) | Reglas mock, acciones setTimeout | Tras fix Mes 2 (se reincorpora al menu) |
| Mantenimiento (`/maintenance`) | 100% mock | Tras fix Mes 2 (se reincorpora) |

**Total visible tras MVP: 6 bloques ADMIN + 8 pantallas MANAGER + Dashboard completo = interfaz limpia y confiable.**

---

## 10. OBSERVABILIDAD MINIMA

### Logs estructurados (Mes 3)

**Donde:** Middleware en `backend/src/app.ts` (request/response logger).

**Campos obligatorios en cada log:**

```typescript
{
  timestamp: string,       // ISO 8601
  level: 'info' | 'warn' | 'error',
  requestId: string,       // UUID generado por request
  method: string,          // GET, POST, etc.
  path: string,            // /api/kpis/summary
  statusCode: number,      // 200, 404, 500
  durationMs: number,      // tiempo de respuesta
  organizationId: string,  // del token
  userId: string,          // del token
  userRole: string,        // ADMIN, MANAGER
  error?: string,          // mensaje de error si aplica
  prismaQueryCount?: number // numero de queries ejecutadas
}
```

**Implementacion:** Middleware que abre timer al recibir request y lo cierra con `res.on('finish')`. Usa `crypto.randomUUID()` para requestId. Se inyecta en `app.ts` antes de las rutas.

### Metricas (Mes 3)

**Donde:** Middleware en `backend/src/app.ts` + endpoint `/api/observability/metrics`.

| Metrica | Tipo | Descripcion |
|---------|------|-------------|
| `http_request_duration_ms` | Histograma | Latencia por endpoint (p50, p95, p99) |
| `http_requests_total` | Contador | Total requests por metodo+path+status |
| `http_errors_total` | Contador | Total 4xx y 5xx |
| `prisma_query_duration_ms` | Histograma | Latencia de queries Prisma |
| `active_sessions_count` | Gauge | Sesiones activas en BD por org |
| `ingestion_jobs_pending` | Gauge | Jobs de ingesta pendientes |

**Implementacion:** In-memory Map con acumuladores. Endpoint GET devuelve JSON. Sin Prometheus/Grafana por ahora (se anade en Mes 6 si hay infra).

### Health checks (Mes 3)

**Donde:** `backend/src/routes/health.ts` (nuevo, o ampliar GET /health existente).

```typescript
GET /health -> {
  status: 'healthy' | 'degraded' | 'unhealthy',
  checks: {
    database: { status, responseTimeMs },
    redis: { status, responseTimeMs },  // si aplica
    disk: { status, freeSpaceMB },
    uptime: { seconds }
  },
  version: string,
  timestamp: string
}
```

**Implementacion:** `prisma.$queryRaw('SELECT 1')` para DB check. `os.freemem()` para memoria. Uptime desde `process.uptime()`.

### Alertas (Mes 3)

| Alerta | Condicion | Accion |
|--------|-----------|--------|
| SLOW_ENDPOINT | Latencia >2s | Log level WARN con detalles |
| ERROR_SPIKE | >5% requests con 5xx en 5min | Log level ERROR + incrementar contador |
| DB_SLOW | Query Prisma >500ms | Log level WARN |
| DISK_LOW | Espacio libre <1GB | Log level ERROR |
| HEALTH_DEGRADED | Cualquier check falla | GET /health devuelve "degraded" |

**Implementacion:** Evaluacion en el middleware de metricas. Sin infraestructura externa por ahora (logs + endpoint). Se puede conectar a email/Slack en Mes 5 con notificaciones.

---

## 11. TOP 5 FUNCIONALIDADES NUEVAS

Solo 5. Ordenadas por impacto real. Todas viables en 6 meses DESPUES de cerrar seguridad y mocks.

### Pre-requisito: Precomputo KPI diario + cache por org (Mes 3 o 4)

Job que agregue a tabla `daily_kpi` (o equivalente) por org/fecha; endpoints de tendencias y reportes consumen esta tabla. Sin esto, tendencias y reportes automaticos se vuelven lentos. Tarea explicita antes de Feature 1 y de reportes automaticos.

### Feature 1: Dashboard de tendencias (Mes 4)

| Aspecto | Detalle |
|---------|---------|
| **Objetivo negocio** | Demostrar mejora en el tiempo. "Hace 3 meses tenian 40 eventos criticos/mes, ahora 12." Justifica la inversion en formacion. |
| **Cambio MANAGER** | Nueva tab "Tendencias" en Dashboard. Graficas de evolucion de KPIs (30/90/365 dias). |
| **Cambio ADMIN** | Misma vista + comparacion entre organizaciones (si multi-org). |
| **Dependencias previas** | Pipeline de ingesta OK (Core 1), KPIs Summary OK (Core 2), datos historicos suficientes. **Precomputo KPI diario (daily_kpi por org) es prerequisito; sin el, tendencias en 90/365 dias seran lentas.** |
| **Criterio aceptacion** | GET /api/trends/kpis?orgId=X&period=90d devuelve series temporales. Frontend muestra grafica Recharts. Datos coherentes con /api/kpis/summary del mismo periodo. |
| **Riesgo** | Performance en rangos largos. **Mitigacion:** Agregacion diaria precomputada (daily_kpi). |

### Feature 2: Centro de notificaciones (Mes 5)

| Aspecto | Detalle |
|---------|---------|
| **Objetivo negocio** | Que el sistema avise sin que el usuario tenga que estar mirando. Cambia la adopcion: "me llego una alerta de evento critico." |
| **Cambio MANAGER** | Badge en header con contador. Lista de notificaciones. Marcar leido. |
| **Cambio ADMIN** | Idem + configuracion de triggers (que eventos generan notificacion). |
| **Dependencias previas** | Alertas con datos reales (fix Mes 2), modelo Notification en Prisma. |
| **Criterio aceptacion** | Evento critico -> notificacion en BD -> badge se actualiza en <30s -> click abre detalle. |
| **Riesgo** | Saturacion de notificaciones. **Mitigacion:** Throttle por tipo+vehiculo (max 1 por hora del mismo tipo). |

### Feature 3: Export PDF mejorado para sesiones MANAGER (Mes 4)

| Aspecto | Detalle |
|---------|---------|
| **Objetivo negocio** | MANAGER necesita exportar sesiones con mapas, metricas y eventos para compartir con superiores o instructores. Hoy tiene export limitado. |
| **Cambio MANAGER** | Boton "Exportar PDF" en cada sesion genera informe completo (mapa, timeline, eventos, metricas, narrativa IA). |
| **Cambio ADMIN** | Nada nuevo (ya tiene export). |
| **Dependencias previas** | SessionsSimpleView -> unificar con export de SessionsAndRoutesView. |
| **Criterio aceptacion** | Click en "Exportar PDF" -> descarga PDF con mapa estatico, tabla de eventos, grafica de velocidad, metricas resumen. PDF se genera en <10s. |
| **Riesgo** | Generacion lenta de mapa estatico. **Mitigacion:** Cache de tiles, mapa precomputado. |

### Feature 4: API documentada con Swagger (Mes 6)

| Aspecto | Detalle |
|---------|---------|
| **Objetivo negocio** | Credibilidad para integradores. "Podemos conectar su CMMS/ERP a nuestra API." Abre canal de venta B2B. |
| **Cambio MANAGER** | Ninguno directo. |
| **Cambio ADMIN** | Acceso a /api/docs con documentacion interactiva. |
| **Dependencias previas** | Endpoints estables (tras Mes 1-3), auth solido, rate limiting. |
| **Criterio aceptacion** | GET /api/docs sirve Swagger UI. 30+ endpoints documentados con schemas, ejemplos, auth. Try-it-out funciona con token real. |
| **Riesgo** | Mantener spec sincronizada. **Mitigacion:** Generar desde JSDoc/decoradores, no spec manual. |

### Feature 5: Motor de reglas (alert-rules real) (Mes 5)

| Aspecto | Detalle |
|---------|---------|
| **Objetivo negocio** | Base para notificaciones. Reglas guardadas en BD, evaluadas en backend, disparo de notificaciones. |
| **Cambio MANAGER** | Recibe notificaciones segun reglas activas. |
| **Cambio ADMIN** | CRUD de reglas (crear, editar, activar/desactivar). Ver que reglas estan activas. |
| **Dependencias previas** | Alertas con datos reales (fix Mes 2), modelo AlertRule en Prisma. |
| **Criterio aceptacion** | Reglas guardadas en BD, evaluadas en job o request; al menos un tipo de evento (ej. evento critico) genera notificacion. |
| **Riesgo** | Reglas mal configuradas = ruido. **Mitigacion:** Throttle y limites por tipo. |

### Feature 6 (opcional): Reportes automaticos por email

Si hay tiempo o en agosto; depende de infra email y de precomputo KPI. Cron job genera PDF y envia a destinatarios; fallback: reporte disponible en /reports para descarga.

### PROHIBIDO en estos 6 meses

| Feature | Razon |
|---------|-------|
| App movil | Base web no esta sellada. Multiplicar plataformas antes de estabilizar = duplicar bugs. |
| ML predictivo | Requiere datos historicos fiables + observabilidad. No hay ninguna de las dos aun. |
| Simulador 3D | Esfuerzo alto, valor incierto, base no esta lista. |
| Chat/comentarios en sesiones | Nice-to-have que no justifica esfuerzo antes de cerrar lo basico. |
| Gamificacion | Requiere datos de tendencias fiables + notificaciones. Ambas son features previas. |

---

## 12. DECISION MAS DURA

### Apagar el menu ADMIN actual y reducirlo a 6 bloques

**La decision:** Ocultar del menu ADMIN 10 pantallas que hoy son visibles pero tienen datos inventados, metricas falsas o estan completamente desconectadas del backend. Esto incluye pantallas que llevan meses "existiendo" y que internamente se consideran features del producto.

**Pantallas que se apagan:** IA, Observabilidad, Mantenimiento, Alertas, Reportes, Analytics, Route Analysis, Knowledge Base, Directorio, Estabilidad/Telemetria separadas.

**Por que es necesario:**

1. **Dano reputacional:** Si un cliente ve "Confianza IA: 92%" que cambia sola con Math.random(), o un "Panel de Mantenimiento" con 15 tareas inventadas para "Bomberos Madrid", la credibilidad del producto entero se destruye. No importa que Dashboard y Visor funcionen perfectamente -- una mentira visible invalida todo.

2. **Distraccion del equipo:** Mantener 30+ pantallas en menu cuando solo 15 funcionan de verdad obliga a responder preguntas sobre funcionalidades que no existen. Cada minuto explicando "eso todavia no esta listo" es un minuto no arreglando lo que importa.

3. **Falsa sensacion de completitud:** Un menu con 30 items da la impresion de que el producto tiene 30 funcionalidades. La realidad es que tiene 15 funcionales, 10 a medias y 2 rotas. Un menu de 14 items (8 MANAGER + 6 ADMIN) que funcionan al 100% es mas vendible que uno de 30 donde la mitad falla.

4. **Enfoque:** Los proximos 6 meses tienen un objetivo claro: que lo que se muestra sea real, seguro y fiable. Cada pantalla que se recupera del "oculto" es una victoria visible y verificable.

**Consecuencia practica:** Las rutas siguen existiendo (accesibles por URL directa para desarrollo). Solo se quitan del menu de navegacion en `Navigation.tsx`. Cuando una pantalla pase las 5 pruebas de Definition of Done, se reincorpora al menu con un commit explicito.

**Calendario de reincorporacion:**

| Pantalla | Se reincorpora en | Condicion |
|----------|------------------|-----------|
| Mantenimiento | Mes 2 | CRUD real, 0 mocks |
| Alertas | Mes 2 | Reglas en BD, acciones via API |
| Reportes | Mes 2 | Historial y plantillas reales |
| Observabilidad | Mes 3 | Health checks reales, 0 mock fallbacks |
| Analytics | Mes 4 | Con filtros globales |
| Knowledge Base | Mes 4 | Si hay demanda |
| IA | Mes 5+ | Cuando metricas vengan de API, 0 Math.random() |
| Route Analysis | Mes 4+ | Cuando pase 5 pruebas |

**Esta es la decision que duele. Pero es la unica que garantiza que dentro de 6 meses el producto sea confiable en vez de grande.**

---

## Anexo: 10 tests minimos (orden recomendado)

1. **Auth:** Login devuelve token; request sin token a endpoint protegido devuelve 401.
2. **Tenant:** Token de org A no puede leer datos de org B (ej. GET /api/telemetry-v2/sessions).
3. **resolveOrg:** Request con JWT y header X-Organization-ID que no coincida con el token devuelve 403.
4. **Upload:** Subir 4 archivos (GPS, Estabilidad, Rotativo, CAN) crea 1 sesion + mediciones + segmentos operativos.
5. **Postproceso:** Tras upload, se genera al menos 1 evento de estabilidad o velocidad (segun dataset).
6. **KPIs:** GET /api/kpis/summary con seed devuelve estructura completa no vacia (states, activity, stability).
7. **Speeding:** GET /api/kpis/speeding devuelve violaciones coherentes con sesiones.
8. **Geofences:** Crear geofence y punto dentro -> evento entrada/salida registrado (con seed controlado).
9. **Reports:** Generar reporte -> aparece en historial y la descarga funciona.
10. **UI E2E:** Login -> dashboard -> cambiar filtros (fecha/vehiculo) -> el payload de la siguiente request refleja los filtros (assert en test).

## Anexo: Preguntas de cierre para siguiente iteracion

1. **Que 3 decisiones de arquitectura cambiarias YA para reducir deuda?** (ej. unificacion orgId, estructura de routers, contrato OpenAPI, separacion de processing.)

2. Priorizar refactors segun las 3 decisiones de arquitectura; ejecutar los 10 tests del Anexo en el orden indicado.

---

## ANEXO: Resumen ejecutivo en una pagina

| Dimension | Hoy | A 6 meses |
|-----------|-----|-----------|
| MANAGER | 6 OK, 2 Parcial | 8 OK |
| ADMIN visible | ~30 pantallas (15 OK, 10 Parcial, 2 Roto) | 6 bloques MVP, todos OK |
| Endpoints sin auth | 6 criticos | 0 |
| Queries sin orgId | 7 criticas | 0 |
| Pantallas con mocks | 6 | 0 |
| Errores TS blocking | 4 | 0 |
| Health checks | No existe | 3 checks (db, app, deps) |
| Tests E2E | 0 | 10+ |
| Demo reproducible | No | Si (seed script) |
| Features nuevas | 0 | 5 (tendencias con precomputo, notificaciones, export PDF MANAGER, Swagger, motor de reglas) + reportes auto opcional |

**La premisa final:** Un producto pequeno que funciona de verdad vale mas que uno grande que miente.
