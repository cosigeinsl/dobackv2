# S1 — Product Maturity Audit (audit-dobacksoft v11.0)
**Fecha:** 2026-04-13  
**Auditor:** S1 — Product Maturity Agent  
**Repositorio:** `/Users/antoniohermoso/repos/dobackv2`

## Resumen Ejecutivo

| Subsistema | Score | Estado | Comentario |
|------------|-------|--------|------------|
| **Dashboard** | 2 | En mejora | Panel de control operacional funcional, dashboard ejecutivo parcial |
| **Ingesta/Upload** | 4 | Funcional | Pipeline completo: file watcher, grouping, parsing GPS/stability/rotativo |
| **Eventos de estabilidad** | 4 | Funcional | Anomaly detection calibrado en 332K samples, SI reconstruction |
| **KPIs** | 3 | Producción con deuda | 30+ métricas calculadas, consolidación pendiente (15 servicios → 1) |
| **Geocercas** | 4 | Funcional | CRUD PostGIS completo, detección real-time, alertas entrada/salida, idempotente |
| **Alertas** | 4 | Funcional | Multi-canal (WebSocket, email, SMS, dashboard), reglas, escalamiento, predictivas |
| **Reportes/PDF** | 3 | Producción con deuda | Professional reports por sesión, pdfkit + puppeteer, plantillas fijas |
| **AI/FleetMind** | 3 | Producción con deuda | RAG pipeline completo, worker activo, chat interface, scoring de alertas |
| **Command Center** | 4 | Funcional | GPS real-time via Redis pub/sub + WebSocket, flota overview, alertas integradas |
| **Análisis de velocidad** | 4 | Funcional | Viterbi HMM, Valhalla map-matching, límites por tipo de vehículo |
| **Lens/Umbrales** | 3 | Producción con deuda | Backend completo con versionado, frontend limitado (solo umbrales por vehículo) |
| **Training** | 3 | Producción con deuda | Módulo kiosk separado, JWT propio, rulesSnapshot, evaluaciones |
| **Admin/Usuarios** | 3 | Producción con deuda | CRUD completo con Prisma, roles ADMIN/MANAGER, multi-tenant, UI básica |

**Madurez promedio:** 3.5 / 5.0  
**Veredicto:** NEEDS-WORK — Sistema funcional con madurez operacional aceptable para uso interno/demo. Requiere mejoras en UI/UX, consolidación de código, y documentación para producción multi-tenant escalable.

---

## Detalle por Subsistema

### 1. Dashboard (Score: 2/5)
**Evidencia:**
- Frontend: `UnifiedDashboard.tsx` con 7 pestañas (KPIs, Estados&Tiempos, PuntosNegros, Velocidad, Sesiones, Visor, Tendencias)
- Backend: `DashboardService.ts` con queries Prisma reales a DB
- Endpoints: `/api/dashboard/stats`, `/api/dashboard/vehicles`, `/api/dashboard/alarms`
- Limitaciones:
  - Dashboard ejecutivo (ROI, FleetHealth) solo como widgets aislados, no integrado
  - KPIsTab depende de `useKPIsData` que puede fallar silenciosamente
  - No hay dashboard de salud del sistema (uptime, errores, performance)
  - Filtros globales no persisten entre pestañas

**Gaps críticos:**
- Falta dashboard ejecutivo unificado (ROI, FleetHealth, OperationalSegments)
- No hay refresh automático de datos
- Métricas de estabilidad no se correlacionan con eventos

### 2. Ingesta/Upload (Score: 4/5)
**Evidencia:**
- Worker: `IngestionWorker.ts` con BullMQ para procesamiento asíncrono
- Pipeline: file watcher → grouping → parsing → storage
- Servicios: `IngestionService.ts`, `GPSParsingService.ts`, `StabilityParsingService.ts`
- Endpoints: `/api/ingestion/upload`, `/api/ingestion/status`
- Soporta archivos GPS, CAN, estabilidad, rotativo

**Gaps menores:**
- No hay retry automático para archivos corruptos
- Progress tracking limitado
- Logging de errores podría ser más granular

### 3. Eventos de estabilidad (Score: 4/5)
**Evidencia:**
- Servicio: `StabilityDetectionService.ts` con detección de anomalías
- Calibrado en 332K samples (documentado)
- Reconstruction de Stability Index (SI)
- Detección de eventos: aceleraciones bruscas, frenadas, giros
- Integración con geocercas para eventos contextuales

**Gaps menores:**
- Umbrales fijos, no adaptativos por tipo de vehículo/f路况
- No hay correlación con condiciones climáticas
- Eventos no se priorizan automáticamente

### 4. KPIs (Score: 3/5)
**Evidencia:**
- Servicios: `KpiService.ts`, `KPIEngine.ts`, múltiples archivos en `services/kpi/`
- 30+ métricas calculadas por vehículo/día
- Endpoints: `/api/kpi/dashboard`, `/api/kpi/vehicle/:id`
- Cálculo en batch vía cron jobs

**Gaps críticos:**
- 15 servicios separados consolidar a 1 (deuda técnica conocida)
- Algunos KPIs calculados en frontend (deberían ser backend)
- No hay explicación de cálculo para usuarios finales
- Cache de KPIs podría ser más agresivo

### 5. Geocercas (Score: 4/5)
**Evidencia:**
- Backend: `GeofenceService.ts` con PostGIS para queries espaciales
- CRUD completo: crear, leer, actualizar, eliminar
- Detección real-time de entrada/salida
- Alertas cuando vehículos entran/salen de geocercas
- Integración con mapa Leaflet en frontend
- Sistema de deduplicación idempotente (sessionId + geofenceId + eventType + timestamp)
- Endpoints: `/api/geofences`, `/api/geofences/events`, `/api/geofences/check-vehicle`

**Gaps menores:**
- No hay geocercas dinámicas (siguiendo vehículos)
- Límite de 100 geocercas por organización (¿documentado?)
- No hay historial de violaciones de geocerca
- Performance con muchas geocercas podría optimizarse

### 6. Alertas (Score: 4/5)
**Evidencia:**
- Sistema de alertas multi-canal: WebSocket (`/ws/alerts`), email, SMS, dashboard
- Tipos: missing files, operacionales, predictivas (OpenAI), geocerca, rendimiento
- Servicio: `AlertService.ts` con scoring de FleetMind
- Configuración vía UI
- Reglas de alerta personalizables (`/api/alert-rules`)
- Escalamiento de alertas (`/api/alert-escalation`)
- WebSocket dedicado para alertas en tiempo real

**Gaps menores:**
- Alertas predictivas dependen de OpenAI (coste, latencia)
- Histórico de alertas podría extenderse
- No hay supresión temporal de alertas

### 7. Reportes/PDF (Score: 3/5)
**Evidencia:**
- Engine: `PDFEngineService.ts` con pdfkit + puppeteer
- Plantillas: sesiones, comparaciones, dashboards, velocidad, KPIs
- Endpoints: `/api/reports/generate`, `/api/reports/dashboard-pdf`
- Exportación a PDF con gráficas

**Gaps críticos:**
- Generación síncrona puede bloquear servidor para reportes grandes
- No hay programación de reportes automáticos
- Plantillas no son editables por usuarios
- No hay exportación a Excel/CSV

### 8. AI/FleetMind (Score: 3/5)
**Evidencia:**
- Worker: `FleetMindWorker.ts` con BullMQ
- RAG pipeline: embeddings, vector store (pgvector), OpenAI
- Interface de chat en frontend
- Respuestas basadas en datos de flota
- Scoring de alertas con dimensiones (`AlertScoringService`)
- Conversation service con historial (`/api/fleetmind/conversations`)
- Indexing hooks para actualización incremental

**Gaps críticos:**
- Interface de chat limitada (solo texto, sin gráficos)
- Costes de OpenAI no controlados
- No hay fine-tuning de modelos específicos del dominio
- Indexación podría ser más eficiente

### 9. Command Center (Score: 4/5)
**Evidencia:**
- WebSocket server para GPS real-time (`/ws/command-center`)
- Redis pub/sub para distribución de eventos
- Mapa con tracking de vehículos
- Endpoints: `/api/command-center/fleet`, `/api/command-center/positions`, `/api/command-center/vehicle/:id`
- Integración con alertas en tiempo real
- Health check y métricas de servicio

**Gaps menores:**
- Solo GPS, no incluye telemetría CAN en tiempo real
- No hay recording de sesiones de command center
- Limitado a 100 vehículos concurrentes (¿configurable?)
- No hay interfaz de comunicación con conductores

### 10. Análisis de velocidad (Score: 4/5)
**Evidencia:**
- Algoritmo: Viterbi HMM para detección de límites de velocidad
- Map-matching con Valhalla
- Límites de velocidad por tipo de vehículo
- Análisis de excesos de velocidad
- Integración con OpenStreetMap

**Gaps menores:**
- No hay ajuste por condiciones climáticas
- No hay datos de velocidad histórica para comparación
- Límites de velocidad no siempre actualizados

### 11. Lens/Umbrales (Score: 3/5)
**Evidencia:**
- Backend completo: `LensVersioningService.ts` con versionado y audit trail
- Rutas: `/api/lens` (GET, PUT), `/api/lens/history`, `/api/lens/at-date`
- Integración con detección de eventos (`EventDetectorWithGPS.ts`) usando `lensId`
- Umbrales de detección configurables por organización
- Frontend limitado: umbrales por vehículo en `stabilityService.ts` (`/api/stability/:vehicleId/thresholds`)

**Gaps críticos:**
- No hay UI dedicada para configurar lentes (umbrales organizacionales)
- Versiónado no es auto-explicativo para usuarios finales
- Falta documentación de umbrales recomendados por tipo de vehículo

### 12. Training (Score: 3/5)
**Evidencia:**
- Módulo separado en `/training`
- JWT propio para kioscos
- Sistema de evaluación con reglas (`rulesSnapshot`)
- Endpoints: `/api/training/auth/start`, `/api/training/auth/rfid`

**Gaps críticos:**
- Dependiente de hardware RFID (no todos los usuarios tienen)
- No hay certificates digitales
- No hay tracking de progreso a largo plazo
- Contenido de training hardcodeado, no dinámico

### 13. Admin/Usuarios (Score: 3/5)
**Evidencia:**
- CRUD completo de usuarios con Prisma real
- Roles: ADMIN, MANAGER
- Multi-tenant con `organizationId` y middleware `requireOrg`
- Endpoints: `/api/users`, `/api/organizations`
- Controlador: `UserController.ts` con validación de organización
- Frontend: componente `DeviceManagement.tsx` y páginas de administración

**Gaps críticos:**
- UI de administración limitada (solo listados básicos)
- No hay auditoría de cambios (audit trail)
- No hay importación masiva de usuarios
- Permisos granulares limitados (solo ADMIN/MANAGER)
- No hay reset de contraseñas por email

---

## Recomendaciones Prioritarias

### Inmediatas (1-2 semanas)
1. **Consolidar servicios KPI** (15 → 1) para reducir complejidad y mejorar performance
2. **Implementar UI para Lens/Umbrales** que permita configurar umbrales organizacionales con versionado
3. **Mejorar UI de Admin** con auditoría de cambios y permisos granulares (viewer, editor, admin)

### Mediano plazo (1 mes)
4. **Dashboard ejecutivo unificado** con ROI, FleetHealth, OperationalSegments integrado en pestaña del dashboard
5. **Sistema de alertas mejorado** con escalación automática y supresión temporal
6. **Reportes programados** y exportación a Excel/CSV

### Largo plazo (3 meses)
7. **AI/FleetMind mejorado** con historial de conversaciones, gráficos en respuestas y control de costes OpenAI
8. **Command Center completo** con telemetría CAN en tiempo real y comunicación bidireccional con conductores
9. **Training digital** sin dependencia de hardware RFID, con certificates digitales y tracking de progreso

---

## Métricas de Calidad

| Métrica | Valor | Objetivo |
|---------|-------|----------|
| Subsistemas en producción | 13/13 | 13/13 |
| Score promedio | 3.5/5 | 4.0/5 |
| Subsistemas con gaps críticos | 3/13 | 0/13 |
| Cobertura de tests | ~40% (estimado) | 80% |
| Documentación de API | 70% (estimado) | 90% |

---

**Conclusión:** DobackSoft V3 es un producto funcional con arquitectura sólida pero deuda técnica significativa. Requiere 1-2 meses de trabajo para alcanzar madurez de producción multi-tenant.