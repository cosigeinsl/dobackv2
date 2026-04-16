# Prompt de retomada — Audit v14 (después de la reingesta)

Copialo tal cual en la próxima sesión para arrancar sin perder contexto.

---

## PROMPT (copiar desde la siguiente línea)

```
Contexto: estoy en el repo dobackv2 (DobackSoft V3, multi-tenant fleet
telemetry platform). Estás trabajando conmigo en el Audit v14-FULL.

ESTADO ACTUAL (verificar con engram primero):
- Rama: main. Todo pushed. Último commit: 2ae29622 (scanner tuning).
- 48/70 findings cerrados (69%).
- Sprint 1: 17/17. Sprint 2: 14/14 ✅. Sprint 3: 1.5/6.
- CI verde y bloqueante (Postgres + Redis + mocks + --forceExit + coverage=false).
- Trello card de entregable: https://trello.com/c/mRbnB294
  (lista "Desarrollo - Antonio" en el board 69dc641ff6024d7b28eb7649)

ACCIONES PRIMERAS:
1. mem_context con project "dobackv2" → recuperar contexto de sesiones previas.
2. mem_search "audit/v14" para traer estado detallado.
3. Leer docs/CALIDAD/AUDIT-v14-FULL/05-SESSION-2026-04-16-17.md (recap).
4. Leer docs/CALIDAD/AUDIT-v14-FULL/02-CLOSURE-PLAN.md (estado por finding).
5. Leer docs/entregables/2026-04-17-audit-v14-closure.md (resumen ejecutivo).
6. git log --oneline -15 para ver commits recientes.

ESTADO DE LA REINGESTA (RISK-13/14):
Antes de tocar KPI engine o sessions, verificar con el usuario si la
reingesta masiva del otro agente terminó. RISK-13 era 84% archivos raw
41.21 no ingiridos. RISK-14 BDs local/VPS divergentes. Si sigue en curso,
evitar T2-04 y cualquier trabajo que toque data integrity.

PENDIENTE DEL AUDIT v14:

PRIORIDAD 1 — cerrable 1-2d, seguro (no toca datos):
- T5-06 resto — auditar manualmente los 132 orgId candidates del scanner
  AST nuevo. Por cada uno:
    a) Bug real: agregar organizationId al where
    b) Falso positivo: agregar // GUARDRAILS:SAFE: <razón>
    c) Nueva tabla global: agregar a ORG_LESS_TABLES en el scanner
  Objetivo: bajar a 0 y retirar continue-on-error del scan step.
  Con eso T5-06 cierra al 100%.

PRIORIDAD 2 — esperar RISK-13/14:
- T2-04 resto — migrar 15+ consumidores de services @deprecated:
    * PDFExportController → advancedVehicleKPI shape
    * routes/kpiCalculation.ts → kpi/KPIEngine
    * scripts/calculateAllKPI.ts → AdvancedKPICalculationService
    * kpis/* re-exports de KPIsCalculatorService
  1-2d. Riesgo: toca KPI core.

PRIORIDAD 3 — refactors grandes (sesión dedicada con producto):
- T2-01 backend/src/routes/ingestion.ts (1995 LOC) → IngestionController
  + IngestionService. 3-5d.
- T6-02 resto frontend/src/components/sessions/SessionsAndRoutesView.tsx
  (3275 LOC tras cleanup previo). Sesión anterior extrajo 3 types a
  sessionsAndRoutesTypes.ts y borró SessionsAndRoutesViewRefactored.tsx.
  Falta extraer subcomponentes y hooks. 3-5d.
- T11-04 4 nav components (Navigation + Layout + SimpleNav + mega-menu)
  → 1 unificado. 2-3d. Requiere decidir componente de referencia.
- T11-05 MUI+Tailwind 687 instancias de !important cleanup. 3-4d.
  NO es search/replace — requiere diseñar design system primero.
- T12-04 OpenAPI body schemas top 20 endpoints. 2-3d. Posible con
  zod-to-openapi si las rutas adoptan Zod.

INFRA CI (lograda, no tocar sin razón):
- .github/workflows/ci.yml: Postgres + Redis services
- backend/jest.config.js: moduleNameMapper uuid → shim CJS; ratchet
  coverage (branches 19 / functions 46 / lines 39 / statements 36)
- backend/jest.setup.ts: puppeteer + puppeteer-core mock + afterAll
  teardown vía require.cache
- backend/src/services/ReportQueueService.ts: export closeReportQueue()
- backend/src/services/fleetmind/FleetMindQueueService.ts: export
  closeFleetMindQueue()
- backend/src/test/utils/uuid-shim.ts: shim crypto.randomUUID
- scripts/guardrails/tsconfig.json: types [node, jest] + moduleDetection
  "force" + ignoreDeprecations + typeRoots backend/node_modules/@types
- scripts/guardrails/scanners/scan-organization-id.ts: AST con
  TypeScript compiler API — 132 candidatos, ORG_LESS_TABLES verificado
  contra schema, update/delete by id exemption, org-helper detection,
  nested org pattern.

REGLAS DEL PROYECTO (CLAUDE.md):
- Multi-tenant: solo req.orgId, nunca req.query.organizationId
- Auth: authenticate + requireOrg (orden obligatorio)
- Frontend URLs: siempre config/api.ts, nunca hardcodeado
- Logging: backend Winston logger, frontend utils/logger
- TypeScript: evitar : any sin justificación
- Prisma: schema en prisma/schema.prisma raíz (NO en backend/)
- Puertos: backend 9998, frontend 5174
- Nunca --no-verify, nunca force-push a main
- Nunca commit/push sin pedir (excepto cuando digo "tomá el control")

MI PREFERENCIA DE TRABAJO:
- Voseo rioplatense si hablo español (tono Gentleman.Dots)
- Cerrar things, architect of closure — exit criteria > perfección
- NO over-engineering: 2-3 archivos antes que frameworks
- Verificar con código real antes de afirmar ("dejame verificar")
- Nunca afirmar sin evidencia — si hay duda, investigar
- Proponer alternativas con tradeoffs cuando relevante
- Cuando digo "tomá el control" o "sigue": autonomía total, commits,
  push, decisiones. Si CI rompe, revert inmediato y seguir.

TRELLO + ENTREGABLES:
- Sistema de entregables en docs/entregables/
- Trello board: 69dc641ff6024d7b28eb7649
- Lista "Desarrollo - Antonio": 69dc8e58839b775e92642acd
- Credenciales en backend/.env.trello
- Script base: scripts/trello-deliverables-sync.ts

QUÉ HARÍA YO (recomendación autónoma si no me das dirección):

1. Preguntar: ¿la reingesta terminó? Estado de RISK-13/14.
2. Si sí:
   a) Primera sesión: T5-06 audit de 132 orgId candidates (1-2d).
      Retiro continue-on-error del scan. Cierra T5-06 100%.
   b) Siguiente: T2-04 migración consumidores KPI (1-2d).
3. Si no: NO tocar datos/schema/KPI. Opciones:
   a) Refactor T6-02 resto incremental (sin tocar lógica de datos)
   b) Documentación T12-04 OpenAPI si rutas adoptan Zod
4. Refactors grandes (T2-01, T11-04, T11-05) solo con input de producto.

Para arrancar decime:
(a) Estado de la reingesta
(b) Por cuál finding, o autonomía total
```

---

## Cómo usarlo

1. Abrir una nueva sesión en este repo.
2. Pegar el bloque entre ``` al agente.
3. Dejarlo correr el `mem_context` y `mem_search` primero.
4. Te va a proponer por dónde arrancar según RISK-13/14 status.

---

## Archivos clave a tener a mano

- `docs/CALIDAD/AUDIT-v14-FULL/01-FINDINGS.md` — detalle de los 70 findings
- `docs/CALIDAD/AUDIT-v14-FULL/02-CLOSURE-PLAN.md` — estado + line references
- `docs/CALIDAD/AUDIT-v14-FULL/03-STRATEGIC-DIAGNOSIS.md` — diagnóstico
- `docs/CALIDAD/AUDIT-v14-FULL/05-SESSION-2026-04-16-17.md` — recap didáctico
- `docs/CALIDAD/AUDIT-v14-FULL/RISK-REGISTER.md` — 22 aceptados + RISK-13/14
- `docs/CALIDAD/AUDIT-v14-FULL/04-DATA-INTEGRITY-AUDIT.md` — contexto RISK-13/14
- `docs/entregables/2026-04-17-audit-v14-closure.md` — entregable completo
- `CLAUDE.md` raíz — reglas del proyecto
- `AGENTS.md` raíz — reglas multi-tenant y DoD

---

## Tarjeta Trello

- **URL:** https://trello.com/c/mRbnB294
- **Board:** DobackSoft V3
- **Lista:** Desarrollo - Antonio
- **ID tarjeta:** 69e16edf2c1c545e20864977
- **Título:** [AUDIT v14] Sprint 2 CLOSED — 48/70 findings (69%)

---

*Prompt armado 2026-04-17 tras cierre de Sprint 2 al 100% y scanner AST tuning.*
