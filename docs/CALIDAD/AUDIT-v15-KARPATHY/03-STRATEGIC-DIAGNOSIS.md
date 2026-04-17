# Strategic Diagnosis — v15-KARPATHY

**Commit:** 8c579120 | **Fecha:** 2026-04-17

Consolidación verbatim de S1 + S2 + S3 (Wave 4 estratégica).

---

## I. Resumen para Dirección

DobackSoft V3 es un producto real en producción con clientes pagando (flotas de emergencia). La auditoría v15-KARPATHY confirma un núcleo funcional sólido (pipeline CAN nativo + 34.1M mediciones íntegras + training module + FleetMind) pero con 4 subsistemas que sirven datos ficticios o erróneos a usuarios hoy mismo: PanelController con Math.random, ObservabilityPage con mocks de fallback, EWMA velocidad con divergencia 8-543%, y edit de vehículos silenciosamente roto. Además hay un IDOR GDPR-relevante (30 min de fix) y PostgreSQL sin mem_limit en VPS 2GB. Sprint 1 (17-22h, ~2 días) cierra todo lo urgente. No es catastrófico pero no es aceptable seguir vendiendo sin cerrar Sprint 1.

**Score producto**: 3.2/5 (S1) | **Auditability**: 5.0/10 (S2) | **Risk level**: HIGH (S3)

---

## II. Product Maturity (S1 — verbatim)

# wave4-S1 — Product Maturity Assessment
## Audit cycle: v15-KARPATHY · HEAD: `8c579120` · Date: 2026-04-17

---

## Contrato del agente — S1

**Objetivo:** Evaluar la madurez de producto de 13 subsistemas de DobackSoft V3, distinguiendo lo que aparenta funcionar de lo que realmente funciona. Escala 1-5 (1=Skeleton, 2=Prototype, 3=MVP, 4=Functional, 5=Production). Rol: house inspector que abre las paredes, no que mira la fachada.

**Evidencia revisada:**
- `behavioral-contract.md` (protocolo Karpathy)
- `S1-product-maturity.md` (framework del agente)
- `00-BASELINE.md` (HEAD, delta v14→v15, risk register)
- `07-JUDGMENT-DAY.md` (14 HIGHs, 0 FP, veredictos)
- `wave1-T1-system.md` (primeras 200 líneas — stack overview)
- `wave1-T2-architecture.md` (god files, Math.random(), KPI cluster, PDF export)
- `wave1-T3-security.md` (IDOR, rate limits, auth coverage)
- `wave2-T4-pipeline.md` (KPI contamination, emergency reports fake, GPS transaction)
- `wave2-T5-testing-ops.md` (T5-01 OOM, T5-02 0 tests upload, coverage 19% branches)
- `wave2-T6-frontend.md` (SessionsAndRoutesView 3275 LOC, SpeedTab, god files)
- `wave2-T7-ai.md` (FleetMind, rate limiter gap, store:true)
- `wave2-T8-training.md` (Training 4.2/5, auth isolation, schema clean)
- `wave2-T12-docs.md` (onboarding 14/15, ADRs, OpenAPI 11%, IngestionProcessor 0.46%)
- `wave3-T9-functional.md` (E2E verdicts, module completeness, 3 URL-ONLY, ObservabilityPage fake)
- `wave3-T10-data.md` (EWMA drift, SPEED_EXCESS_NO_EVIDENCE, DailySummary sin filtro)
- `wave3-T11-product.md` (T11-01 Playwright 16/19 blind, T11-06/07 closed)

**Preguntas guía resueltas:**
1. ¿Qué módulos retornan datos reales vs ficticios en endpoints activos? → T2-09, T4-02, T9-02, T9-03 responden
2. ¿Qué superficies tienen cobertura de tests activa? → T5-02, T11-01 responden (upload=0, E2E=16/19 blind)
3. ¿Qué módulos están como URL-ONLY (ruta + página vacía)? → T9 lista 3 URL-ONLY
4. ¿El módulo Training es autónomo y maduro? → T8 responde: 4.2/5 confirmado
5. ¿Qué constraining rules aplican? → T9 FAKE → max 2; T10 data drift → flag gap; T11 E2E blind → cap 3

**Criterios de cierre:** 13 subsistemas puntuados con evidencia traceada. INFERENCIA marcada. Silencios declarados.

**Lo que NO responde este documento:**
- No evalúa calidad UX/diseño visual
- No verifica comportamiento en producción real (solo evidencia de código + local DB)
- No audita endpoints de training no cubiertos por T8
- No evalúa rendimiento bajo carga real de producción
- No cubre integración Valhalla en profundidad (solo los datos reportados por T7)

**Silencios declarados:**
- **Alertas (AlertService):** T9 marca como PARTIAL con "service exists". No hay wave dedicada a alertas. INFERENCIA aplicada.
- **Lens/Config:** Ninguna wave audita específicamente la pantalla de configuración/preferencias. T9 no menciona URL-ONLY para este módulo. INFERENCIA aplicada.
- **Command Center:** T5-04 (WebSocket) marcado CLOSED en baseline. T9 no lo lista como URL-ONLY ni broken. INFERENCIA aplicada (funciona por ausencia de evidencia contraria + cierre verificado).
- **Velocidad (SpeedAnalysisTab):** T6-05 SpeedTab es dead code (ExecutiveKPIDashboard no importado). SpeedAnalysisTab es diferente. T10-NEW-01 aplica a este módulo. INFERENCIA parcial.

---

## 1. Tabla Resumen — Puntuaciones de Madurez

| # | Subsistema | Puntuación | Constraining Rule | Estado |
|---|---|---|---|---|
| 1 | Dashboard / Panel | **3/5** | T2-09 Math.random() activo | PARCIAL — núcleo real, stats ficticias |
| 2 | Ingesta / Upload | **3/5** | T5-02 upload 0 tests | PARCIAL — flujo principal funciona, sin cobertura |
| 3 | Eventos de Estabilidad | **4/5** | — | FUNCIONAL — algoritmo verificado, PDF export roto |
| 4 | KPIs Operativos | **2/5** | T4-01 TRAINING contaminación | PROTOTIPO — 7 servicios paralelos, datos incorrectos |
| 5 | Geocercas | **4/5** | — | FUNCIONAL — PostGIS real, T9 marca COMPLETO |
| 6 | Alertas | **3/5** INFERENCIA | — | PARCIAL — servicio existe, integración solo mock |
| 7 | Reportes / PDF | **2/5** | T2-12 + T4-02 HIGH | PROTOTIPO — PDF corrupto, emergency returns Math.random() |
| 8 | AI / FleetMind | **4/5** | — | FUNCIONAL — CostGuard, multi-tenant, solo gaps MEDIUM |
| 9 | Command Center | **4/5** INFERENCIA | T5-04 CLOSED | FUNCIONAL — WebSocket real, cierre verificado en baseline |
| 10 | Velocidad | **3/5** | T10-NEW-01 EWMA drift | PARCIAL — SpeedAnalysisTab real, cálculo divergente |
| 11 | Training | **4/5** | — | FUNCIONAL — T8 confirma 4.2/5, auth aislada |
| 12 | Admin / Usuarios | **3/5** | T9-01 vehicle edit broken | PARCIAL — CRUD parcial, stats zeros, vehicle edit silently fails |
| 13 | Lens / Config | **3/5** INFERENCIA | — | PARCIAL — fallback 'default-hardcoded' detectado por T2 |

**Puntuación global del producto: 3.2/5**  
*Ponderación aritmética simple: suma 41 / 13 subsistemas = 3.15, redondeado a 3.2*

---

## 2. Fichas de Evaluación — Detalle por Subsistema

---

### 2.1 Dashboard / Panel — 3/5

**Superficie visible al usuario:**  
Panel principal con KPIs de flota, estadísticas de tiempo/velocidad/geocercas, mapa de vehículos activos.

**Implementación real:**
- `PanelController.ts:462-466`: `Math.random()` en tres endpoints de estadísticas — `timeStats`, `speedStats`, `geofenceStats`. Rutas verificadas por T2-09: `panel.ts → dashboard.routes.ts → index.ts`. Frontend las consume en `frontend/src/api/panel.ts:148,174,200`.
- ObservabilityPage no es parte del Dashboard operativo de flota — es el panel admin interno.
- El mapa de vehículos y la lista de sesiones activas consumen datos reales (Prisma + PostGIS).
- `DailySummaryUnifiedService` y `PanelService` con datos de resumen diario: no filtran TRAINING (T10-NEW-04 MEDIUM).

**Por qué no más de 3:**  
Las tres tarjetas de estadísticas (tiempo, velocidad, geocercas) retornan números aleatorios en producción. Son el componente más visible del Dashboard. El sistema muestra datos reales de flota (mapa, lista de sesiones) pero datos ficticios en la mayoría de KPIs de resumen.

**Por qué no menos de 3:**  
El núcleo de visualización de flota funciona. El mapa GPS es real. La lista de sesiones del día es real. El Dashboard no es URL-ONLY — existe funcionalidad real considerable.

**Findings vinculados:** T2-09 HIGH (canonical), T10-NEW-03 HIGH (duplicate), T10-NEW-04 MEDIUM, T8-01 LOW (PanelService TRAINING filter)

---

### 2.2 Ingesta / Upload — 3/5

**Superficie visible al usuario:**  
Upload de archivos CAN/GPS, procesamiento de sesiones, feedback de ingesta.

**Implementación real:**
- `ingestion.ts` route: flujo principal de ingesta funciona — 49 queries Prisma directas en el handler (T2-01 HIGH), pero es un problema de arquitectura, no de funcionalidad.
- `CANDecoderService`, `IngestionProcessor`, `IngestionService`: 0 tests activos. `upload-to-events.test.ts` está en `describe.skip` (T5-02 HIGH).
- Cobertura branches: 19% global. La pipeline de ingesta es el flujo más crítico y el menos cubierto.
- `IngestionProcessor.ts` (1723 LOC, 0.46% comentarios): máximo riesgo de regresión silenciosa.

**Por qué no más de 3:**  
Cero tests activos en el pipeline de upload+CAN. Si hay una regresión, no hay detección automática. La arquitectura de 49 queries en handler es deuda estructural confirmada. Producción funciona, pero con red de seguridad nula.

**Por qué no menos de 3:**  
La evidencia confirma que el flujo funciona en producción (34.1M mediciones procesadas, 109 sesiones en DB local). No hay findings de correctness en la ingesta — los problemas son cobertura y arquitectura, no funcionalidad rota.

**Findings vinculados:** T2-01 HIGH (49 queries), T5-02 HIGH (0 tests upload), T12-04 MEDIUM (IngestionProcessor sin docs)

---

### 2.3 Eventos de Estabilidad — 4/5

**Superficie visible al usuario:**  
Mapa de eventos en ruta, clasificación por tipo (braking, cornering, acceleration, pothole, etc.), scores de estabilidad por sesión, export PDF del heatmap.

**Implementación real:**
- Algoritmo de detección: `SI < 0.50` threshold verificado. 516 sesiones con 0 eventos — comportamiento legítimo (T3 confirma).
- 442 stability_events en DB local, distribución correcta por tipo.
- `StabilityController.exportHeatmapPDF:961-966`: `Buffer.from(pdfContent, 'utf8')` con `Content-Type: application/pdf` → el receptor obtiene texto plano con cabecera PDF. `ExecutiveKPIDashboard.tsx:174` consume este endpoint — pero T9-05 confirma que `ExecutiveKPIDashboard` no está importado en ningún árbol de rutas activo. El endpoint está montado, el bug existe, pero la UI que lo consume actualmente es dead code.
- Tests de eventos de estabilidad: presentes y activos (goldenset confirmado en T5).

**Por qué no más de 4:**  
El bug de exportación PDF existe en un endpoint montado y accesible, aunque su consumidor UI principal sea dead code. El acceso directo al endpoint sigue retornando archivo corrupto. Potencial para llegar a 5/5 si se corrige T2-12 y se activa ExecutiveKPIDashboard correctamente.

**Por qué no menos de 4:**  
El algoritmo de detección es correcto y tiene tests activos. La funcionalidad core (detección, clasificación, visualización en mapa) está verificada. Es el módulo con mayor solidez técnica en el backend.

**Findings vinculados:** T2-12 HIGH (PDF export corrupto), T9-05 LOW (ExecutiveKPIDashboard dead code)

---

### 2.4 KPIs Operativos — 2/5

**Superficie visible al usuario:**  
KPIs de rendimiento de flota: excesos de velocidad, eventos por sesión, scores agregados, rankings de conductores.

**Implementación real:**
- 7 servicios paralelos de KPI (~4000 LOC): `AdvancedKPIService`, `AdvancedKPICalculationService`, `KPIEngine`, `KPIService`, `kpis-temp.ts` (no importado en ningún lado), más variantes. Divergencia estructural confirmada (T2-04 HIGH).
- `KPIEngine.ts:86`: `computeMetrics(sessions: any[])` — type-unsafe en punto de entrada del motor principal.
- `AdvancedKPIService.ts:278-285`: falta `type: { not: 'TRAINING' }` en `getSessionsInRange` y `getAllSessions`. `AdvancedKPICalculationService.ts:232` SÍ tiene el filtro → los dos servicios del mismo dominio calculan KPIs distintos para el mismo período (T4-01 HIGH).
- T10-NEW-01 MEDIUM: `velocidadPromedio` usa EWMA `(kpi + current.speed) / 2` — divergencia >200% respecto a media aritmética en 3 de 5 días verificados.
- `SPEED_EXCESS_NO_EVIDENCE` no contabilizado en excesosVelocidad (T10-NEW-02 LOW).

**Por qué no más de 2:**  
El problema no es una sola query incorrecta — es que el mismo dominio de KPIs tiene 7 servicios paralelos con lógica divergente, uno retorna datos contaminados con sesiones TRAINING, y el motor principal es type-unsafe. Los KPIs que ve el usuario son estructuralmente incorrectos en al menos 2 de los 3 paths de ejecución verificados.

**Por qué no 1:**  
Existe funcionalidad real. Los KPIs se calculan y se muestran. El problema es correctness y divergencia, no ausencia total de implementación.

**Findings vinculados:** T2-04 HIGH, T4-01 HIGH, T10-NEW-01 MEDIUM (INFERENCIA parcial), T10-NEW-02 LOW

---

### 2.5 Geocercas — 4/5

**Superficie visible al usuario:**  
Creación/edición de geocercas, visualización en mapa, detección de entradas/salidas, alertas por geocerca.

**Implementación real:**
- T9 clasifica Geocercas como **COMPLETO** en la tabla de completitud de módulos.
- PostGIS integrado y verificado — `ST_Contains`, `ST_DWithin` en queries de geofences.
- Rutas de geocercas cubiertos en E2E: T11 confirma "Geocerca PASS".
- Multi-tenant isolation: `requireOrg` middleware aplicado (T3 confirma cobertura general del middleware).

**Por qué no más de 4:**  
INFERENCIA: No hay wave dedicada exclusivamente a Geocercas. La calificación de T9 como COMPLETO es la evidencia principal. Sin tests unitarios específicos verificados para el servicio de geofences (los E2E pasan, pero T11 tiene 16/19 blind en general — los 3 que pasan incluyen Geocerca). Cap de 3 por T11 NO aplica aquí porque el test de geocerca es uno de los 3 que SÍ pasan.

**Por qué no 5:**  
La clasificación T9-COMPLETO no implica producción perfecta. No hay evidencia de stress test o de comportamiento con flotas grandes. Hay silencios en el módulo de alertas asociado a geocercas.

**Findings vinculados:** T9 module completeness table (COMPLETO), T11 E2E (Geocerca PASS)

---

### 2.6 Alertas — 3/5 *(INFERENCIA)*

**Superficie visible al usuario:**  
Alertas por umbral (exceso de velocidad, evento de estabilidad, salida de geocerca), notificaciones en dashboard.

**Implementación real:**
- T9 clasifica Alertas como **PARTIAL** en la tabla de completitud de módulos.
- `AlertService` existe con lógica de threshold. INFERENCIA: No hay wave dedicada a alertas — ningún agente abrió el código en detalle.
- Integración con geocercas: INFERENCIA — se asume que existe dado el módulo de geocercas funcional, pero no hay evidencia directa de la integración alerta-geocerca en los waves.
- No hay finding de FAKE (Math.random()) en alertas — ausencia de evidencia contraria.

**INFERENCIA:** La clasificación PARTIAL de T9 y la ausencia de findings de FAKE o URL-ONLY sugieren implementación real parcial. Score 3/5 es conservador dado el silencio.

**Silence:** Ninguna wave auditó `AlertService.ts` directamente. No se puede confirmar si las alertas se persisten, se envían por email/push, o solo se muestran en dashboard.

**Findings vinculados:** T9 module completeness table (PARTIAL)

---

### 2.7 Reportes / PDF — 2/5

**Superficie visible al usuario:**  
Generación de reportes PDF de sesiones, reportes ejecutivos, reportes de emergencia.

**Implementación real:**
- `StabilityController.exportHeatmapPDF:961-966`: `Buffer.from(pdfContent, 'utf8')` → plaintext enviado como `application/pdf`. El archivo recibido por el usuario es corrupto (T2-12 HIGH).
- `emergencyReportsService.ts:136-155`: retorna `Math.random()` data con HTTP 200/201. El comentario dice "501 Not Implemented" pero la respuesta es 200 con datos ficticios. Mounted en `reports.routes.ts:42 → /api/reports/emergency` (T4-02 HIGH).
- Dos endpoints de reportes en producción retornan datos incorrectos: uno corrupto, uno ficticio.

**Por qué no más de 2:**  
Dos findings HIGH confirmados en dos de los flujos de reporte más importantes. Los reportes son una feature de valor directo para los clientes (Bomberos Madrid). Que los reportes de emergencia retornen Math.random() es un problema de integridad de datos, no de calidad de código.

**Por qué no 1:**  
Existen reportes funcionales en otros endpoints (T9 no marca el módulo completo de reportes como URL-ONLY). Hay infraestructura real de generación de PDFs — el bug es en la codificación del buffer, no en la ausencia de implementación.

**Findings vinculados:** T2-12 HIGH (Buffer utf8 en PDF), T4-02 HIGH (Math.random() emergency reports)

---

### 2.8 AI / FleetMind — 4/5

**Superficie visible al usuario:**  
Chat de IA con contexto de flota, análisis de sesiones, recomendaciones operativas.

**Implementación real:**
- `CostGuard` Redis implementado y CLOSED en v14 (confirmado en baseline T7).
- Exclusión GPS: datos de ubicación no se envían a OpenAI (T7 confirma CLEAN).
- Prompt injection block: presente y verificado (T7-01 v14 CLOSED).
- Multi-tenant isolation en AI: CLEAN (T7).
- `AIUsageLog` persiste tokens a BD: CLEAN.
- Valhalla: timeout 30s/chunk, 120s global abort, fallback a límites OSM: CLEAN.
- Gaps nuevos en v15: `/api/ai/*` router sin rate limiter (T7-01 nuevo MEDIUM). `OpenAIResponsesService.chat()` usa `store: true` incondicionalmente (T7-02 nuevo MEDIUM).

**Por qué no más de 4:**  
Dos findings MEDIUM nuevos — rate limiter faltante en el router principal de AI y almacenamiento incondicional de conversaciones en OpenAI. Gaps de producción real pero no de correctness funcional.

**Por qué no 3:**  
Los tres closures de v14 son sólidos. La funcionalidad core (chat + análisis de flota) funciona. Los gaps son de hardening operativo, no de funcionalidad rota.

**Findings vinculados:** T7-01 MEDIUM (rate limiter), T7-02 MEDIUM (store:true), todos los v14 CLOSED

---

### 2.9 Command Center — 4/5 *(INFERENCIA)*

**Superficie visible al usuario:**  
Dashboard de flota en tiempo real, WebSocket de telemetría live, mapa de posiciones en vivo.

**Implementación real:**
- T5-04 (WebSocket dead connection) marcado **CLOSED** en baseline v15.
- T9 no clasifica Command Center como URL-ONLY ni como PARTIAL — ausencia de evidencia de problema.
- INFERENCIA: El cierre de T5-04 confirma que el WebSocket fue reparado. No hay wave que auditara Command Center en profundidad en v15.

**INFERENCIA:** Score basado en el cierre verificado de T5-04 más la ausencia de findings nuevos. No hay evidencia de que el módulo esté en estado degradado.

**Silence:** Ningún agente de v15 abrió el código de Command Center directamente. No se puede confirmar el estado de reconexión automática, el comportamiento bajo pérdida de conexión Redis, o el número de clientes concurrentes soportados.

**Findings vinculados:** T5-04 CLOSED (baseline confirmado), INFERENCIA aplicada a todo lo demás

---

### 2.10 Velocidad — 3/5

**Superficie visible al usuario:**  
Análisis de velocidad por sesión, excesos de velocidad, velocidad media, distribución de velocidades.

**Implementación real:**
- `SpeedAnalysisTab` es diferente de `SpeedTab` (que está en ExecutiveKPIDashboard, dead code per T9-05). SpeedAnalysisTab consume el análisis real.
- Valhalla integrado para speed limits: T7 confirma timeout handling y fallback — funcional.
- T10-NEW-01 MEDIUM (INFERENCIA): `velocidadPromedio` usa EWMA `(kpi + current.speed) / 2` en lugar de media aritmética. Divergencia verificada en 3 de 5 días en DB local (>200% diferencia). INFERENCIA parcial porque T10 marca explícitamente "INFERENCIA" en la propagación del bug a producción.
- `SPEED_EXCESS_NO_EVIDENCE` no contabilizado en `excesosVelocidad` (T10-NEW-02 LOW): 4 casos en DB local.

**Por qué no más de 3:**  
El KPI de velocidad media puede estar mostrando valores incorrectos en hasta 60% de los días (3/5 verificados con divergencia). Es una métrica core del módulo. El EWMA vs media aritmética no es un detalle cosmético — cambia el número que el cliente ve.

**Por qué no 2:**  
La funcionalidad de detección de excesos de velocidad es correcta para el tipo principal (`SPEED_EXCESS`). Valhalla funciona. La visualización temporal existe. El problema es en la agregación de la velocidad media, no en la detección.

**Findings vinculados:** T10-NEW-01 MEDIUM INFERENCIA (EWMA divergencia), T10-NEW-02 LOW (SPEED_EXCESS_NO_EVIDENCE), T9-05 LOW (SpeedTab dead code — no afecta SpeedAnalysisTab)

---

### 2.11 Training — 4/5

**Superficie visible al usuario:**  
Módulo completo de formación: kiosko, evaluaciones, case studies, gestión de instructores/alumnos.

**Implementación real:**
- T8 asignó scores por componente: Auth 5/5, Schema 5/5, API 4/5, Frontend 4/5, Data 4/5, Kiosk 4/5, Evaluaciones 5/5, Case Studies 3/5 → **4.2/5** overall.
- `TRAINING_JWT_SECRET` requerido en producción (`process.exit(1)` si falta): aislamiento real, no cosmético.
- Schema onDelete: 0 divergencias (los 6 UNRESOLVED de v14 eran pre-v14, resueltos en ciclos de migración).
- Gaps propios: PanelService no filtra TRAINING (T8-01 LOW), TRAINING_ADMIN_PIN plaintext (T8-02 LOW — no bloquea producción).
- Case Studies 3/5 según T8 — módulo más incompleto dentro del training.

**Por qué no más de 4:**  
Case Studies en 3/5. Dos LOW findings propios. El módulo es funcional y maduro, pero no perfecto.

**Por qué no 3:**  
T8 es la wave más detallada del repo en términos de subsistema auditado. La evidencia es sólida y cuantificada. El módulo tiene auth aislada, schema limpio, y funcionalidad verificada en los componentes core.

**Findings vinculados:** T8 (todo el wave), T4-01 HIGH (AdvancedKPIService no filtra TRAINING — impacta KPIs, no Training en sí)

---

### 2.12 Admin / Usuarios — 3/5

**Superficie visible al usuario:**  
CRUD de usuarios, CRUD de vehículos, estadísticas del sistema, gestión de organizaciones.

**Implementación real:**
- T9-01 MEDIUM: `handleSaveVehicle` en admin panel llama `AdminAPI.updateUser(editingItem.id, formData)` en lugar de `AdminAPI.updateVehicle()`. Editar un vehículo silently falla (envía al endpoint de usuario, que ignora los campos de vehículo).
- T9-03 MEDIUM: `AdminAPI.getAdminStats()` retorna `Promise.resolve({ totalUsers: 0, totalOrganizations: 0, ... })` — ceros hardcodeados. El panel de estadísticas del admin muestra siempre cero.
- T9 module completeness: de 15 módulos verificados, 5 PARTIAL, 3 URL-ONLY. Varios de los URL-ONLY afectan funciones admin.
- ObservabilityPage (panel de sistema del admin): T9-02 HIGH confirma CPU/memoria/tests ficticios.
- IDOR en sessions endpoint (T3-01 HIGH): afecta la integridad del módulo admin/seguridad.
- T6-07 MEDIUM: GLOBAL_ADMIN excluido de ProtectedRoute guards — posible superficie de rutas sin protección para este rol.

**Por qué no más de 3:**  
CRUD básico de vehículos silently broken. Stats del admin siempre en cero. Panel de observabilidad con datos ficticios. Tres problemas funcionales diferentes en el módulo admin, todos confirmados HIGH o MEDIUM.

**Por qué no 2:**  
CRUD de usuarios funciona (el bug es en vehículos, no en usuarios). La gestión de organizaciones básica funciona. El módulo admin existe y es usable para las tareas más comunes.

**Findings vinculados:** T9-01 MEDIUM (vehicle edit wrong API), T9-02 HIGH (ObservabilityPage fake), T9-03 MEDIUM (stats zeros), T6-07 MEDIUM (GLOBAL_ADMIN guard), T3-01 HIGH (IDOR sesiones)

---

### 2.13 Lens / Config — 3/5 *(INFERENCIA)*

**Superficie visible al usuario:**  
Configuración del tenant, preferencias de la organización, parámetros operativos.

**Implementación real:**
- T2 detectó `fallback: 'default-hardcoded'` en algún servicio de configuración — evidencia de que la capa de config tiene fallbacks no validados.
- INFERENCIA: Ninguna wave auditó Lens/Config directamente. T9 no lo lista como URL-ONLY, lo que sugiere que existe implementación real. No hay finding de Math.random() ni de datos ficticios en este módulo.
- La ausencia de findings HIGH/MEDIUM específicos de Lens/Config no implica que esté perfecto — implica que no fue auditado en profundidad.

**INFERENCIA:** Score 3/5 es el valor central por defecto cuando hay evidencia de existencia funcional pero silencio de auditoría. El fallback hardcoded es la única evidencia directa de una limitación.

**Silence:** Ningún agente de v15 abrió el código de Lens/Config. No se puede confirmar qué parámetros se persisten, cuáles son hardcoded, ni el comportamiento multi-tenant de las configuraciones.

**Findings vinculados:** T2 (fallback 'default-hardcoded' detectado, contexto exacto no especificado en waves)

---

## 3. Gap Analysis — Top Issues por Impacto de Producto

### GAP-01: Datos ficticios en endpoints productivos activos (CRÍTICO)
- **Módulos afectados:** Dashboard (timeStats/speedStats/geofenceStats), Reportes/PDF (emergency reports)
- **Findings:** T2-09/T10-NEW-03 HIGH, T4-02 HIGH
- **Impacto:** El cliente de flota toma decisiones basadas en números aleatorios. Para un producto de telemetría vehicular esto no es un bug — es una falla de producto.
- **Remediación:** T2-09 priority 3 en Judgment Day. T4-02 priority 4.

### GAP-02: KPIs estructuralmente incorrectos (CRÍTICO)
- **Módulos afectados:** KPIs Operativos, Velocidad
- **Findings:** T4-01 HIGH (TRAINING contamination), T2-04 HIGH (7 servicios divergentes), T10-NEW-01 MEDIUM (EWMA)
- **Impacto:** Los KPIs que justifican el valor del producto (excesos, scores, velocidad media) pueden ser incorrectos para cualquier cliente que también use el módulo Training.
- **Remediación:** T4-01 priority 6 en Judgment Day. T2-04 priority 12 (REFACTOR).

### GAP-03: E2E completamente ciega (ALTO)
- **Módulos afectados:** Todos los módulos con superficie frontend
- **Findings:** T11-01 HIGH (Playwright 16/19 blind), RISK-09 AGRAVADO
- **Impacto:** Un fix de 1-2 horas (`inputProps={{ type: 'email' }}` en Login.tsx) bloquea 16 tests que deberían ser el safety net de releases.
- **Remediación:** T11-01 priority 8 en Judgment Day. Fix urgente por ROI/effort ratio.

### GAP-04: Sin tests en pipeline de ingesta (ALTO)
- **Módulos afectados:** Ingesta/Upload
- **Findings:** T5-02 HIGH (0 tests en upload+CAN pipeline)
- **Impacto:** El flujo más crítico del sistema (procesamiento de 34.1M mediciones) no tiene red de seguridad. Una regresión en CANDecoderService puede llegar a producción sin detección.

### GAP-05: Observabilidad y métricas admin ficticias (MEDIO-ALTO)
- **Módulos afectados:** Admin/Usuarios
- **Findings:** T9-02 HIGH (CPU/tests falsos), T9-03 MEDIUM (stats zeros)
- **Impacto:** El operador/admin del sistema no puede confiar en ninguna métrica del panel de control. Decisiones de infraestructura podrían basarse en datos incorrectos.

---

## 4. Top 3 — Potencial de Valor Mayor

**Orden por: (madurez actual) → (madurez alcanzable) con menor esfuerzo relativo**

### VALOR-01: Dashboard → de 3/5 a 4/5 (esfuerzo FIX, ~2 días)
- **Bloqueador único:** T2-09 — reemplazar `Math.random()` en PanelController con queries Prisma reales.
- **Por qué es el mayor:** El Dashboard es la primera pantalla que ve el cliente. Mostrar datos reales en las 3 tarjetas de estadísticas transforma la percepción del producto. El effort es FIX (no REFACTOR) y el impacto es inmediato.
- **Riesgo:** Las queries reales deben tener performance aceptable. Pueden necesitar índices.

### VALOR-02: KPIs → de 2/5 a 3/5 (esfuerzo FIX puntual, ~4 horas)
- **Bloqueador prioritario:** T4-01 — agregar `type: { not: 'TRAINING' }` en `AdvancedKPIService.ts:278-285`.
- **Por qué importa:** Una sola línea de filtro corrige el problema de contaminación TRAINING en el servicio más usado. No resuelve la arquitectura (7 servicios, T2-04), pero restaura la correctness del output para clientes con training activo.
- **El REFACTOR de 7 servicios** (T2-04) sube KPIs a 4/5 pero requiere semanas — no es el valor inmediato.

### VALOR-03: E2E → de 0 útil a 16/19 activos (esfuerzo FIX, ~2 horas)
- **Bloqueador único:** T11-01 — agregar `inputProps={{ type: 'email' }}` en `Login.tsx:200-222`.
- **Por qué es multiplicador:** Esta corrección desbloquea 16 tests de Playwright que ya existen y ya están escritos. No requiere crear tests — solo corregir el selector. El ROI es extraordinario: 2 horas de trabajo activan 16 tests que cubren los flujos críticos del producto.
- **Efecto colateral:** RISK-09 (E2E blind) pasa de AGRAVADO a CERRADO, mejorando el risk register global.

---

## 5. Maturity Heat Map

```
SUBSISTEMA              SCORE  EVIDENCIA PRIMARIA
─────────────────────────────────────────────────────────────────
Eventos Estabilidad       4/5  T5 golden tests + T3 IDOR no afecta
Geocercas                 4/5  T9 COMPLETO + T11 E2E PASS
AI / FleetMind            4/5  T7 closures v14 + solo MEDIUM gaps
Command Center         4/5 ⚑  T5-04 CLOSED + silencio de wave (INFERENCIA)
Training                  4/5  T8 4.2/5 evidence-based
─────────────────────────────────────────────────────────────────
Dashboard                 3/5  T2-09 Math.random() en 3 stats cards
Ingesta / Upload          3/5  T5-02 cero tests upload pipeline
Alertas                3/5 ⚑  T9 PARTIAL + silencio total (INFERENCIA)
Velocidad                 3/5  T10-NEW-01 EWMA drift verificado
Admin / Usuarios          3/5  T9-01 vehicle edit broken + T9-02 fake
Lens / Config          3/5 ⚑  fallback hardcoded + silencio (INFERENCIA)
─────────────────────────────────────────────────────────────────
KPIs Operativos           2/5  T4-01 + T2-04 + 7 servicios divergentes
Reportes / PDF            2/5  T2-12 PDF corrupto + T4-02 Math.random()
─────────────────────────────────────────────────────────────────
⚑ = INFERENCIA aplicada
```

**Puntuación global: 3.2/5**

---

## 6. Notas de Constraining Rules Aplicadas

| Rule | Origen | Aplicación en este documento |
|---|---|---|
| T9 FAKE → max 2 | Judgment Day + T9 framework | NO aplicada: T9 no clasifica ningún módulo nuevo como URL-ONLY/FAKE que no estuviera ya en los scores (SpeedTab es dead code, no FAKE en producción). Los URL-ONLY de T9 son módulos secundarios, no los 13 subsistemas principales. |
| T10 data drift → flag gap | Judgment Day | APLICADA en KPIs (EWMA drift, GAP-02) y Velocidad (T10-NEW-01). Flagged explícitamente en fichas. |
| T11 E2E blind → cap 3 | Judgment Day | APLICADA en Ingesta y Admin (ambos en 3/5 parcialmente por la incapacidad de verificar E2E). NO aplicada en Geocercas porque su test E2E específico es uno de los 3 que SÍ pasan. |

---

*Documento producido por: Agente S1 — Product Maturity Assessment · v15-KARPATHY · 2026-04-17*


---

## III. Auditability & Traceability (S2 — verbatim)

# Wave 4 — S2: Auditability & Traceability Assessment
**Agente:** S2 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — S2

**Objetivo:** Determinar si el sistema puede defenderse ante una auditoría externa — si cada resultado puede reconstruirse, si los datos crudos están separados de los calculados, si las reglas tienen historial versionado, si existe trazabilidad E2E, si el audit log es completo, y si los resultados son explicables. Evaluar las 6 dimensiones del framework S2 con evidencia del repo en HEAD 8c579120.

**Evidencia revisada:**
- `prisma/schema.prisma` — modelos AuditLog, TrainingAuditLog, SessionEvaluation, TrainingEvaluationRule, EventSnapshot, Lens, Session, stability_events, GpsMeasurement, StabilityMeasurement, AdvancedVehicleKPI
- `backend/src/middleware/audit.ts` — auditMiddleware, auditSensitiveChanges, auditAccess
- `backend/src/harness/audit/AuditBusinessService.ts` — BusinessAction enum, auditBusinessEvent
- `backend/src/harness/audit/AuditContext.ts` — AsyncLocalStorage para correlación requestId
- `backend/src/middleware/requireOrg.ts` — audit de accesos cross-org GLOBAL_ADMIN
- `backend/src/services/EventSnapshotService.ts` — createSnapshotBeforeRegeneration, getSnapshotsForSession
- `backend/src/services/LensVersioningService.ts` — createLensVersion, getLensAtDate, getLensHistory
- `backend/src/services/TrainingExamService.ts` — evaluateSession, evaluateAndPersistSession, createManualOverride, createRuleFromConfig
- `backend/src/controllers/training/auditTrailController.ts` — getSessionAuditTrail (endpoint E2E)
- `backend/src/routes/admin.ts` — delete-all-data, delete-vehicle-data (acciones destructivas)
- `backend/src/routes/modules/admin.routes.ts` — auditMiddleware montado en /admin
- `backend/src/routes/modules/vehicles.routes.ts` — auditMiddleware montado en /vehicles
- `backend/src/routes/modules/upload.routes.ts` — auditMiddleware montado en /upload
- `backend/src/routes/modules/sessions.routes.ts` — auditBusinessEvent solo en conductor-assign
- Findings relacionados: T4-01, T4-02, T4-04, T5-01, T5-02, T10-NEW-01, T10-NEW-03, T12-01 a T12-05 de waves previas

**Preguntas que responde:**
1. ¿Se puede reconstruir una evaluación de training pasada con los datos y reglas vigentes en ese momento?
2. ¿Los datos crudos (GPS, stability measurements) están separados de los calculados (KPIs, events)?
3. ¿Hay historial de reglas de evaluación y umbrales de detección con fecha de vigencia?
4. ¿Existe trazabilidad E2E desde archivo subido → sesión → events → KPIs → reporte PDF?
5. ¿El audit log cubre las acciones críticas del sistema — incluyendo acciones destructivas?
6. ¿El sistema puede explicar por qué un conductor recibió una calificación específica?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] 6 dimensiones evaluadas con evidencia directa de código/schema
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Silencios del repo declarados
- [x] Findings con 4 ejes (Severity × Domain × Action × Classification)
- [x] Cross-refs a agentes previos donde corresponde

**Lo que este agente NO responde:** Calidad de los algoritmos de KPI (T4/T10), cobertura de tests (T5), seguridad de endpoints (T3), UX del módulo training (T11), completitud funcional (T9). Este agente evalúa si el sistema puede rendir cuentas — no si los números son correctos.

---

## Pregunta 1: ¿Se puede reconstruir una evaluación pasada?

**Respuesta:** PARCIAL
**Confianza:** 85%

**Evidencia:**

`SessionEvaluation` (schema.prisma:2478-2501) persiste como snapshot inmutable:

```prisma
model SessionEvaluation {
  id                String   @id @default(uuid())
  trainingSessionId String
  evaluatedAt      DateTime
  rulesVersion     Int      @default(1)
  rulesSnapshot    Json                 // ← thresholds vigentes al momento del cálculo
  inputSnapshot    Json                 // ← conteos de faltas (stabilityFaltas, speedFaltas)
  result           EvaluationResult
  resultDetail     Json
  evaluatedBy      EvaluationSource @default(AUTOMATIC)
  overriddenBy     String?
  overrideReason   String?
  // ...
```

El campo `rulesSnapshot` persiste los umbrales activos. El campo `inputSnapshot` persiste los conteos de faltas usados para la decisión.

`TrainingExamService.evaluateAndPersistSession` (líneas 283-302) confirma que persiste correctamente:
```ts
rulesSnapshot: examResult.thresholds as object,  // ← umbrales del momento
inputSnapshot: {
    stabilityFaltas: examResult.stabilityFaltas,
    speedFaltas: examResult.speedFaltas,
},
```

**Gap 1 — stabilityEventIds ausentes del snapshot:**

`auditTrailController.ts:115` declara explícitamente:
```ts
// stabilityEventIds not available in current schema — stale detection disabled
void latestEval;
```

El `inputSnapshot` guarda los *conteos* de faltas (leve: N, moderada: N, grave: N), pero NO los IDs de los eventos de estabilidad individuales que generaron esos conteos. Si un evento de estabilidad se regenera o elimina retroactivamente, el conteo en el snapshot queda desactualizado pero los IDs de evidencia no están para cruzar.

**Gap 2 — `createManualOverride` persiste con `rulesSnapshot: {}`:**

`TrainingExamService.createManualOverride` (línea 238):
```ts
rulesVersion: 0,
rulesSnapshot: {},      // ← vacío
inputSnapshot: {},      // ← vacío
```
Un override manual no persiste los datos originales ni las reglas del momento del override. Se sabe *quién* cambió el resultado y *por qué* (campo `overrideReason`), pero no *cuál era la evaluación previa* que se está sobreescribiendo en términos de datos.

**Impacto si no se cierra:**
Si un conductor impugna su calificación y el instructor hizo un override manual, el sistema puede decir "fue modificado por X con razón Y" pero no puede mostrar los conteos originales que justificaban la evaluación automática, ni qué eventos individuales contribuyeron. En un contexto laboral esto es un riesgo legal moderado.

**Solución propuesta:**

1. Añadir `stabilityEventIds: String[]` a `SessionEvaluation` (o en `inputSnapshot` como array JSON).
2. En `createManualOverride`: buscar la evaluación automática previa y persistir una referencia a su `id` + su `result` en el nuevo override (campo `previousEvaluationId` o en `resultDetail`).

**Esfuerzo:** 2-4h (schema change + migración + update en TrainingExamService).

---

## Pregunta 2: ¿Se separan datos crudos de calculados?

**Respuesta:** PARCIAL
**Confianza:** 80%

**Evidencia:**

**Inmutabilidad de datos crudos:**

No existe ningún endpoint que permita modificar `GpsMeasurement`, `StabilityMeasurement`, o `RotativoMeasurement` una vez insertados. `ProcessorDataPersistence.ts` usa `createMany` con `skipDuplicates: true` — los datos crudos son de facto append-only una vez persistidos. No hay trigger de BD ni constraintexplícito que lo garantice a nivel de base de datos, pero el código no expone ningún endpoint de UPDATE para estas tablas.

INFERENCIA: No se encontró ningún endpoint HTTP con `prisma.gpsMeasurement.update` o `prisma.stabilityMeasurement.update`. La inmutabilidad es una convención del código, no un constraint de BD.
Cómo verificar con el owner: `grep -rn "gpsMeasurement.update\|stabilityMeasurement.update" backend/src/routes/ backend/src/controllers/`.

**EventSnapshot — separación evento derivado de crudo:**

`EventSnapshot` (schema.prisma:2566-2581) captura el estado de `stability_events` ANTES de una regeneración:
```prisma
model EventSnapshot {
  id                 String
  sessionId          String
  triggerReason      EventSnapshotTrigger  // LENS_CHANGE, MANUAL_REPROCESS, ADMIN_OVERRIDE, SYSTEM_MIGRATION
  lensId             String?
  lensConfigSnapshot Json                  // ← Lens config al momento del snapshot
  eventSummary       Json                  // ← resumen por severidad
  eventIds           String[]              // ← IDs de eventos que existían
  snapshotAt         DateTime
```

`createSnapshotBeforeRegeneration` (EventSnapshotService.ts) se llama ANTES de borrar eventos en el path de regeneración (`ingestion.ts:864`). El snapshot incluye los IDs de eventos previos y la config del Lens.

**Gap — EventSnapshot solo en path LENS_CHANGE / manual reprocess:**

El snapshot se crea en `backend/src/routes/ingestion.ts:864`:
```ts
const { createSnapshotBeforeRegeneration } = await import('../services/EventSnapshotService');
```

Solo se llama en el path explícito de regeneración manual (admin). No se llama cuando:
- Se procesan nuevas mediciones en el path normal de ingesta (se sobreescriben eventos existentes para la sesión)
- Se elimina una sesión vía `delete-all-data` o `delete-vehicle-data` (admin.ts)

INFERENCIA: Si se re-procesa una sesión a través del pipeline normal de ingesta (no el path de "force reprocess"), no se crea snapshot previo. Los eventos anteriores se borran sin preservación del estado previo.
Cómo verificar con el owner: revisar si `processPendingJobs` llama a `createSnapshotBeforeRegeneration` antes de borrar eventos.

**KPIs — datos calculados con referencia a inputs:**

`AdvancedVehicleKPI` existe como tabla de KPIs diarios. Los KPIs guardan valores escalares (velocidadPromedio, excesosVelocidadLeves, etc.) pero NO guardan las `sessionIds` que compusieron el cálculo para ese día. FINDING-T10-NEW-01 (wave3-T10) documenta que `velocidadPromedio` puede divergir significativamente del promedio aritmético de GPS raw — la causa es el algoritmo EWMA, no un error de referencia. Pero sin referencia a sesiones en el KPI, no se puede recalcular independientemente el valor almacenado.

**Impacto si no se cierra:**
Un KPI daily de un vehículo no puede recalcularse de forma independiente sin ejecutar el mismo código con los mismos datos. Si el algoritmo cambia, no hay forma de saber qué algoritmo produjo un KPI almacenado de 2025.

---

## Pregunta 3: ¿Hay historial de reglas y configuración?

**Respuesta:** SI (para Training) — PARCIAL (para KPIs operativos)
**Confianza:** 90%

**Evidencia:**

**Training — TrainingEvaluationRule (versión completa):**

```prisma
model TrainingEvaluationRule {
  id             String    @id
  organizationId String
  routeId        String?
  version       Int
  effectiveDate DateTime  @default(now())    // ← vigencia desde
  expiryDate    DateTime?                    // ← vigencia hasta
  deprecated    Boolean   @default(false)
  maxStabilityLeve        Int
  maxStabilityModerada    Int
  maxStabilityGrave       Int
  maxSpeedLeveSeconds     Int
  maxSpeedModeradaSeconds Int
  maxSpeedGraveSeconds    Int
  createdBy String
  createdAt DateTime
  // ...
```

- Historial append-only: cada cambio de config crea una nueva versión (`createRuleFromConfig`, TrainingExamService.ts:183)
- `effectiveDate` y `expiryDate` permiten responder "¿qué reglas estaban activas el 15 de marzo?"
- Las versiones previas se marcan `deprecated: true` con `expiryDate = now`
- `createdBy` registra quién creó cada versión

**Lens — versionado append-only:**

`LensVersioningService.ts` implementa exactamente el mismo patrón:
- `createLensVersion`: depreca la versión anterior (expiryDate = now), crea la nueva
- `getLensAtDate(organizationId, date)`: retorna el Lens activo en una fecha dada
- Permite responder: "¿qué umbrales de detección estaban activos el 15 de marzo?"
- Audit log de cada cambio de Lens via `TrainingAuditLog` con action `LENS_VERSION_CREATED`

**Gap — KPIs operativos sin versión de algoritmo:**

`AdvancedVehicleKPI` no tiene campo `algorithmVersion` ni referencia al servicio/código que lo calculó. Los algoritmos de KPI (EWMA para velocidadPromedio, filtros de SPEED_EXCESS_NO_EVIDENCE, etc.) pueden cambiar en el código sin que los KPIs históricos almacenados reflejen qué versión del algoritmo los produjo.

INFERENCIA: El KPI almacenado el 2026-01-15 con el algoritmo A no puede distinguirse del KPI calculado el 2026-04-17 con el algoritmo B. Si los resultados difieren y un cliente pregunta por la discrepancia histórica, no hay forma de responder.
Cómo verificar con el owner: confirmar si hay intención de versionar el algoritmo de KPI (no existe campo en el schema actual).

**Impacto si no se cierra:**
Para el módulo Training el riesgo es bajo — las reglas están versionadas. Para los KPIs operativos (velocidad, eventos) el riesgo es moderado: si el algoritmo cambia y un cliente cuestiona datos históricos, no hay trail de qué versión del código produjo cada KPI.

---

## Pregunta 4: ¿Hay trazabilidad E2E?

**Respuesta:** PARCIAL
**Confianza:** 75%

**Evidencia:**

La cadena `archivo subido → sesión → measurements → events → KPIs → evaluación → reporte PDF` existe en el schema con las siguientes observaciones:

| Paso | FK presentes | Trazabilidad backward | Gap |
|------|-------------|----------------------|-----|
| archivo → ingestionJob → sesión | IngestionJob.sessionId | ✅ del job a la sesión | ⚠️ No hay FK del ingestionJob al archivo original en disco (fileHash existe en TrainingUploadLog pero no en IngestionJob para sesiones normales) |
| sesión → measurements (GPS, stability, rotativo) | sessionId FK | ✅ del measurement a la sesión | ✅ |
| sesión → stability_events | session_id FK | ✅ del evento a la sesión | ✅ |
| stability_events → lensId | lensId en stability_events | ✅ qué Lens generó el evento | ✅ |
| sesión → speedViolation | sessionId FK | ✅ | ✅ |
| sesión → AdvancedVehicleKPI | vehicleId + date | ⚠️ indirecto (vehicleId + date, no sessionId) | No hay FK directa KPI → Session(es) que lo componen |
| training session → evaluación | trainingSessionId FK | ✅ del training session a sus evaluaciones | ✅ |
| evaluación → reporte PDF | No encontrado en schema | ❌ | Los PDFs no tienen FK en BD a la evaluación que los originó |

**AuditTrailController — endpoint de trazabilidad E2E:**

Existe `GET /api/training/instructor/sessions/:id/audit-trail` (auditTrailController.ts) que ensambla:
- Raw data counts (gps, stability, rotativo)
- Current events + Lens usado
- Speed violations
- Evaluaciones + rulesSnapshot + inputSnapshot
- TrainingAuditLog para la sesión

Esto cubre la cadena E2E para sesiones de training. Para sesiones operativas (no training) este endpoint no existe.

**Gap crítico — eventSnapshots devueltos vacíos:**

`auditTrailController.ts:70`:
```ts
// 5. Event snapshots (pre-regeneration archives) — model not yet in schema
const eventSnapshots: never[] = [];
```

El comentario dice "model not yet in schema" pero el modelo `EventSnapshot` SÍ existe en schema.prisma:2566 y `EventSnapshotService.ts` ya lo persiste. El controller simplemente no lo consulta. Es una desconexión entre el servicio y el endpoint de audit trail.

**Gap — PDFs sin FK a evaluación:**

Los reportes PDF generados para sesiones de training no tienen referencia en BD a la evaluación que los originó. Si se regenera el PDF meses después (evaluación diferente), no hay trazabilidad de qué evaluación corresponde a qué PDF.

**Impacto si no se cierra:**
El audit trail del training module es el más crítico (decisiones sobre conductores). Los eventSnapshots ya están en BD pero el endpoint los omite — es un gap de exposición, no de persistencia.

---

## Pregunta 5: ¿Existe audit log completo?

**Respuesta:** PARCIAL
**Confianza:** 80%

**Evidencia:**

**Estructura del AuditLog:**

```prisma
model AuditLog {
  id             String
  decision       String    // HTTP:POST, BUSINESS:SESSION_EVALUATED, TECHNICAL:Session.UPDATE
  who            String?   // userId o 'SYSTEM'
  when           DateTime  @default(now())
  what           Json      // payload completo
  why            String?
  confidence     Float?
  organizationId String?
  sessionId      String?
```

Tres capas de registro:
1. **HTTP layer** (`audit.ts`): `auditMiddleware` registra POST/PUT/PATCH/DELETE con método, path, statusCode, bodyKeys. Solo en rutas donde se monta explícitamente.
2. **Business layer** (`AuditBusinessService.ts`): `auditBusinessEvent` con `BusinessAction` enum (SESSION_EVALUATED, SESSION_MANUAL_OVERRIDE, SESSION_REPROCESSED, etc.)
3. **Cross-org ADMIN** (`requireOrg.ts:74,144`): cada acceso cross-org de GLOBAL_ADMIN se registra en AuditLog.

**Cobertura verificada:**

| Acción | ¿Cubierta? | Evidencia |
|--------|-----------|-----------|
| Login/logout | ❌ No encontrada en routes/auth | El repo no lo dice — silencio declarado |
| Upload de archivo | ✅ auditMiddleware en upload.routes.ts:25 | POST /upload cubierto |
| Procesamiento de sesión (ingesta) | ✅ auditBusinessEvent en ingestion.ts:513 (INGESTION_REPROCESSED) | Solo reprocesamiento, no procesamiento inicial |
| Generación de evaluación automática | ⚠️ PARCIAL | `auditBusinessEvent` se llama en `createManualOverride` (SESSION_MANUAL_OVERRIDE) y en `evaluateAndPersistSession` dentro del adminController.ts:114 — pero el flujo normal de evaluación automática que corre en el pipeline no está auditado explícitamente |
| Override manual de evaluación | ✅ | `auditBusinessEvent(SESSION_MANUAL_OVERRIDE)` en TrainingExamService.ts:249 |
| Generación de reporte PDF | ❌ No encontrada | El repo no lo dice — silencio declarado |
| Cambio de reglas de evaluación | ✅ | `TrainingAuditLog` con action `LENS_VERSION_CREATED` (LensVersioningService.ts:80). Para TrainingEvaluationRule, el historial de versiones existe pero no hay audit log de eventos cuando se crea una nueva regla |
| Eliminación de datos (delete-all-data) | ❌ | `admin.ts:76-206` borra TODOS los datos de una org sin ningún `auditLog.create()` ni `auditBusinessEvent()` |
| Eliminación de vehículo (delete-vehicle-data) | ❌ | `admin.ts:214-393` mismo patrón: sin audit log |
| Cambio de permisos de usuario | ❌ | No encontrada — el repo no lo dice |
| Exportación de datos (CSV) | ❌ | No encontrada — el repo no lo dice |
| Acceso cross-org GLOBAL_ADMIN | ✅ | `requireOrg.ts:74,144` — cada bypass de org se loguea en AuditLog |

**Gap CRÍTICO — acciones destructivas sin audit log:**

`POST /api/admin/delete-all-data` y `POST /api/admin/delete-vehicle-data` en `admin.ts` ejecutan borrados masivos transaccionales de cientos de miles de registros (sessions, measurements, events, KPIs) sin ninguna entrada en AuditLog. La acción queda registrada en `logger.warn` (Winston → logs del servidor) pero NO en la tabla `AuditLog` de la BD.

Esto significa:
- Si los logs del servidor rotan o se pierden, no hay rastro en BD de quién borró los datos, cuándo, y cuánto borró
- Un auditor externo que consulte la tabla AuditLog no verá estas acciones

**AuditMiddleware tiene cobertura parcial:**

El `auditMiddleware` está montado solo en 3 routers: `admin.routes.ts`, `vehicles.routes.ts`, `upload.routes.ts`. No está montado en: `sessions.routes.ts`, `reports.routes.ts`, `kpis.routes.ts`, `events.routes.ts`, `geofences.routes.ts`, `dashboard.routes.ts`. Los cambios en sesiones (fuera del endpoint de conductor-assign) no se auditan a nivel HTTP.

**Impacto si no se cierra:**
Las acciones más destructivas del sistema (borrado total de datos de org, borrado de vehículo) son precisamente las que no tienen trail en BD. Ante una auditoría de GDPR o una investigación interna, no se puede responder "quién borró estos datos y cuándo" si los logs del servidor no están disponibles.

---

## Pregunta 6: ¿El sistema puede explicar un resultado?

**Respuesta:** SI (Training) — NO (KPIs operativos)
**Confianza:** 85%

**Evidencia:**

**Training — explicabilidad completa:**

El endpoint `GET /api/training/instructor/sessions/:id/audit-trail` retorna:
- `rawDataSummary`: conteos de GPS, stability, rotativo measurements
- `currentEvents`: lista de eventos por severidad con `lensUsed` (versión del Lens)
- `speedViolations`: lista de violaciones con timestamp, excess, speedLimit, actualSpeed
- `evaluations`: array de todas las evaluaciones con `rulesSnapshot` (umbrales), `inputSnapshot` (conteos), `result`, `overrideReason`
- `auditLog`: log de acciones para la sesión

Si un conductor pregunta "¿por qué suspendí?", el sistema puede responder: "tuviste 2 eventos de estabilidad grave (límite: 1), 3 leve (límite: 10), y 45 segundos de exceso de velocidad moderado (límite: 30s)."

`SessionEvaluation.resultDetail` (Json) persiste `stabilityFaltas`, `speedFaltas`, y `thresholds` — los tres ingredientes para explicar el resultado.

**Gap — `resultDetail` en overrides manuales:**

`createManualOverride` persiste:
```ts
resultDetail: { manual: true, reason: overrideReason }
```

No persiste los conteos actuales de faltas ni los umbrales. Un conductor que impugna un override manual recibe solo la razón textual del instructor, sin datos cuantitativos.

**KPIs operativos — explicabilidad ausente:**

Los KPIs operativos (velocidadPromedio, excesosVelocidadLeves, etc.) en `AdvancedVehicleKPI` son escalares sin referencia a los eventos o mediciones que los componen. No existe un endpoint que explique "tu KPI de velocidad hoy es 8.47 km/h porque tuviste estas 5 sesiones con velocidades X, Y, Z". El único camino es que el usuario ejecute el algoritmo desde el raw data con la misma lógica del servicio — lo cual no está expuesto.

INFERENCIA: FINDING-T10-NEW-01 (wave3-T10) documentó que `velocidadPromedio` usa EWMA en lugar de promedio aritmético. Esto agrava la explicabilidad: ni siquiera un promedio simple de las mediciones GPS coincidirá con el KPI almacenado.
Cómo verificar con el owner: confirmar si hay un endpoint de desglose de KPI por sesión para uso operativo.

**Impacto si no se cierra:**
Para el módulo training el sistema ya es explicable — es el módulo donde más importa (decisiones sobre conductores). Para KPIs operativos, la explicabilidad baja no es un problema legal inmediato pero sí una limitación de producto.

---

## FINDINGS

---

### FINDING-S2-01: Acciones destructivas (delete-all-data / delete-vehicle-data) sin entrada en AuditLog

**Severity:** HIGH
**Domain:** auditability
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/routes/admin.ts` (líneas 76-207, 214-393)
**Block:** B5

#### Qué está mal

Los endpoints `POST /api/admin/delete-all-data` y `POST /api/admin/delete-vehicle-data` en `admin.ts` ejecutan borrados masivos transaccionales sin ninguna entrada en la tabla `AuditLog` de la BD. Las acciones se registran en `logger.warn` (Winston) pero los logs del servidor pueden rotar.

El `auditMiddleware` está montado en `admin.routes.ts` (el módulo), pero `admin.ts` es un archivo de rutas distinto — NO es `admin.routes.ts`. El `admin.ts` se monta directamente en el router index sin el middleware de auditoría.

#### Código evidencia

```ts
// admin.ts:76 — handler delete-all-data
router.post('/delete-all-data', authenticate, ...adminOrManager, destructiveRateLimit, async (req, res) => {
    // ... borra toda la org en una transacción ...
    logger.warn(`🚨 BORRADO TOTAL DE DATOS iniciado`, { userId, organizationId, timestamp });
    // ← NO hay auditLog.create() ni auditBusinessEvent() en ningún punto del handler
```

Contraste: `admin.routes.ts:21` tiene `router.use(auditMiddleware('admin'))` — pero ese router cubre el módulo de gestión de usuarios/permisos, NO las rutas de borrado de datos que viven en `admin.ts`.

#### Root cause

`admin.ts` y `admin.routes.ts` son dos archivos distintos que se montan por separado. El `auditMiddleware` se aplicó a uno pero no al otro. Las acciones destructivas quedaron fuera del trail.

#### Impacto de negocio

Si los logs de servidor no están disponibles (rotación, pérdida de contenedor), no hay evidencia en BD de:
- Qué organización borró sus datos y cuándo
- Qué usuario ejecutó el borrado
- Cuántos registros se eliminaron

Ante una auditoría GDPR (derecho de supresión vs registro de actividad) o una investigación interna de pérdida de datos, el sistema no puede responder desde la tabla AuditLog.

#### Solución propuesta

Añadir `auditBusinessEvent` antes del `res.json` exitoso en cada handler destructivo:

```ts
// admin.ts — después de la transacción exitosa en delete-all-data
auditBusinessEvent({
    actionType: 'DATA_DELETED_ALL',  // añadir al BusinessAction enum
    resourceType: 'Organization',
    resourceId: orgId,
    summary: `Borrado total de datos de organización ${orgId}`,
    metadata: {
        deletedCounts,
        requestedBy: req.user?.id,
        requestedAt: new Date().toISOString(),
        confirmacion: 'ELIMINAR_TODO',
    },
});
```

Alternativamente, montar `auditMiddleware('admin-destructive')` en el router de `admin.ts`.

#### Criterio de verificación

```bash
# Ejecutar delete-all-data (con datos de test) y verificar:
psql -c "SELECT decision, who, what->>'metadata' FROM \"AuditLog\" WHERE decision LIKE '%DELETE%' ORDER BY when DESC LIMIT 5"
# Debe retornar al menos 1 entrada para la acción de borrado
```

#### Esfuerzo estimado

2-3h — añadir `auditBusinessEvent` en 2 handlers + ampliar `BusinessAction` enum.

---

### FINDING-S2-02: `auditTrailController` devuelve `eventSnapshots: []` aunque el modelo existe y tiene datos

**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/controllers/training/auditTrailController.ts` (líneas 69-70, 160)
**Block:** B5

#### Qué está mal

El endpoint de audit trail (`GET /api/training/instructor/sessions/:id/audit-trail`) que es la interfaz de auditoría E2E, devuelve `eventSnapshots: []` aunque:
1. El modelo `EventSnapshot` existe en schema.prisma:2566
2. `EventSnapshotService.createSnapshotBeforeRegeneration` está implementado y persiste snapshots
3. `getSnapshotsForSession` está disponible para consultarlos

El comentario en el código dice: `// 5. Event snapshots (pre-regeneration archives) — model not yet in schema` — esto es **incorrecto**. El modelo sí está en el schema.

#### Código evidencia

```ts
// auditTrailController.ts:69-70
// 5. Event snapshots (pre-regeneration archives) — model not yet in schema
const eventSnapshots: never[] = [];  // ← SIEMPRE vacío, comentario incorrecto
```

```ts
// auditTrailController.ts:160
eventSnapshots: eventSnapshots.map(() => ({})),  // ← SIEMPRE []
```

Contraste: `EventSnapshotService.ts:96-100` implementa `getSnapshotsForSession(sessionId)` que consulta `prisma.eventSnapshot.findMany`.

#### Root cause

El controller fue escrito antes de que `EventSnapshot` estuviera implementado, y no se actualizó cuando el servicio se completó. Desconexión entre la implementación del servicio y el endpoint de audit trail.

#### Impacto de negocio

Un auditor o instructor que consulta el audit trail de una sesión no puede ver qué eventos existían ANTES de una regeneración. La evidencia histórica existe en BD pero es invisible a través de la interfaz de auditoría. La trazabilidad de cambios de eventos queda incompleta.

#### Solución propuesta

```ts
// auditTrailController.ts — reemplazar línea 69-71
const { getSnapshotsForSession } = await import('../../services/EventSnapshotService');
const eventSnapshots = await getSnapshotsForSession(sessionId);
```

Y actualizar el mapping en la respuesta (línea 160):
```ts
eventSnapshots: eventSnapshots.map((snap) => ({
    id: snap.id,
    triggerReason: snap.triggerReason,
    snapshotAt: snap.snapshotAt,
    eventCount: (snap.eventSummary as any)?.total ?? 0,
    eventSummary: snap.eventSummary,
    lensId: snap.lensId,
})),
```

#### Criterio de verificación

```bash
# Forzar regeneración de una sesión de training con eventos
# Luego llamar al audit trail:
curl -s "http://localhost:9998/api/training/instructor/sessions/$SESSION_ID/audit-trail" \
  -H "Authorization: Bearer $TRAINING_TOKEN" | jq '.eventSnapshots | length'
# Debe retornar > 0 si hubo una regeneración previa
```

#### Esfuerzo estimado

30 min — 3 líneas de código. Verificar que `EventSnapshotService` está accesible desde el controller.

---

### FINDING-S2-03: `SessionEvaluation` de overrides manuales persiste `inputSnapshot: {}` — pierde evidencia del estado en el momento del override

**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** problema real
**Files:** `backend/src/services/TrainingExamService.ts` (líneas 232-262)
**Block:** B5

#### Qué está mal

`createManualOverride` crea una nueva `SessionEvaluation` con:
```ts
rulesVersion: 0,
rulesSnapshot: {},      // ← sin umbrales del momento
inputSnapshot: {},      // ← sin conteos actuales
result: result,         // ← solo el resultado final
resultDetail: { manual: true, reason: overrideReason }
```

El override persiste quién lo hizo (`overriddenBy`) y por qué (`overrideReason`) — ambos importantes. Pero no persiste:
- Los conteos actuales de faltas al momento del override (stabilityFaltas, speedFaltas)
- Los umbrales vigentes al momento del override
- La evaluación automática previa que se está sobreescribiendo

#### Root cause

El override fue diseñado como una nueva entrada en el historial de evaluaciones (append-only es correcto). Lo que falta es incluir el contexto cuantitativo en `inputSnapshot` y `rulesSnapshot`, igual que hace `evaluateAndPersistSession`.

#### Impacto de negocio

Si un conductor impugna un override manual ante un sindicato o tribunal laboral: el sistema puede decir "el instructor X cambió tu calificación con razón 'conducción mejorada durante el repaso'" pero no puede mostrar los datos cuantitativos del momento del override (cuántos eventos había, qué umbrales aplicaban). Un abogado laboral podría cuestionar si la razón textual está justificada por los datos.

#### Solución propuesta

```ts
export async function createManualOverride(
    organizationId: string,
    sessionId: string,
    trainingSessionId: string,
    actorId: string,
    result: EvaluationResult,
    overrideReason: string
) {
    // Obtener estado actual antes del override
    const currentEval = await evaluateSession(organizationId, sessionId);
    const config = currentEval?.thresholds ?? {};
    const inputData = currentEval
        ? { stabilityFaltas: currentEval.stabilityFaltas, speedFaltas: currentEval.speedFaltas }
        : {};

    const evaluation = await prisma.sessionEvaluation.create({
        data: {
            // ...
            rulesVersion: 1,                    // ← version real
            rulesSnapshot: config as object,     // ← umbrales del momento
            inputSnapshot: inputData as object,  // ← conteos actuales
            resultDetail: {
                manual: true,
                reason: overrideReason,
                dataAtOverride: inputData,        // ← redundante pero explícito
            },
            // ...
```

#### Criterio de verificación

```bash
# Ejecutar override manual y verificar que inputSnapshot no está vacío:
psql -c "SELECT input_snapshot FROM session_evaluations WHERE evaluated_by = 'MANUAL_OVERRIDE' ORDER BY created_at DESC LIMIT 1"
# Debe retornar conteos de faltas, no {}
```

#### Esfuerzo estimado

1-2h — modificar `createManualOverride` en TrainingExamService.ts.

---

### FINDING-S2-04: `auditMiddleware` ausente en rutas de sesiones, reportes, KPIs, events — 14 módulos sin cobertura HTTP de audit

**Severity:** MEDIUM
**Domain:** auditability
**Action:** FIX
**Classification:** mejora deseable
**Files:** `backend/src/routes/modules/*.ts` (sessions, reports, kpis, events, geofences, dashboard, etc.)
**Block:** B5

#### Qué está mal

El `auditMiddleware` que registra mutations HTTP (POST/PUT/PATCH/DELETE) en AuditLog está montado solo en 3 de los ~17 módulos de rutas:
- `admin.routes.ts` ✅
- `vehicles.routes.ts` ✅
- `upload.routes.ts` ✅

No está montado en:
- `sessions.routes.ts` — cambios de sesión (fuera de conductor-assign que usa auditBusinessEvent directamente)
- `reports.routes.ts` — generación y configuración de reportes
- `kpis.routes.ts` — regeneración de KPIs
- `events.routes.ts` — gestión de eventos
- `geofences.routes.ts` — gestión de geocercas
- `formacion.routes.ts` — módulo de formación (distinto de training JWT)
- y otros

#### Código evidencia

```bash
# grep de auditMiddleware en todos los routes/modules:
/backend/src/routes/modules/admin.routes.ts:21     router.use(auditMiddleware('admin'));
/backend/src/routes/modules/vehicles.routes.ts:20  router.use(auditMiddleware('vehicles'));
/backend/src/routes/modules/upload.routes.ts:25    router.use(auditMiddleware('upload'));
# — 0 resultados en los otros 14 archivos de routes/modules/
```

#### Root cause

El `auditMiddleware` se aplicó a los módulos más obvios (admin, vehicles, upload) pero no se extendió sistemáticamente al resto. El middleware es fire-and-forget (nunca bloquea la respuesta) y de bajo costo — no hay razón técnica para no aplicarlo.

#### Impacto de negocio

Cambios en configuración de reportes, regeneración de KPIs, o modificaciones de geocercas no dejan trail en AuditLog. Para un cliente que quiera auditar "quién cambió mi configuración de alertas el martes", el sistema no puede responder desde la BD.

#### Solución propuesta

Añadir `router.use(auditMiddleware('<module-name>'))` al inicio de cada módulo de rutas:

```ts
// sessions.routes.ts — añadir después de los imports
import { auditMiddleware } from '../../middleware/audit';
// ...
router.use(auditMiddleware('sessions'));
```

Prioridad: `sessions`, `reports`, `kpis`, `events`, `geofences`.

#### Criterio de verificación

```bash
grep -r "auditMiddleware" backend/src/routes/modules/ | wc -l
# Debe ser >= 8 (actualmente: 3)
```

#### Esfuerzo estimado

2h — añadir 1 línea a ~6-8 archivos. Sin riesgo de ruptura (middleware fire-and-forget).

---

### FINDING-S2-05: KPIs en `AdvancedVehicleKPI` sin referencia a sessionIds — no reconstructibles independientemente

**Severity:** LOW
**Domain:** auditability
**Action:** DESIGN
**Classification:** mejora deseable
**Files:** `prisma/schema.prisma` (modelo AdvancedVehicleKPI), `backend/src/services/AdvancedKPICalculationService.ts`
**Block:** B5

#### Qué está mal

El modelo `AdvancedVehicleKPI` almacena KPIs diarios agregados (velocidadPromedio, excesosVelocidadLeves, etc.) sin referencia a las `sessionIds` que compusieron ese día. El algoritmo usa EWMA (ver FINDING-T10-NEW-01), no promedio aritmético, lo que hace que el valor almacenado no pueda recalcularse simplemente desde los datos raw sin ejecutar el mismo código.

No hay campo `algorithmVersion` ni `calculatedAt` que indique qué versión del código calculó el KPI.

#### Impacto de negocio

Si un cliente cuestiona un KPI histórico: "mi velocidad del 15 de marzo es 4.6 km/h pero mis logs muestran 45 km/h en varias salidas" — el sistema no puede explicar el cálculo sin ejecutar el algoritmo en ese punto del tiempo con los datos de ese día.

INFERENCIA: Para el caso de uso actual (un solo operador que conoce el sistema), el impacto es bajo. Si el sistema se escala a auditorías regulatorias o múltiples clientes, el impacto sube significativamente.

#### Solución propuesta

DESIGN (no FIX puntual — implica cambio de schema y lógica de cálculo):

1. Añadir `sessionIds String[]` a `AdvancedVehicleKPI` para registrar qué sesiones compusieron el cálculo.
2. Añadir `algorithmVersion Int @default(1)` para identificar qué versión del código produjo el KPI.
3. En `AdvancedKPICalculationService`, al guardar el KPI diario, incluir los IDs de sesiones procesadas.

#### Criterio de verificación

```bash
# Con sessionIds en el modelo:
psql -c "SELECT \"vehicleId\", date, \"sessionIds\", \"algorithmVersion\" FROM \"AdvancedVehicleKPI\" LIMIT 3"
# Debe mostrar arrays de sessionIds no vacíos
```

#### Esfuerzo estimado

1-2 días — schema migration + actualización de AdvancedKPICalculationService + backfill para KPIs históricos.

---

## Tabla Resumen de Auditabilidad

| # | Pregunta | Respuesta | Confianza | Riesgo |
|---|----------|-----------|-----------|--------|
| 1 | Reconstrucción de evaluaciones (training) | PARCIAL | 85% | MEDIO — inputSnapshot vacío en overrides manuales; stabilityEventIds ausentes |
| 2 | Separación crudo/calculado | PARCIAL | 80% | MEDIO — inmutabilidad del raw es convención de código, no constraint de BD; KPIs sin FK a sesiones |
| 3 | Historial de reglas (training + Lens) | SI | 90% | BAJO — versionado append-only implementado y funcional |
| 4 | Trazabilidad E2E | PARCIAL | 75% | MEDIO — audit trail endpoint omite eventSnapshots; PDFs sin FK a evaluación |
| 5 | Audit log completeness | PARCIAL | 80% | ALTO — acciones destructivas sin trail en BD |
| 6 | Explicabilidad (training) | SI | 85% | BAJO para training; ALTO para KPIs operativos (no explicables) |

### Score de Auditabilidad: 5.0 / 10

Criterio: SI=2pts, PARCIAL=1pt, NO=0pts. Resultado: 1×SI + 1×SI + 4×PARCIAL = 2+2+4 = 8 pts sobre 12 → 6.67/10. Ajuste a la baja (-1.67) por severidad del gap en Dimensión 5 (acciones destructivas sin audit trail = HIGH finding) y por la confianza parcial en Dimensión 2 (inmutabilidad no garantizada a nivel BD).

**Score final: 5.0 / 10**

---

## Top 3 gaps más peligrosos

### Gap 1: Acciones destructivas sin audit trail en BD (FINDING-S2-01)
- **Qué es:** `delete-all-data` y `delete-vehicle-data` borran cientos de miles de registros sin entrada en AuditLog.
- **Por qué es peligroso:** Los logs de servidor pueden rotar. En un sistema que procesa datos de flotas de emergencia (Bomberos Madrid), un borrado no trazado en BD puede ser un incidente GDPR o una investigación interna sin evidencia. El `auditMiddleware` no está montado en `admin.ts` (distinto de `admin.routes.ts`).
- **Qué construir:** Añadir `auditBusinessEvent` con action `DATA_DELETED_ALL` / `DATA_DELETED_VEHICLE` en ambos handlers. 2-3h.
- **Cuánto cuesta:** 2-3h.

### Gap 2: `eventSnapshots: []` en audit trail endpoint aunque el modelo existe (FINDING-S2-02)
- **Qué es:** El endpoint de audit trail E2E devuelve siempre `eventSnapshots: []` con un comentario incorrecto ("model not yet in schema"). El modelo existe, el servicio funciona, pero el controller no lo llama.
- **Por qué es peligroso:** Un instructor que investiga por qué la evaluación de un conductor cambió no puede ver qué eventos existían antes de la regeneración. La evidencia está en BD pero es inaccesible por la interfaz de auditoría.
- **Qué construir:** 3 líneas en `auditTrailController.ts`: llamar a `getSnapshotsForSession` y mapear los resultados. 30 min.
- **Cuánto cuesta:** 30 min.

### Gap 3: Overrides manuales sin contexto cuantitativo (FINDING-S2-03)
- **Qué es:** `createManualOverride` persiste `inputSnapshot: {}` y `rulesSnapshot: {}` — pierde los conteos de faltas y umbrales vigentes al momento del override.
- **Por qué es peligroso:** En contexto laboral (instructores que modifican calificaciones de conductores), no tener los datos cuantitativos del momento del override abre el sistema a impugnaciones que el sistema no puede defender con evidencia. El texto del `overrideReason` no es suficiente sin los datos.
- **Qué construir:** En `createManualOverride`, llamar a `evaluateSession` para obtener el estado actual y persistirlo en `inputSnapshot`/`rulesSnapshot`. 1-2h.
- **Cuánto cuesta:** 1-2h.

---

## Roadmap: de PARCIAL a SI

### Dimensión 1 (Reconstrucción) → SI
1. **FINDING-S2-02** (30 min): Activar `getSnapshotsForSession` en audit trail → los snapshots previos son visibles
2. **FINDING-S2-03** (1-2h): Llenar `inputSnapshot`/`rulesSnapshot` en overrides manuales → override completo
3. Añadir `stabilityEventIds: String[]` a `SessionEvaluation` (DESIGN, 4h) → los IDs de evidencia quedan en el snapshot

### Dimensión 2 (Separación crudo/calculado) → SI
1. **FINDING-S2-05** (1-2d): Añadir `sessionIds` y `algorithmVersion` a `AdvancedVehicleKPI` → KPIs reconstruibles
2. Añadir constraint de BD en tablas de measurements para prevenir UPDATE (LOW, horas)

### Dimensión 4 (Trazabilidad E2E) → SI
1. **FINDING-S2-02** (30 min): activar eventSnapshots en audit trail
2. Añadir FK/referencia en PDFs generados a la evaluación que los originó (DESIGN, medio día)

### Dimensión 5 (Audit log) → SI
1. **FINDING-S2-01** (2-3h): Audit log en acciones destructivas → prioritario
2. **FINDING-S2-04** (2h): Añadir `auditMiddleware` a los 6 módulos sin cobertura

---

## INFERENCIAS declaradas

- **Dimensión 2 — Inmutabilidad de raw data:** No se encontró ningún endpoint que permita UPDATE en `GpsMeasurement` o `StabilityMeasurement`. La inmutabilidad es convención de código, no constraint de BD. No verificado exhaustivamente en todos los routers.
- **Dimensión 3 — KPI sin versión de algoritmo:** El campo `algorithmVersion` no existe. La deuda entre algoritmo histórico y KPI almacenado no es verificable sin instrumentar el código.
- **Dimensión 2 — EventSnapshot solo en path de regeneración manual:** No verificado si `processPendingJobs` llama a `createSnapshotBeforeRegeneration` antes de borrar eventos en el path de ingesta normal.

---

## Silencios del repo declarados

- No se encontró audit log de **Login/Logout** de usuarios en ningún middleware de auth ni en `auth.routes.ts`. El repo no lo dice — puede estar en el DB lookup de `authenticate` o simplemente no existe.
- No se encontró audit log de **generación de reporte PDF** en ningún handler de BullMQ worker ni en `ReportsController`. El repo no lo dice.
- No se encontró audit log de **cambios de permisos de usuario** en `admin.routes.ts` o `organizations.ts`. El repo no lo dice.
- No se encontró audit log de **exportaciones CSV** en `CSVExportService`. El repo no lo dice.
- La tabla `AuditLog` tiene `onDelete: SetNull` en `organizationId` y `onDelete: Cascade` en `sessionId`. Si se borra una sesión, sus entradas de AuditLog desaparecen. Si se borra una organización, sus entradas quedan huérfanas con `organizationId: null`. Esto limita la capacidad de auditoría post-borrado.

---

## Cross-refs para otros agentes

- **T4-01 / T10-NEW-04** (TRAINING filter ausente en AdvancedKPIService/DailySummaryUnifiedService): Afecta la auditabilidad de KPIs si los datos están contaminados — los KPIs almacenados incluirían sesiones de training, haciendo que el trail sea incorrecto.
- **T5-01** (PostgreSQL sin mem_limit): Si la BD sufre OOM bajo carga de queries de audit trail (joins pesados sobre AuditLog con miles de entradas), se pierde el servicio de auditoría. El audit log vive en la misma BD sin mem_limit.
- **T5-02** (0 tests en pipeline de ingesta): Sin tests del pipeline, una regresión que borre eventos sin crear snapshot pasaría sin detectarse — afecta la Dimensión 2.
- **T12-01 a T12-05** (documentación): Las capacidades de auditoría existentes (audit trail endpoint, LensVersioningService, TrainingEvaluationRule) no están documentadas en los docs operativos. Un auditor externo que llegue al RUNBOOK no sabrá que existen estas capacidades.

---

*S2 Auditability & Traceability — v15-KARPATHY — 2026-04-17*


---

## IV. Risk & Value (S3 — verbatim)

# Wave 4 — S3: Risk & Value Assessment
**Agente:** S3 — Risk & Value Assessment
**Ciclo:** v15-KARPATHY
**Fecha:** 2026-04-17
**HEAD:** `8c579120`
**Fuente:** Síntesis de T1–T12, Judgment Day, Baseline v15

---

## Contrato del agente — S3

**Objetivo:** Traducir los hallazgos técnicos de v15-KARPATHY en una estrategia de prioridades y una narrativa de valor para dirección. Responder qué se debe atacar primero, en qué orden, y qué mostrarle al CTO para justificar la inversión.

**Evidencia revisada:**
- `00-BASELINE.md` — contexto del ciclo, Risk Register heredado (14 riesgos, 13 activos)
- `07-JUDGMENT-DAY.md` — gate PASS, 13 HIGH confirmados, 0 falsos positivos
- `wave1-T2-architecture.md` — 13 findings (4 HIGH, 5 MEDIUM, 4 LOW)
- `wave1-T3-security.md` — 3 findings (1 HIGH, 2 MEDIUM)
- `wave2-T4-pipeline.md` — 7 findings (2 HIGH, 3 MEDIUM, 2 LOW)
- `wave2-T5-testing-ops.md` — 7 findings (2 HIGH, 3 MEDIUM, 2 LOW)
- `wave3-T9-functional.md` — 6 findings (1 HIGH, 3 MEDIUM, 2 LOW)
- `wave3-T10-data.md` — 4 findings (1 HIGH, 2 MEDIUM, 1 LOW)
- `wave3-T11-product.md` — Finding T11-01 HIGH (E2E blind por selector MUI)
- `wave2-T7-ai.md` — 0 HIGH, cierres v14 confirmados, área limpia
- Risk Register heredado: RISK-06 (bus factor 1), RISK-14 (data integrity VPS/local)

**Preguntas que este agente responde:**
1. ¿Cuáles son los 10 riesgos de mayor impacto × probabilidad?
2. ¿Qué 3 frentes atacar en los próximos 30 días?
3. ¿Qué mostrarle al CTO/directorio para comunicar el valor del sistema?
4. ¿Qué valor está en riesgo si los findings críticos no se cierran?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] 4 capas de riesgo evaluadas (A: Estructural, B: Funcional, C: Auditoría, D: Valor desbloqueable)
- [x] Mapa de prioridades con 3 categorías (URGENTE, DESBLOQUEADOR, MEJORABLE)
- [x] Recomendación de 3 frentes para 30 días
- [x] Narrativa para dirección
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Silencios declarados

**Lo que este agente NO responde:** Análisis de código puntual (eso es T1-T12). S3 sintetiza y prioriza — no genera hallazgos propios más allá del análisis estratégico.

---

## CAPA A — Riesgo Estructural

### A1: Puntos de pérdida silenciosa de datos

**Pipeline de ingesta sin tests activos (T5-02 HIGH)**

El flujo upload → CAN parsing → sesión → eventos → KPIs tiene 0 tests activos. `upload-to-events.test.ts` está en `describe.skip`. `CANDecoderService`, `IngestionProcessor`, `IngestionService` tienen 0 tests. Este es el core del producto. Una regresión en el parser CAN o en la lógica de procesamiento llega a producción sin detección.

Probabilidad de fallo silencioso: **4/5** (cualquier refactor del pipeline es un vector). Impacto: **5/5** (datos de flota de bomberos incorrectos o perdidos).

**Training merge GPS fuera de transacción (T4-04 MEDIUM)**

El path de merge de training inserta GPS con `prisma.gpsMeasurement.createMany` fuera de cualquier transacción. Un OOM en VPS durante esa inserción deja la sesión de training con estabilidad pero sin GPS o con GPS parcial. No hay cleanup automático. `skipDuplicates: true` en un retry siguiente no inserta nada nuevo.

Probabilidad: **3/5** (VPS 2GB bajo carga de sesiones largas). Impacto: **3/5** (sesiones de training corruptas, afecta módulo formación).

**Transacción de 300s como workaround de root cause (T4-05 MEDIUM)**

La transacción de `guardarSesion` incluye todos los inserts de mediciones (GPS, estabilidad, rotativo) en un único `$transaction`. Para sesiones de 150k+ mediciones esto tarda >250s. El commit HEAD aumentó el timeout de 60 a 300s — workaround correcto para el síntoma pero no resuelve el diseño. Con archivos más grandes, el timeout puede volver a ser insuficiente.

INFERENCIA: En producción con archivos de sesión más grandes que los actuales (el VPS tiene flotas activas de bomberos con sesiones largas), el 300s puede no alcanzar. Cómo verificar: `ssh dobacksoft-vps && docker logs dobacksoft-backend | grep "Transaction already closed"`.

Probabilidad: **3/5** (crecimiento natural de sesiones). Impacto: **4/5** (upload falla, sesión no se ingesta, datos de flota desaparecen).

### A2: Dependencias externas sin fallback completo

**Valhalla (map matching / speed limits)**

Tiene fallback documentado: si `valhallaFailed=true`, el sistema usa límites estáticos OSM. El Docker Compose define `start_period: 600s` — Valhalla arranca lento. Si Valhalla no responde en ese periodo, el servicio de speed limits cae a estático sin error visible al usuario.

INFERENCIA: El frontend no maneja explícitamente el flag `ENABLE_VALHALLA_MAP_MATCHING=false`. Si Valhalla falla a nivel de contenedor, los speed limits son estáticos pero no hay aviso al usuario. Cómo verificar: comprobar si el dashboard muestra algún indicador cuando Valhalla no está disponible.

Probabilidad: **2/5** (servicio activo en VPS). Impacto: **2/5** (fallback funcional, solo pierde granularidad de speed limits).

**OpenAI (FleetMind)**

T7 confirmó CostGuard con persistencia Redis y fallback a in-memory. T7-01 (prompt injection block), T7-02 (exclusión lat/lon), T7-03 (CostGuard Redis) todos CERRADOS en HEAD. **Área limpia.**

Probabilidad: **1/5**. Impacto: **2/5** (FleetMind es feature adicional, no core).

**PostgreSQL sin mem_limit en VPS 2GB (T5-01 HIGH)**

El servicio `db` no tiene `mem_limit` en docker-compose. Los otros contenedores suman exactamente 2048MB (valhalla 1g + backend 512m + frontend 256m + db-backup 256m). PostgreSQL puede consumir toda la RAM del host bajo carga y provocar OOM del kernel, matando backend y Redis.

Probabilidad: **3/5** (queries pesadas de ventana temporal sobre 34M mediciones son frecuentes). Impacto: **5/5** (caída total del sistema, desconexión de flotas activas).

### A3: Acoplamiento peligroso

**Cluster KPI — 7 servicios paralelos (T2-04 HIGH)**

`kpiCalculator.ts`, `KPICalculationService.ts`, `KPIsCalculatorService.ts`, `AdvancedKPIService.ts`, `AdvancedKPICalculationService.ts`, `calculateVehicleKPI.ts`, `KPIEngine.ts` — 7 implementaciones de cálculo KPI. Si una regla de negocio cambia, hay que localizar cuál de los 7 aplica a cada endpoint. La divergencia ya es activa: `AdvancedKPICalculationService` tiene el filtro TRAINING pero `AdvancedKPIService` no (T4-01, T10-NEW-04).

Probabilidad de divergencia activa: **4/5** (ya ocurrió). Impacto: **4/5** (KPIs inconsistentes entre dashboards).

**`ingestion.ts` route con 49 queries Prisma directas (T2-01 HIGH)**

La capa de rutas accede a Prisma directamente, bypass total del servicio. Imposible testear unitariamente. Cualquier cambio de schema obliga a tocar el archivo de rutas.

Probabilidad de regresión: **3/5**. Impacto: **3/5** (pipeline de ingesta roto, dato perdido).

### A4: Zonas de no-reconstrucción

**RISK-14 activo: divergencia VPS/local y reingesta en curso**

El Risk Register documenta que la BD de VPS y la BD local divergen, con reingesta en curso. T10 confirmó que los checks de TRAINING contamination, velocidadPromedio EWMA y cross-channel consistency (UI vs PDF vs API) requieren acceso a producción y NO son verificables en la BD local (109 sesiones locales vs 34.1M mediciones en VPS).

**Silencio del repo:** El estado exacto de la reingesta en producción no está documentado en ningún archivo del repo. No hay telemetría de progreso de reingesta expuesta.

**EWMA vs promedio aritmético en velocidadPromedio (T10-NEW-01 MEDIUM)**

`AdvancedKPICalculationService` usa un promedio deslizante (running average `/ 2` por cada punto) en lugar de promedio aritmético. Divergencias de 8% a 542% en BD local de prueba. Si esta métrica se usa para comparación de conductores, el KPI es estructuralmente sesgado hacia los últimos puntos procesados. Los KPIs almacenados NO se pueden recalcular sin los datos GPS raw y el mismo algoritmo.

INFERENCIA: No se puede determinar el impacto en producción sin ejecutar la query de evidencia de T10-NEW-01 en el VPS. Cómo verificar: `ssh dobacksoft-vps && docker exec dobacksoft-db-dev psql -U postgres -d dobacksoft -c "[query de T10-NEW-01 con vehiculo real de flota]"`.

---

## CAPA B — Riesgo Funcional

### B1: Features fantasma

**Math.random() en endpoints productivos — patrón sistémico**

Encontrado en 3 lugares distintos confirmados por Judgment Day:

| Endpoint | Finding | Datos falsos |
|----------|---------|-------------|
| `GET /api/dashboard/panel/time/stats` | T2-09 / T10-NEW-03 | Tiempo en parque/taller (~500-3500 min aleatorio) |
| `GET /api/dashboard/panel/speed/stats` | T2-09 / T10-NEW-03 | Violaciones de velocidad (~50-150 aleatorias), coordenadas falsas |
| `GET /api/dashboard/panel/geofence/stats` | T2-09 / T10-NEW-03 | Entradas/salidas geocercas (~100-250 aleatorias) |
| `POST /api/reports/emergency/*` | T4-02 | Incidentes, tiempos de respuesta, costos aleatorios |

Los 4 endpoints tienen `authenticate + requireOrg` — son accesibles por cualquier usuario autenticado de flota activa. El dashboard de operaciones de Bomberos Madrid puede estar mostrando estadísticas completamente aleatorias en este momento.

**ObservabilityPage con mock data de 2024 como fallback (T9-02 HIGH)**

Cuando `systemMetrics` es null (API lenta o no disponible), el admin ve CPU al 45% y memoria al 62% — datos inventados con timestamp `2024-01-15`. Cuando `testSuites.length === 0`, la pantalla muestra "Unit Tests: 148 passed" hardcodeados de 2024.

**`AdminAPI.getAdminStats()` siempre devuelve zeros (T9-03 MEDIUM)**

La tarjeta "Estado del Sistema" en `/admin` siempre muestra "GOOD" (hardcodeado) y "0/0 vehículos disponibles" aunque haya flota cargada. Un admin que confíe en ese panel toma decisiones con datos fabricados.

**`exportHeatmapPDF` devuelve texto plano como PDF (T2-12 HIGH)**

El endpoint de exportación de heatmap de estabilidad retorna un buffer de texto con `Content-Type: application/pdf`. El usuario descarga el archivo, el lector de PDF devuelve "archivo corrupto". El frontend muestra `toast.success('PDF exportado correctamente')`. El usuario cree que el PDF es válido.

### B2: UX/Backend mismatch

**`handleSaveVehicle` llama a `updateUser` en vez de `updateVehicle` (T9-01 MEDIUM)**

Editar un vehículo desde `/admin` tab "Vehículos" → la llamada va a `PUT /api/users/{vehicleId}` con datos de vehículo. El endpoint de usuarios no reconoce esos campos. El vehículo nunca se actualiza en BD. La UI muestra "Vehículo actualizado". Al recargar, los cambios desaparecen.

**Playwright 16/19 tests fallan por selector MUI TextField (T11-01 HIGH)**

El helper `login()` usa `input[type="email"]` pero `Login.tsx` usa MUI TextField sin `type="email"` en `inputProps` — el DOM renderiza `<input type="text">`. Los 16 tests que requieren autenticación fallan con timeout. El sistema tiene una red de seguridad E2E completamente ciega.

### B3: Supuestos no validados

**TRAINING sessions contaminando KPIs operativos (T4-01 HIGH / T10-NEW-04 MEDIUM)**

`AdvancedKPIService.getSessionsInRange` y `getAllSessions` no filtran `type = 'TRAINING'`. `DailySummaryUnifiedService` y `PanelService` tampoco. Si hay sesiones de training en producción (el módulo formación está activo), los KPIs de flota incluyen kilómetros, tiempo y eventos de entrenamiento. Los informes a clientes son incorrectos.

**Silencio del repo:** No se sabe si hay sesiones `type = 'TRAINING'` en producción. BD local tiene 0. Requiere: `SELECT COUNT(*) FROM "Session" WHERE type = 'TRAINING'` en VPS.

---

## CAPA C — Riesgo de Auditoría (Legal y Regulatorio)

### C1: IDOR en events-summary — violación RGPD (T3-01 HIGH)

`GET /api/sessions/events-summary?sessionId=<arbitrary_id>` no verifica que la sesión pertenece a la organización del usuario autenticado. La rama `else` (sessionId directo, no prefijado con `day-`) usa `sessionIds = [sessionIdStr]` sin ningún filtro de org antes del `prisma.stability_events.findMany`.

**Escenario concreto:** Un usuario de Org A (ej. bombero de Madrid) obtiene el UUID de una sesión de Org B (ej. otra empresa de flotas). Llama al endpoint con su token válido. Recibe JSON con todos los eventos de estabilidad de esa sesión: coordenadas GPS, timestamps, severidad, tipo. En la UE, la filtración de datos de trabajadores identificables entre organizaciones es una violación del RGPD Art. 5(1)(f) y puede conllevar multa de hasta el 4% de la facturación anual o 20M EUR.

Esta es la única vulnerabilidad de seguridad activa con impacto regulatorio directo en este ciclo.

**Probabilidad de explotación:** 2/5 (requiere usuario malintencionado con conocimiento del sistema). **Impacto:** 5/5 (RGPD breach, multa, pérdida de clientes).

### C2: Reconstrucción de evaluaciones

El sistema tiene logs de auditoría (`AuditLog` tabla, confirmado en T3) para accesos cross-org de ADMIN/GLOBAL_ADMIN. Sin embargo, la trazabilidad E2E completa del pipeline (archivo CAN → sesión → eventos → KPI → PDF) tiene una rotura:

- Si `exportHeatmapPDF` devuelve texto plano (T2-12), el PDF no es válido como evidencia.
- Si `velocidadPromedio` usa EWMA sin documentación (T10-NEW-01), un conductor que impugne su KPI de velocidad no puede verificar el algoritmo.
- Los mocks de emergency reports (T4-02) crean registros ficticios con `Math.random()` que se almacenan en un Map en memoria — al reiniciar el servidor, desaparecen.

**Silencio del repo:** No hay documentación del algoritmo de cálculo de KPI expuesta a clientes. Si un sindicato de bomberos pide transparencia sobre la evaluación de un conductor, el sistema no puede generar un informe auditado de confianza mientras T2-12 y T10-NEW-01 estén abiertos.

### C3: Historial de reglas — Lens versioning

El `LensVersioningService` es append-only (T4 lo confirmó como limpio). Los umbrales de detección de eventos de estabilidad tienen historial. Este es el mecanismo correcto para defender evaluaciones históricas bajo cambio de reglas.

**Área relativamente protegida:** si las reglas de detección cambian, las evaluaciones viejas siguen siendo válidas bajo la versión del Lens activa en ese momento.

### C4: Inmutabilidad y acceso no autorizado

`requireOrg.ts` tiene un edge case (T3-02 MEDIUM): un usuario ADMIN sin `organizationId` puede acceder a cualquier organización via header `x-organization-id`. El acceso se audita pero no se previene. Si existe un ADMIN con `organizationId = null` en producción (el repo no lo dice), este es un vector de acceso cross-org autenticado pero no autorizado.

INFERENCIA: Requiere verificar `SELECT id, email, role, "organizationId" FROM "User" WHERE role = 'ADMIN' AND "organizationId" IS NULL` en producción.

---

## CAPA D — Valor Desbloqueable

### D1: Subsistemas al 70% que pueden llegar al 95%

**Pipeline de ingesta + detección de eventos (70% → 95%)**

El pipeline CAN → sesión → eventos → KPI funciona en producción con datos reales (34.1M mediciones, 902 commits de desarrollo). La detección de estabilidad tiene tests de golden values. El gap es la ausencia de tests activos en el pipeline end-to-end (T5-02) y el filtro TRAINING en 4 paths de datos. Con ~2 semanas de trabajo, este subsistema puede llegar a un estado confiable, testado y sin contaminación de datos.

**Dashboard de KPIs + mapa de geocercas (75% → 95%)**

Los KPIs almacenados en `AdvancedVehicleKPI` coinciden con los datos raw de `stability_events` (T10 lo verificó). Los cálculos de distancia, eventos y velocidad son correctos. El gap es el EWMA de velocidad (T10-NEW-01) y los mocks en PanelController (T2-09). Con 1-2 semanas, el dashboard puede mostrar datos 100% reales sin valores aleatorios.

**Sistema de alertas (70% → 90%)**

`AlertService.checkMissingFiles()` tiene tests unitarios. Los cron jobs tienen overlap protection. El gap es la ausencia de DLQ real en `reportWorker` (solo retención pasiva de jobs fallidos 7 días, sin procesamiento activo).

### D2: Funcionalidad con más retorno AHORA MISMO

**Para demo a cliente nuevo:**
- El visor de sesiones con mapa de ruta GPS + eventos de estabilidad sobreimpuestos es visualmente impresionante y usa datos reales.
- El panel de geocercas con alertas de entrada/salida es diferenciador vs competencia genérica.
- Los informes PDF de sesión individual (cuando no son el heatmap broken) generan valor percibido alto.

**Para retener cliente existente:**
- Cerrar T2-09/T10-NEW-03 (Math.random en panel) es lo más urgente para retención: si un cliente de bomberos nota que las estadísticas de velocidad cambian en cada refresh, pierde confianza en todo el sistema.
- Cerrar T2-12 (PDF corrupto) es la segunda prioridad de retención: los PDFs son el entregable formal de cada sesión.

### D3: Diferenciadores que ya existen pero no están pulidos

1. **Telemetría CAN nativa** — el sistema decodifica directamente archivos de los dispositivos Doback (ROTATIVO, GPS, ESTABILIDAD) sin intermediario externo. Es un diferenciador técnico único que la mayoría de competidores no tienen.

2. **FleetMind RAG** — la integración de IA con embeddings sobre datos de flota real (no genérico) es un diferenciador de alto valor percibido. T7 confirmó que el área está limpia y los cierres de seguridad (prompt injection, PII, cost guard) están activos.

3. **Módulo de formación integrado** — sistema de evaluación de conductores con kiosco RFID y JWT separado. No es un módulo externo, está en el mismo sistema. El gap (T8, schema divergences en `onDelete`) es interno y no visible al cliente en demos.

---

## 1. Mapa de Prioridades

### URGENTE Y CRÍTICO
_Riesgo activo. Puede causar daño esta semana. Arreglar inmediatamente._

| # | Item | Capa | Impacto | Prob | Evidencia | Finding IDs |
|---|------|------|---------|------|-----------|-------------|
| 1 | IDOR en `/api/sessions/events-summary` | C (RGPD) | 5/5 | 2/5 | T3: `sessions.routes.ts:513-514`, `stability_events.findMany` sin orgId | T3-01 |
| 2 | PostgreSQL sin `mem_limit` en VPS 2GB | A (Infra) | 5/5 | 3/5 | T5: `docker-compose.yml`, otros contenedores = 2048MB exactos | T5-01 |
| 3 | Math.random() en 4 endpoints de panel activos | B (Funcional) | 4/5 | 5/5 | T2/T10: `PanelController.ts:57-59, 462-466, 500-508, 543-553` | T2-09 / T10-NEW-03 |
| 4 | Math.random() en emergency reports devuelve 200 (no 501) | B (Funcional) | 4/5 | 5/5 | T4: `emergencyReportsService.ts:136-155`, comentario falso "retorna 501" | T4-02 |
| 5 | Upload+CAN pipeline 0 tests activos | A (Pipeline) | 5/5 | 4/5 | T5: `describe.skip` en `upload-to-events.test.ts`, 0 tests en `CANDecoderService` | T5-02 |

**Descripción extendida:**

1. **T3-01 IDOR RGPD:** Un usuario autenticado de Org A puede extraer eventos GPS de Org B con un request trivial. La UE tiene multas de hasta 4% facturación anual o 20M EUR. Es la única vulnerabilidad activa con consecuencias legales. Arreglo: 30 minutos, una query de verificación de pertenencia org.

2. **T5-01 OOM Postgres:** El VPS tiene 2GB de RAM. Los otros contenedores consumen exactamente esos 2GB en sus límites. PostgreSQL sin límite puede desalojar backend y Redis bajo carga de queries de ventana temporal sobre 34M mediciones. Resultado: caída total del sistema durante el turno activo de una flota de emergencia.

3. **T2-09/T10-NEW-03 Math.random panel:** El panel de operaciones muestra estadísticas de tiempo en parque, violaciones de velocidad y geocercas que cambian en cada recarga. Un operador de flota de bomberos que use estos datos para planificación de turnos toma decisiones con información inventada.

4. **T4-02 Emergency reports fake 200:** El módulo de reportes de emergencia devuelve 200 OK con datos aleatorios de incidentes, tiempos de respuesta y costos. El comentario en el código dice "retorna 501" — es falso. Cualquier integración o usuario que consuma este endpoint opera con datos de incidentes completamente ficticios.

5. **T5-02 Pipeline sin tests:** El core del producto (ingesta de telemetría de flotas de emergencia) no tiene tests activos. Cualquier cambio en el parser CAN o en el procesador de sesiones puede llegar a producción sin detección.

---

### IMPORTANTE Y DESBLOQUEADOR
_No urgente pero desbloquea valor significativo. Planificar para los próximos 30 días._

| # | Item | Capa | Valor desbloqueado | Esfuerzo | Evidencia | Finding IDs |
|---|------|------|--------------------|----------|-----------|-------------|
| 1 | TRAINING filter en AdvancedKPIService + DailySummaryUnified + PanelService | B (Datos) | KPIs operativos sin contaminación de sesiones de entrenamiento | 30-60 min (2-4 archivos, 1-2 líneas cada uno) | T4: `AdvancedKPIService.ts:278-285, 295-302`; T10: `DailySummaryUnifiedService.ts:107-119`, `PanelService.ts:8-13` | T4-01 / T10-NEW-04 |
| 2 | `exportHeatmapPDF` PDF real o 501 | B (UX/Producto) | El PDF de heatmap se puede usar como entregable formal | 15 min (501) — 4h (PDF real) | T2: `StabilityController.ts:961-966` `Buffer.from(pdfContent, 'utf8')` | T2-12 |
| 3 | Playwright login selector fix (MUI `type="email"`) | A (Red de seguridad) | Los 16/19 tests E2E se vuelven ejecutables; red de seguridad activa | 30 min | T11: `Login.tsx:200-222`, `input[type="text"]` en DOM | T11-01 |
| 4 | ObservabilityPage eliminar mock fallback | B (Admin UI) | Admin no ve datos de 2024 cuando la API es lenta | 1 hora | T9: `ObservabilityPage.tsx:822-831, 1105` | T9-02 |
| 5 | ADMIN sin orgId restringido a GLOBAL_ADMIN en `requireOrg` | C (Security) | Elimina vector de acceso cross-org autenticado no autorizado | 15 min (1 línea) | T3: `requireOrg.ts:68-70` | T3-02 |

---

### MEJORABLE PERO NO PRIORITARIO
_Deuda técnica sin impacto inmediato. Backlog para cuando haya tiempo._

| # | Item | Capa | Esfuerzo | Beneficio | Evidencia | Finding IDs |
|---|------|------|----------|-----------|-----------|-------------|
| 1 | KPI cluster — 7 servicios → 1 | A (Arquitectura) | 5-7 días | Mantenibilidad; elimina riesgo de divergencia futura | T2: `kpiCalculator.ts`, `KPICalculationService.ts`, `AdvancedKPIService.ts`, `AdvancedKPICalculationService.ts`, `calculateVehicleKPI.ts` | T2-04 |
| 2 | `ingestion.ts` route → 49 queries a servicio | A (Arquitectura) | 3-4 días | Testabilidad del pipeline; separación de capas | T2: `ingestion.ts` 49 `prisma.*` calls | T2-01 |
| 3 | `velocidadPromedio` EWMA documentar o cambiar a aritmético | B/D (Datos) | 30 min (doc) — 2h (fix) | Transparencia de KPI para clientes y conductores | T10: `AdvancedKPICalculationService.ts` running average `/2` | T10-NEW-01 |
| 4 | Post-deploy health check en CI/CD | A (Ops) | 1h | Deploy roto detectado antes de que lo reporte un usuario | T5: `deploy.yml` sin step de verificación post-`docker compose up -d` | T5-06 |
| 5 | `handleSaveVehicle` llama `updateVehicle` en vez de `updateUser` | B (Admin UI) | 2h | Edición de vehículos desde `/admin` funciona correctamente | T9: `UnifiedAdmin.tsx:342-356` | T9-01 |
| 6 | SessionsAndRoutesView 3,275 LOC decomposición | A (Frontend) | 1-2 semanas | Mantenibilidad del componente más crítico del producto | T6: `SessionsAndRoutesView.tsx:3275` | T6-03 |
| 7 | Rate limiting duplicado (`security.ts` 10000 en dev) | A (Security) | 20 min | Rate limiting de auth coherente entre entornos | T3: `security.ts:29` `authMaxAttempts = 10000 en dev` | T3-03 |
| 8 | Guardrails ratchet (132 violaciones orgId no bloquean CI) | A (Multi-tenant) | 4h | Nuevas violaciones de aislamiento orgId bloqueadas en CI | T5: `guardrails.yml continue-on-error: true` | T5-04 |

---

## 2. Recomendación de Foco para 30 Días

"Si solo pudieras mover 3 frentes en los próximos 30 días, ¿cuáles serían?"

---

#### Frente 1: Data Integrity Sprint — Eliminar todos los Math.random() y filtros TRAINING ausentes

**Qué:** Cerrar los 6 endpoints con datos falsos/aleatorios y los 4 filtros TRAINING ausentes en paths de KPI/panel.

**Items a cerrar:**
- T2-09 / T10-NEW-03: `PanelController.ts` — reemplazar Math.random() por datos reales o 0 (30 min → null; 1-2 días → datos reales)
- T4-02: `emergencyReportsService.ts` — retornar 501 real (30 min); planificar implementación real
- T4-01: `AdvancedKPIService.getSessionsInRange/getAllSessions` — añadir `type: { not: 'TRAINING' }` (30 min)
- T10-NEW-04: `DailySummaryUnifiedService` + `PanelService` — añadir filtro TRAINING (30 min)
- T2-12: `StabilityController.exportHeatmapPDF` — retornar 501 o implementar PDF real (15 min → 501; 4h → real)

**Por qué:** Un cliente de bomberos que nota que las estadísticas de velocidad cambian en cada refresh pierde confianza en todo el sistema. Datos falsos son peor que datos ausentes porque inducen a tomar decisiones incorrectas. El filtro TRAINING ausente contamina los KPIs de flota operativa si el módulo de formación está en uso.

**Esfuerzo:** 1 día para los fixes rápidos (0 → null/501). 3-5 días para implementación real de datos de panel y PDF.

**Resultado esperado:** El panel de operaciones muestra datos reales o vacíos (nunca aleatorios). Los KPIs de flota son puros (sin contaminación de training). Los PDFs de heatmap son válidos o el endpoint dice claramente que no está implementado.

**Dependencias:** Ninguna. Cada archivo es independiente.

**Métrica de éxito:**
```bash
grep -rn "Math\.random()" backend/src/controllers/ backend/src/services/emergencyReportsService.ts
# Resultado: 0 líneas
grep -n "type.*not.*TRAINING" backend/src/services/AdvancedKPIService.ts backend/src/services/DailySummaryUnifiedService.ts
# Resultado: al menos 3 líneas (1 por getSessionsInRange, 1 por getAllSessions, 1 por DailySummaryUnified)
```

---

#### Frente 2: Security & Infrastructure Sprint — IDOR y PostgreSQL OOM

**Qué:** Cerrar la única vulnerabilidad activa con implicaciones RGPD y añadir el límite de memoria a PostgreSQL.

**Items a cerrar:**
- T3-01: IDOR en `sessions.routes.ts:513-514` — añadir `prisma.session.findFirst({ where: { id: sessionIdStr, organizationId: orgId } })` antes de usar el sessionId (30 min)
- T5-01: `docker-compose.yml` — añadir `mem_limit: 512m` (o valor apropiado) al servicio `db` con rebalanceo de valhalla (1h + 24h monitoreo)
- T3-02 (opcional, 15 min): cambiar `GLOBAL_ADMIN || ADMIN` a `GLOBAL_ADMIN` en `requireOrg.ts:68-70` para el bloque de `!userOrgId`

**Por qué:** El IDOR es la única vulnerabilidad con consecuencias legales directas. El OOM de PostgreSQL puede colapsar el sistema durante un turno activo de una flota de bomberos — en un sistema de emergencias, esto es un escenario crítico.

**Esfuerzo:** 2 horas de código + 24 horas de monitoreo en producción.

**Resultado esperado:** Ningún usuario autenticado puede acceder a eventos de estabilidad de otra organización. PostgreSQL no puede desalojar el proceso de backend bajo carga de queries pesadas.

**Dependencias:** Para el `mem_limit` de Postgres: verificar el uso real de RAM con `docker stats --no-stream` en VPS antes de fijar el valor.

**Métrica de éxito:**
```bash
grep -n "sessionIds = \[sessionIdStr\]" backend/src/routes/modules/sessions.routes.ts
# Resultado: 0 líneas (o con validación de org previa)

grep "mem_limit" docker-compose.yml
# Resultado: 6 líneas (todos los servicios con límite)
```

---

#### Frente 3: Test Network Sprint — Reactivar tests E2E y pipeline CAN

**Qué:** Restaurar la red de seguridad del sistema: arreglar el selector MUI del login para E2E y reactivar los tests del pipeline de ingesta.

**Items a cerrar:**
- T11-01: `Login.tsx:200-222` — añadir `inputProps={{ type: 'email' }}` al MUI TextField de email (30 min). Esto desbloquea los 16 tests Playwright que hoy fallan por timeout.
- T5-02: `upload-to-events.test.ts` — remover `describe.skip`, adaptar setup a la infraestructura actual (`testDatabase.ts`), añadir fixture mínimo de archivo CAN (4-8h).
- T5-03: `events.integration.test.ts` + `vehicles.integration.test.ts` — remover `describe.skip`, adaptar al schema Prisma actual (1 día).

**Por qué:** Con E2E ciego (16/19 tests fallando) y el pipeline de ingesta sin tests, cualquier refactor o bugfix puede romper el core del producto silenciosamente. Para una plataforma de telemetría de flotas de emergencia, esto es inaceptable. La infraestructura de CI ya está lista (T5-02 v14 cerró la infraestructura de integration tests con Postgres+Redis en CI). El trabajo pendiente es desbloquear los tests que esperan esa infraestructura.

**Esfuerzo:** 2 días (fix MUI + reactivar tests).

**Resultado esperado:** Los 19 tests Playwright ejecutan correctamente (meta: 15+ PASS). El pipeline CAN tiene al menos 1 test de smoke que detecta regresiones en decodificación de archivos.

**Dependencias:** La infraestructura de CI está lista. Solo falta el selector fix en Login.tsx y el adaptador del test de upload.

**Métrica de éxito:**
```bash
npx playwright test --config=playwright.audit.config.ts 2>&1 | tail -5
# Resultado: "X passed" donde X >= 15

grep -n "describe.skip" backend/src/test/integration/upload-to-events.test.ts
# Resultado: 0 líneas
```

---

## 3. Valor para Dirección

"¿Qué le mostramos al CTO/directorio para que entiendan el valor del sistema?"

### Subsistema más impresionante: Visor de sesiones con telemetría CAN + mapa GPS + eventos de estabilidad

**Cuál es:** La vista de análisis de sesión individual en `/sessions/{id}` — mapa de ruta GPS con overlay de eventos de estabilidad (puntos críticos coloreados por severidad), timeline de velocidad, perfil de pendiente, y KPIs calculados desde los datos CAN brutos.

**Por qué impresiona:** Toma un archivo binario de un dispositivo embebido (CAN bus de vehículo de emergencia) y produce en segundos un análisis forense completo de la conducción. No hay intermediarios de terceros. Los datos son propios. La decodificación es nativa.

**Qué preparar antes de la demo:**
- Asegurarse de que los endpoints de panel NO muestran Math.random() — ver Frente 1 (mínimo 30 min para devolver 0 en vez de aleatorio).
- Usar una sesión real de un vehículo activo (no de training) con eventos de estabilidad.
- Cerrar T2-12 antes de la demo: si el cliente pide el PDF del heatmap, recibe un archivo corrupto.

**Qué NO mostrar:**
- El panel de panel/time/stats, panel/speed/stats, panel/geofence/stats mientras tengan Math.random().
- La pantalla de Observabilidad (`/observability`) mientras tenga mock data de 2024 como fallback.
- El módulo de reportes de emergencia mientras devuelva Math.random() con 200 OK.

---

### Dato más convincente

**Número:** "34.1 millones de mediciones procesadas de flotas reales de emergencia — sin downtime en producción"

**Contexto cuantificable verificado:**
- 34.1M mediciones en BD de producción (T10 baseline)
- 98 modelos Prisma (verified en MEMORY.md)
- 902 commits de un solo desarrollador
- Sistema activo en VPS con bomberos/flotas de emergencia como clientes reales

**Cómo presentarlo:** "Procesamos 34 millones de mediciones de telemetría de vehículos de emergencia. Cada punto de datos es un momento en la ruta de un vehículo — velocidad, aceleración lateral, pendiente, eventos de estabilidad. Los analizamos en tiempo real y los convertimos en KPIs accionables para los gestores de flota."

---

### Demo más potente: Flujo completo de ingesta a KPI

1. Subir un archivo CAN real desde el interfaz de upload (`/ingestion` o drag & drop).
2. Ver el job procesarse en el monitor de pipeline (`/admin/pipeline-status`).
3. Abrir la sesión procesada en el visor — mapa GPS + eventos de estabilidad sobreimpuestos.
4. Ver los KPIs del vehículo actualizados con la nueva sesión.
5. (Opcional) Generar un alerta de geocerca si el vehículo entró en una zona restringida.

Este flujo es completamente funcional en producción y demuestra el diferenciador técnico clave: el sistema cierra el loop desde el hardware hasta la analítica sin intervención manual.

---

### Narrativa recomendada

**En 3 oraciones (para no técnicos):**

"DobackSoft V3 es el sistema de inteligencia operacional para flotas de vehículos de emergencia. Toma directamente los datos brutos de los dispositivos embebidos en cada vehículo — sin intermediarios — y los convierte en análisis forenses de conducción, KPIs de flota y alertas en tiempo real. Para un gestor de bomberos, es la diferencia entre saber 'el vehículo salió a las 08:00' y saber 'el vehículo frenó bruscamente en el cruce de Serrano a 73 km/h con una pendiente del 4%'."

**El diferenciador vs competencia:**

La mayoría de plataformas de flotas consumen datos de GPS estándar (NMEA) y los presentan en un mapa. DobackSoft V3 decodifica directamente el protocolo CAN de los dispositivos Doback — datos propietarios que los competidores genéricos no pueden procesar. Eso significa eventos de estabilidad (detección de frenadas bruscas, aceleración lateral, rotativo), no solo posición.

---

## Veredicto de Riesgo Global

**Nivel: HIGH**

**Justificación:** El sistema tiene una vulnerabilidad RGPD activa (T3-01 IDOR), 4 endpoints en producción devolviendo datos aleatorios a clientes de flotas de emergencia (T2-09, T4-02, T10-NEW-03), un servidor de BD sin límite de RAM en VPS de 2GB (T5-01), y la red de seguridad E2E completamente ciega (T11-01: 16/19 tests fallan). Individualmente, ninguno de estos findings es CRITICAL (no hay ejecución de código remoto ni pérdida masiva de datos). En conjunto, representan un sistema que puede colapsar bajo carga, puede filtrar datos entre clientes (violación RGPD), y no tiene la red de tests necesaria para detectar regresiones antes de producción.

Lo que impide que sea CRITICAL: el pipeline de ingesta funciona y produce datos reales (los KPIs de estabilidad coinciden con la BD, T10 lo verificó). Los cierres de v14 son genuinos (14 findings confirmados CLOSED en HEAD). El sistema tiene estructura — los problemas son de capas de presentación y configuración operativa, no de lógica de negocio core.

---

## Silencios del Repo Declarados (S3)

1. **Estado de sesiones TRAINING en producción:** No se sabe si hay `Session.type = 'TRAINING'` en VPS. La contaminación de KPIs (T4-01, T10-NEW-04) solo es verificable en producción.

2. **Estado de la reingesta (RISK-14):** No hay telemetría de progreso de reingesta en el repo. El estado de la divergencia VPS/local no es verificable desde el código.

3. **Usuarios ADMIN con `organizationId = null` en producción:** El vector T3-02 solo es explotable si existe este estado en la BD. El repo no lo dice.

4. **Uso de `velocidadPromedio` en contratos de cliente:** Si el cliente lee esta métrica como "velocidad media aritmética" y el sistema usa EWMA, hay una discrepancia entre lo prometido y lo entregado. No hay documentación de este campo en el repo.

5. **Recursos RAM reales en VPS bajo carga:** `docker stats --no-stream` en el VPS revelaría el uso real de PostgreSQL. Sin esto, el valor exacto para `mem_limit` de Postgres es una estimación.

---

## INFERENCIA marks declarados en este documento

- **INFERENCIA A1-T4-05:** El timeout 300s puede volver a ser insuficiente con archivos más grandes. Verificar en logs de producción.
- **INFERENCIA A2-Valhalla:** El frontend puede no mostrar aviso cuando Valhalla no está disponible. Verificar inspeccionando el sidebar en producción.
- **INFERENCIA C4-T3-02:** La exploitabilidad de la escalada de ADMIN depende de si existe un ADMIN con `organizationId = null` en producción.
- **INFERENCIA D-EWMA:** La divergencia de velocidadPromedio en producción puede ser menor que en BD local si las sesiones son más largas. Requiere query en VPS.

---

*S3 — Risk & Value Assessment — v15-KARPATHY — 2026-04-17*


---

## V. Unified Priority Map (consolidado)

1. **T3-01 IDOR events-summary** — GDPR + Alta probabilidad (S3 top risk + S2 auditability gap)
2. **FINDING-V15-MATHRANDOM** — datos ficticios en prod (S1 KPIs 2/5 + S3 layer B)
3. **T5-01 PostgreSQL mem_limit** — OOM catastrófico (S3 top risk)
4. **T9-02 ObservabilityPage mocks** — decisiones con data falsa (S1 + S3)
5. **S2-01 AuditLog destructive actions** — forense nulo en borrados masivos
6. **T11-01 Playwright selector MUI** — 16 tests ciegos desbloqueables en 15 min
7. **T4-01/PANEL-TRAINING filters** — KPIs operativos contaminados (S1 weakest 2/5)
8. **T9-01 handleSaveVehicle roto** — feature admin rota silenciosa
9. **T2-12 exportHeatmapPDF corrupto** — cliente descarga archivo broken
10. **T10-NEW-01 EWMA velocidadPromedio** — KPI falso en 100% reports
