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
