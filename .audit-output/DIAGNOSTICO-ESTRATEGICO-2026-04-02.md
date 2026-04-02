# Diagnostico Estrategico — DobackSoft V3
## Para Direccion | audit-dobacksoft v7.1-STRATEGIC | 2026-04-02

---

## I. Resumen para Direccion

DobackSoft V3 es una plataforma tecnicamente ambiciosa con ingenieria real: multi-tenant, pipeline de estabilidad genuino, reportes PDF, alertas WebSocket en tiempo real, map-matching con Valhalla. **El motor central funciona.** Las sesiones se ingestan, los eventos se detectan, los reportes se generan.

**El problema no es que no funcione. El problema es que varias piezas criticas estan scaffoldeadas — empezadas, conectadas a las interfaces correctas — pero no completadas. Y fallan silenciosamente.**

### Estado actual en numeros:
- **Score tecnico:** 4.2/10 (mejora desde 3.6/10 hace 1 dia)
- **Score de madurez promedio:** 3.1/5 por subsistema
- **Score de auditabilidad:** 5.8/10
- **Findings totales:** 57 (11 CRITICAL, 25 HIGH, 15 MEDIUM, 6 LOW)

### El mayor riesgo:
**El codigo se despliega a produccion sin pasar un solo test.** El pipeline de CI y el de deploy son independientes. Esto es corregible en 1 hora.

### La mayor oportunidad:
**CAN data ya fluye por el pipeline de ingesta.** El schema esta listo. El servicio de eventos ya tiene un `canMap` esperando datos. Solo falta el decoder — un servicio de 24 lineas actualmente stub. Completar esto mueve DobackSoft de "telemetria GPS + acelerometro" a "telemetria completa de bus vehicular."

---

## II. Assessment de Madurez por Subsistema (S1)

| # | Subsistema | Madurez | Prod Ready | Riesgo | Valor |
|---|-----------|---------|------------|--------|-------|
| 1 | Dashboard | 3/5 | PARCIAL | ALTO | ALTO |
| 2 | Ingesta/Upload (inc. CAN) | 3/5 | PARCIAL | CRITICO | ALTO |
| 3 | Eventos de estabilidad | 4/5 | PARCIAL | MEDIO | ALTO |
| 4 | KPIs | 2/5 | NO | CRITICO | ALTO |
| 5 | Geocercas | 3/5 | PARCIAL | MEDIO | MEDIO |
| 6 | Alertas | 3/5 | PARCIAL | MEDIO | ALTO |
| 7 | Reportes/PDF | 3/5 | PARCIAL | MEDIO | MEDIO |
| 8 | AI/FleetMind | 2/5 | NO | ALTO | ALTO |
| 9 | Command Center | 4/5 | PARCIAL | BAJO | ALTO |
| 10 | Velocidad (Valhalla) | 2/5 | NO | ALTO | MEDIO |
| 11 | Lens/Configuracion | 4/5 | PARCIAL | BAJO | ALTO |
| 12 | Training/Evaluacion | 4/5 | PARCIAL | MEDIO | MEDIO |
| 13 | Admin/Usuarios | 4/5 | PARCIAL | BAJO | MEDIO |

### Lo que PARECE maduro pero NO lo esta:
1. **KPIs (2/5)** — 11+ servicios crean ilusion de completitud, pero 7 implementaciones de Haversine con distintas unidades producen resultados divergentes. La formula deprecated de rotativo tiene 4 bugs documentados inline y sigue en produccion.
2. **AI/FleetMind (2/5)** — FleetMind (RAG real) funciona, pero AIController tiene 7 endpoints mock que el frontend consume como si fueran reales. Chat sessions con timestamps de 2024.
3. **CAN en Ingesta** — Pipeline "acepta" CAN files y los marca COMPLETED, pero el decoder es un stub de 24 lineas. Los datos se descartan silenciosamente.

### Lo que esta MAS maduro de lo que parece:
1. **Command Center (4/5)** — WebSocket + Redis + service architecture limpia. JWT/API-key dual auth, heartbeat, limites por org. Listo para produccion.
2. **Training (4/5)** — 43 endpoints, JWT separado, kiosk RFID, PDF export, override de evaluaciones, audit log. Modulo mas completo del sistema.
3. **EventDetectorWithGPS** — 1,890 lineas con coeficientes calibrados contra 332K muestras reales, reconstruccion SI, deteccion por episodios, integracion con Lens.

---

## III. Analisis de Auditabilidad (S2)

**Score de Auditabilidad: 5.8/10**

| # | Pregunta | Respuesta | Riesgo |
|---|----------|-----------|--------|
| 1 | Se puede reconstruir una evaluacion pasada? | PARCIAL | ALTO — snapshots existen pero estan vacios {} |
| 2 | Se separa dato crudo de dato calculado? | PARCIAL | CRITICO — EventSnapshot model NO existe en schema |
| 3 | Hay historial de reglas y configuracion? | SI | BAJO — versionado de Lens y reglas es solido |
| 4 | Hay trazabilidad extremo a extremo? | PARCIAL | ALTO — KPIs no tienen link a eventos fuente |
| 5 | Existe audit log completo? | PARCIAL | MEDIO — sin inmutabilidad a nivel DB |
| 6 | El sistema puede explicar un resultado? | PARCIAL | ALTO — PDF no incluye resultado ni umbrales |

### Top 3 gaps mas peligrosos:

**1. EventSnapshot model no existe en Prisma schema**
El servicio `EventSnapshotService.ts` llama `prisma.eventSnapshot.create()` pero el modelo no esta en el schema. Cada llamada lanza error runtime. La regeneracion de eventos (operacion comun) destruye datos historicos sin snapshot previo.

**2. rulesSnapshot y inputSnapshot siempre vacios en evaluaciones automaticas**
Los campos existen en el schema pero `TrainingExamService` escribe `{}` en ambos. Ninguna evaluacion automatica tiene registro de que reglas se aplicaron.

**3. Campos de trazabilidad referenciados en codigo pero ausentes del schema**
`stabilityEventIds`, `lensSnapshot`, `speedViolationIds`, `supersededById` usados en `auditTrailController` pero no existen en `SessionEvaluation`. Staleness detection siempre retorna `false`.

### Roadmap de auditabilidad:
1. **Sprint 1 (1 dia):** Schema fixes — agregar EventSnapshot model, enum, campos faltantes a SessionEvaluation
2. **Sprint 2 (1 dia):** Fix evaluateAndPersistSession — poblar rulesSnapshot e inputSnapshot
3. **Sprint 3 (4h):** Fix regeneration snapshot coverage
4. **Sprint 4 (4h):** Agregar resultado/umbrales al PDF
5. **Sprint 5 (1h):** DB trigger de inmutabilidad en audit logs

---

## IV. Riesgo y Valor (S3)

### Mapa de Prioridades

#### URGENTE Y CRITICO — riesgo activo HOY
1. **Deploy sin CI gate** — 1 hora de fix. Codigo roto llega a prod.
2. **AuthController.register org injection** — 2 horas. Vector de inyeccion multi-tenant.
3. **AlertWebSocket broadcast sin org filter** — 1 dia. Leak cross-tenant de alertas.
4. **oauthMiddleware stub** — 30 min. Acepta cualquier token.

#### IMPORTANTE Y DESBLOQUEADOR — no urgente pero desbloquea valor
5. **Haversine consolidation** — 4 dias. Reportes reproducibles y auditables.
6. **processPendingJobs pagination** — 2 dias. Produccion estable bajo carga.
7. **Mock data cleanup** — 5 dias. Demos honestas, observabilidad real.
8. **Lens regeneration historica** — 5 dias. Auditoria de evaluaciones integra.
9. **EventSnapshot schema** — 1 dia. Snapshots funcionales.

#### MEJORABLE PERO NO PRIORITARIO
10. TypeScript strict:true migration (3-4 semanas)
11. IngestionService decomposition (2-3 semanas)
12. MUI version alignment (3 dias)

---

## V. Foco 30 Dias — Las 3 Prioridades

### Semana 1: Cerrar el Pipeline (3 dias)
- Wire deploy.yml a CI como gate
- Eliminar AuthController.register
- Auditar AlertWebSocket.broadcast()
- Eliminar oauthMiddleware
- WebSocket JWT con algorithms: ['HS256']
- **Resultado:** Safety net real. Cada fix posterior aterriza con proteccion.

### Semanas 2-3: Hacer los Numeros Confiables (10 dias)
- Haversine canonico unico (reemplazar 7 implementaciones)
- processPendingJobs con paginacion
- Observability con datos reales
- findSessionById con organizationId guard
- **Resultado:** Reportes defendibles. KPIs coherentes entre vistas.

### Semana 4: Completar CAN (8-10 dias)
- Implementar CANDecoderService real
- Integrar con IngestionService
- Verificar StabilityEventService.canMap
- **Resultado:** Telemetria completa de bus vehicular. Diferenciador competitivo.

---

## VI. Narrativa de Valor — Para Direccion

**30 dias. 3 desarrolladores.**

La plataforma pasa de "scaffold impresionante con gaps estructurales" a "comercialmente defendible, tecnicamente completa, y lista para expansion de flotas."

Los riesgos documentados son reales — pero ninguno es un callejon sin salida arquitectonico. Las fundaciones son solidas. El trabajo es TERMINAR lo que se empezo.

Los 3 subsistemas con mayor ROI si se completan:
1. **KPI consolidation** — hace que cada reporte sea auditable
2. **AI/FleetMind mock cleanup** — FleetMind funciona DE VERDAD, solo falta limpiar los mocks del controller
3. **CAN pipeline** — diferenciador competitivo que ningun competidor GPS-only tiene

---

*Auditoria realizada con audit-dobacksoft v7.1-STRATEGIC*
*10 agentes: T1-T5 (capa tecnica) + S1-S3 (capa estrategica) + A0 (orquestador)*
*57 findings totales | Score tecnico 4.2/10 | Madurez 3.1/5 | Auditabilidad 5.8/10*
