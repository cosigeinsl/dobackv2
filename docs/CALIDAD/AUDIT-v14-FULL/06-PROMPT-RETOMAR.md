# Prompt de retomada — Audit v14

Copialo tal cual en la próxima sesión para arrancar sin perder contexto.

---

## PROMPT (copiar desde la siguiente línea)

```
Contexto: estoy en el repo dobackv2 (DobackSoft V3, multi-tenant fleet
telemetry platform). Estás trabajando conmigo en el Audit v14-FULL.

ESTADO ACTUAL (verificar con engram primero):
- Rama: main. Todo pushed.
- 48/70 findings cerrados (69%).
- Sprint 1: 17/17 ✅. Sprint 2: 14/14 ✅. Sprint 3: 1.5/6.
- CI verde y bloqueante (Postgres + Redis + mocks + --forceExit).

ACCIONES QUE DEBÉS HACER ANTES DE CUALQUIER COSA:
1. mem_context con project "dobackv2" → recuperar contexto de sesiones previas.
2. mem_search "audit/v14" para traer el estado detallado de findings.
3. Leer docs/CALIDAD/AUDIT-v14-FULL/05-SESSION-2026-04-16-17.md para el
   recorrido didáctico de la sesión anterior.
4. Leer docs/CALIDAD/AUDIT-v14-FULL/02-CLOSURE-PLAN.md para el estado
   por finding con line references al código.
5. git log --oneline -15 para ver los commits recientes.

PENDIENTE DEL AUDIT v14:

Sprint 3 refactors grandes (cada uno es sesión dedicada):
- T2-01: backend/src/routes/ingestion.ts (1995 LOC) → IngestionController
  + IngestionService. Estimate 3-5 días. Empezar identificando
  los bloques extraíbles (handlers agrupados por dominio).
- T6-02 resto: frontend/src/components/sessions/SessionsAndRoutesView.tsx
  (3275 LOC tras cleanup inicial). La sesión anterior extrajo 3 types a
  sessionsAndRoutesTypes.ts y borró SessionsAndRoutesViewRefactored.tsx
  (dead code). Falta extraer subcomponentes y hooks. Estimate 3-5 días.
- T11-04: 4 componentes nav (Navigation.tsx + Layout.tsx + SimpleNav +
  mega-menu) → 1 unificado. 2-3 días. Requiere decisión de producto
  (qué menú se queda de referencia).
- T11-05: MUI+Tailwind 687 instancias de !important cleanup. 3-4 días.
  NO es search/replace — requiere diseñar design system primero que
  decida qué tokens/utilities usar. 
- T12-04: OpenAPI body schemas top 20 endpoints. 2-3 días. Automatizable
  con zod-to-openapi si las rutas adoptan Zod.

Sprint 2 residual:
- T2-04: @deprecated tags ya están en calculateVehicleKPI.ts,
  KPICalculationService.ts, kpiCalculator.ts. FALTA migrar 15+
  consumidores: PDFExportController, routes/kpiCalculation.ts,
  scripts/calculateAllKPI.ts, kpis/* re-exports. Estimate 1-2 días.

Sprint 3 residual:
- T5-06 resto: el scanner de orgId (170 falsos positivos) es regex-based
  y frágil. Intento de tuning en sesión previa lo empeoró de 170 a 174.
  Solución real: refactor AST-based con ts-morph. 1-2 días.

EXTERNO EN PARALELO (otro agente):
- RISK-13 CRITICAL: 84% archivos raw 41.21 no ingiridos. Pérdida de
  datos real al cliente. Está siendo atacado por otro agente.
- RISK-14 HIGH: BDs local y VPS divergen. 0 sesiones en común.
  Mismo agente.

INFRA CI (lograda, no tocar sin razón):
- .github/workflows/ci.yml: Postgres + Redis services
- backend/jest.config.js: moduleNameMapper uuid → shim CJS
- backend/jest.setup.ts: puppeteer mock global + afterAll teardown
  vía require.cache
- backend/src/services/ReportQueueService.ts: export closeReportQueue()
- backend/src/services/fleetmind/FleetMindQueueService.ts: export
  closeFleetMindQueue()
- backend/src/test/utils/uuid-shim.ts: shim crypto.randomUUID
- scripts/guardrails/tsconfig.json: types [node, jest] + moduleDetection
  "force" + ignoreDeprecations + typeRoots a backend/node_modules/@types

REGLAS DEL PROYECTO (ver CLAUDE.md para detalle):
- Multi-tenant: solo usar req.orgId, nunca req.query.organizationId
- Auth: authenticate + requireOrg, orden obligatorio
- Frontend URLs: siempre frontend/src/config/api.ts, nunca hardcoded
- Logging: backend Winston logger, frontend utils/logger
- TypeScript: evitar : any sin justificación
- Prisma: schema en prisma/schema.prisma raíz, no en backend/
- Puertos: backend 9998, frontend 5174
- Nunca --no-verify, nunca force-push a main sin pedir

MI PREFERENCIA DE TRABAJO:
- Voseo rioplatense si hablo español, mismo tono si hablo inglés
- Cerrar things, no acumularlas — architect of closure
- NO over-engineering: propuestas de 2-3 archivos antes que frameworks
- Verificar con código real antes de afirmar nada ("dejame verificar")
- Nunca afirmar sin evidencia — si hay duda, investigar
- Proponer alternativas con tradeoffs cuando sea relevante
- Nunca commitear sin pedir, nunca pushear sin pedir
- Cuando digo "tomá el control" o "sigue", autonomía total: commits,
  push, decisiones. Si CI rompe, revert inmediato y seguir.

QUÉ HARÍA YO (recomendación autónoma si no me das dirección explícita):

Prioridad 1: Preguntar si RISK-13/14 siguen activos con el otro agente.
  Si sí, NO tocar datos/schema/KPI engine para no generar conflictos.

Prioridad 2 (si RISK-13/14 cerrado):
  - T2-04 KPI consumers migration (1-2d) — ataca deuda semántica core
  - T5-06 scanner AST refactor (1-2d) — convierte guardrails scan en
    gate real, cierra T5-06 del todo

Prioridad 3 (refactors de calidad cuando producto lo pida, no antes):
  - T2-01, T6-02 resto, T11-04, T11-05, T12-04

Para arrancar decime por cuál o yo decido según RISK-13/14 status.
```

---

## Cómo usarlo

1. Abrir una nueva sesión en este repo.
2. Pegar el bloque entre ``` al agente.
3. Dejarlo correr el `mem_context` y `mem_search` primero.
4. Te va a proponer por dónde arrancar.

---

## Archivos clave a tener a mano

- `docs/CALIDAD/AUDIT-v14-FULL/01-FINDINGS.md` — detalle de los 70 findings
- `docs/CALIDAD/AUDIT-v14-FULL/02-CLOSURE-PLAN.md` — estado + line references
- `docs/CALIDAD/AUDIT-v14-FULL/03-STRATEGIC-DIAGNOSIS.md` — diagnóstico
- `docs/CALIDAD/AUDIT-v14-FULL/05-SESSION-2026-04-16-17.md` — recorrido didáctico
- `docs/CALIDAD/AUDIT-v14-FULL/RISK-REGISTER.md` — 22 aceptados + RISK-13/14 CRITICAL
- `docs/CALIDAD/AUDIT-v14-FULL/04-DATA-INTEGRITY-AUDIT.md` — contexto RISK-13/14 (en paralelo)
- `CLAUDE.md` raíz — reglas del proyecto
- `AGENTS.md` raíz — reglas multi-tenant y DoD

---

*Prompt armado 2026-04-17 tras cierre de Sprint 2 al 100%.*
