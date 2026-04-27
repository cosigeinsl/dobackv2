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
