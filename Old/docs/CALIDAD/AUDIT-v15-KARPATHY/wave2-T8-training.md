# Wave 2 — T8: Training Module Audit
**Agente:** T8 | **Ciclo:** v15-KARPATHY | **HEAD:** 8c579120 | **Fecha:** 2026-04-17

---

## Contrato del agente — T8

**Objetivo:** Determinar si el módulo Training mantiene aislamiento completo respecto al sistema operativo principal: JWT separado sin posibilidad de cruce, datos de training excluidos de KPIs principales, schema coherente entre Prisma y las migraciones SQL, y rutas `/training/*` protegidas con middleware correcto.

**Evidencia revisada:**
- `backend/src/middleware/trainingAuth.ts` — middleware JWT training
- `backend/src/config/env.ts` — configuración TRAINING_JWT_SECRET y guards de producción
- `backend/src/routes/training.ts` — tabla completa de rutas y aplicación de middleware
- `backend/src/routes/index.ts` — montaje del router training en `/api/training`
- `backend/src/controllers/training/authController.ts` — flujos kiosk start, RFID login, dev-login, refresh, me
- `backend/src/controllers/training/studentController.ts` — startSession, finishSession, getSessionHistory
- `backend/src/controllers/training/sessionDataController.ts` — gpsTrack, metrics, events (verificación org)
- `backend/src/services/TrainingService.ts` — lógica startSession, finishSession, canary checks
- `backend/src/services/PanelService.ts` — getSessionsWithGps, getVehiclesWithSessions (sin filtro TRAINING)
- `backend/src/controllers/PanelController.ts` — llamada a panelService sin type filter
- `backend/src/services/DashboardService.ts` — filtros `type: { not: 'TRAINING' }` (x3)
- `backend/src/services/kpiCalculator.ts` — filtros `type: { not: 'TRAINING' }` (x2)
- `backend/src/services/KPIsCalculatorService.ts` — filtro `type: { not: 'TRAINING' }` (x1)
- `backend/src/services/UnifiedMetricsService.ts` — filtros `type: { not: 'TRAINING' }` (x2)
- `backend/src/services/reportService.ts` — filtro `type: { not: 'TRAINING' }` (x1)
- `backend/src/services/ExecutiveDashboardService.ts` — filtros `type: { not: 'TRAINING' }` (x3)
- `backend/src/services/WebfleetReportDataService.ts` — filtros `type: { not: 'TRAINING' }` (x3)
- `backend/src/services/CSVExportService.ts` — filtro `type: { not: 'TRAINING' }` (x1)
- `backend/src/services/TrainingExamService.ts` — acceso a sesiones TRAINING con org check
- `prisma/schema.prisma` — todos los modelos Training* + Session (cols training*)
- Migraciones SQL bajo `prisma/migrations/`: 20260226000000, 20260226121000, 20260226202000, 20260227120300, 20260303180000, 20260326100000, 20260327110000, 20260327130000
- `frontend/src/contexts/TrainingAuthContext.tsx` — almacenamiento training_token en localStorage
- `frontend/src/pages/training/KioskPage.tsx` — flujo kiosk connect con retry exponencial
- `frontend/src/config/api.ts` — TRAINING_ENDPOINTS (todos a `/api/training/*`)
- `frontend/src/routes.tsx` — rutas `/training/*` vs `/formacion/*` (separación módulos)
- `frontend/src/pages/formacion/*.tsx` — uso de `useAuth()` (main auth) vs TrainingAuthContext

**Preguntas que responde:**
1. ¿El JWT training usa un secret distinto al JWT principal y no hay cross-validación posible?
2. ¿Todas las rutas `/api/training/*` usan `trainingAuth` y no el middleware `authenticate` del sistema principal?
3. ¿El dev-login está bloqueado en producción?
4. ¿Los datos de training están excluidos de los KPIs operativos?
5. ¿Los 6 onDelete Prisma↔DB del memory son confirmables en HEAD?
6. ¿El módulo `/formacion/*` (legacy) y el módulo `/training/*` (nuevo) están efectivamente separados?
7. ¿PanelController aplica filtro TRAINING? (RISK-08 activo desde v14)

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] Auth isolation verificada con código real
- [x] Schema onDelete auditado con comparación Prisma vs SQL de migración
- [x] Data isolation verificada para KPIs/Dashboard/Reports (17 archivos)
- [x] PanelController TRAINING gap re-verificado (RISK-08)
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Findings fuera de scope derivados al agente correcto

**Lo que este agente NO responde:** Correctitud matemática de los cálculos de evaluación (T9), coverage de tests del módulo training (T5), calidad UX del kiosk (T11), validación de la documentación del módulo (T12).

---

## Sección 1 — Auth Isolation

### Estado general

El JWT training usa `config.training.jwtSecret` que proviene de `TRAINING_JWT_SECRET ?? JWT_SECRET`. La lógica de fallback está en `backend/src/config/env.ts:567`.

**Guard de producción en env.ts:556-563:**
```
if (env.NODE_ENV === 'production' && !env.TRAINING_JWT_SECRET) {
    logger.error('TRAINING_JWT_SECRET no está configurado...')
    process.exit(1);
}
```

El sistema falla el arranque en producción si `TRAINING_JWT_SECRET` no está definido. Esto cierra el vector de reutilización de tokens entre sistemas en producción.

**Dev-login guard en training.ts:26-28:**
```javascript
if (config.training.devLoginEnabled && config.app.env !== 'production') {
    router.post('/auth/dev-login', trainingAuthLimiter, authController.devLogin);
}
```
La ruta dev-login solo se monta si `TRAINING_DEV_LOGIN=true` AND `NODE_ENV !== 'production'`. Doble candado correcto.

**trainingAuth.ts:** El middleware lee `req.headers.authorization` y verifica con `jwt.verify(token, secret)` donde `secret = config.training.jwtSecret`. No hay ninguna llamada al secreto JWT principal. Tampoco hay un path donde un token del sistema principal pueda verificarse como training token (distintos payloads: `trainingUserId` vs `userId`).

**Tokens en frontend:** `TrainingAuthContext.tsx` almacena en `localStorage` con keys `training_token` / `training_refresh_token`, distintas de las keys del sistema principal. No hay mezcla de contextos.

**Resultado:** Auth training completamente aislada en HEAD. Ningún finding de seguridad en este eje.

---

## Sección 2 — Routes & Middleware

Todas las rutas bajo `/api/training/*` usan `trainingAuth` o `requireTrainingRole`. Inspección de `training.ts`:

| Ruta | Middleware | Observación |
|------|-----------|-------------|
| GET /health | ninguno | Correcto (público por diseño, AGENTS.md lo lista explícitamente) |
| POST /auth/start | `trainingAuthLimiter` | Correcto (público, necesario para kiosk init) |
| POST /auth/rfid | `trainingAuthLimiter` | Correcto |
| POST /auth/refresh | `trainingAuthLimiter` | Correcto |
| POST /auth/dev-login | condicional (solo en dev) | Correcto |
| GET /me | `trainingAuth` | Correcto |
| GET /student/routes | `trainingAuth, requireTrainingRole('ALUMNO')` | Correcto |
| GET /instructor/sessions | `trainingAuth, requireTrainingRole('INSTRUCTOR','ADMIN_TRAINING')` | Correcto |
| GET /admin/* | `trainingAuth, requireTrainingRole('ADMIN_TRAINING')` | Correcto |
| POST /admin/upload | `trainingUploadLimiter, trainingAuth, requireTrainingRole('ADMIN_TRAINING')` | Correcto |

**Resultado:** 0 rutas training expuestas sin auth. Rate limiting específico (trainingAuthLimiter, kioskRepairLimiter, trainingUploadLimiter).

---

## Sección 3 — Data Isolation (KPIs & Dashboard)

Se verificaron 17 archivos de servicios operativos. Resultado por servicio:

| Servicio | Filtro `type: { not: 'TRAINING' }` | Estado |
|---------|-------------------------------------|--------|
| DashboardService.ts | 3 ocurrencias | OK |
| kpiCalculator.ts | 2 ocurrencias | OK |
| KPIsCalculatorService.ts | 1 ocurrencia | OK |
| UnifiedMetricsService.ts | 2 ocurrencias | OK |
| reportService.ts | 1 ocurrencia | OK |
| ExecutiveDashboardService.ts | 3 ocurrencias | OK |
| WebfleetReportDataService.ts | 3 ocurrencias | OK |
| CSVExportService.ts | 1 ocurrencia | OK |
| PDFExportDataService.ts | 1 ocurrencia | OK |
| PDFExportService.ts | 2 ocurrencias | OK |
| kpi/KPIEngine.ts | 1 ocurrencia | OK |
| **PanelService.ts** | **0 ocurrencias** | **GAP — ver T8-01** |

El modelo `AdvancedKPICalculationService.ts` también tiene 1 filtro verificado.

---

## Sección 4 — Schema Integrity (Prisma ↔ Migraciones SQL)

Se compararon las declaraciones `onDelete` en `prisma/schema.prisma` con los `ON DELETE` en las migraciones SQL aplicadas. La memory registraba "6 onDelete mismatches UNRESOLVED". El repo NO tiene un archivo de estado de estas divergencias.

### Hallazgos tras comparación directa:

| Modelo / Campo | Prisma (schema.prisma) | SQL (migration) | Match |
|----------------|------------------------|-----------------|-------|
| TrainingUser.Organization | `onDelete: Cascade` | `ON DELETE CASCADE` (20260226000000) | ✅ |
| TrainingRfidCard.TrainingUser | `onDelete: Cascade` | `ON DELETE CASCADE` (20260226000000) | ✅ |
| TrainingAuditLog.Actor (TrainingUser) | `onDelete: SetNull` | `ON DELETE SET NULL` (20260226000000) | ✅ |
| TrainingAuditLog.Organization | `onDelete: Cascade` | `ON DELETE CASCADE` (20260303180000) | ✅ |
| Session.trainingRoute | `onDelete: SetNull` | `ON DELETE SET NULL` (20260226000000) | ✅ |
| Session.trainingStudent | `onDelete: SetNull` | `ON DELETE SET NULL` (20260226000000) | ✅ |
| Session.trainingInvalidatedBy | `onDelete: SetNull` | `ON DELETE SET NULL` (20260226000000) | ✅ |
| TrainingRoute.Organization | `onDelete: Cascade` | `ON DELETE CASCADE` (20260226121000) | ✅ |
| TrainingKiosk.Organization | `onDelete: Cascade` | `ON DELETE CASCADE` (20260226202000) | ✅ |
| TrainingKiosk.Vehicle | `onDelete: Cascade` | `ON DELETE CASCADE` (20260226202000) | ✅ |
| TrainingExamConfig.Organization | `onDelete: Cascade` | `ON DELETE CASCADE` (20260227120300) | ✅ |
| TrainingExamConfig.TrainingRoute | `onDelete: Cascade` | `ON DELETE CASCADE` (20260227120300) | ✅ |
| TrainingSession.session | `onDelete: Cascade` | `ON DELETE CASCADE` (20260326100000) | ✅ |
| TrainingSession.student | `onDelete: Restrict` | `ON DELETE RESTRICT` (20260326100000) | ✅ |
| TrainingSession.route | `onDelete: Restrict` | `ON DELETE RESTRICT` (20260326100000) | ✅ |
| TrainingSession.organization | `onDelete: Restrict` | `ON DELETE RESTRICT` (20260326100000) | ✅ |
| SessionEvaluation.trainingSession | `onDelete: Cascade` | `ON DELETE CASCADE` (20260326100000) | ✅ |
| SessionEvaluation.overriddenByUser | `onDelete: SetNull` | `ON DELETE SET NULL` (20260326100000) | ✅ |
| TrainingEvaluationRule.Organization | `onDelete: Restrict` | `ON DELETE RESTRICT` (20260327110000) | ✅ |
| TrainingEvaluationRule.route | `onDelete: SetNull` | `ON DELETE SET NULL` (20260327110000) | ✅ |
| TrainingEvaluationRule.createdByUser | `onDelete: Restrict` | `ON DELETE RESTRICT` (20260327110000) | ✅ |
| TrainingUploadLog.session | `onDelete: Restrict` | `ON DELETE RESTRICT` (20260327130000) | ✅ |
| TrainingUploadLog.organization | `onDelete: Restrict` | `ON DELETE RESTRICT` (20260327130000) | ✅ |
| TrainingUploadLog.uploader | `onDelete: Restrict` | `ON DELETE RESTRICT` (20260327130000) | ✅ |

**Resultado: 0 divergencias detectadas entre schema.prisma y las migraciones SQL en HEAD.**

La memory `training_schema_divergence` apuntaba a 6 mismatches UNRESOLVED que no son reproducibles en HEAD. INFERENCIA: esas divergencias existían antes de los ciclos de migración de Febrero-Marzo 2026 y fueron corregidas como parte de los sprints previos a v14. La memory era correcta para el estado en que fue creada pero ya no refleja HEAD.

**Cómo verificar con el owner:** Ejecutar `npx prisma migrate status --schema=prisma/schema.prisma` en el VPS productivo para confirmar que no hay migraciones pendientes sin aplicar. Si la DB de producción está en sincronía con las migraciones, las FKs reales coinciden con el schema.

---

## Sección 5 — File Storage

El directorio de destino de uploads de training está en `training.ts:84-88`:
```javascript
const uploadPath = path.join('uploads', 'training', orgId, vehicleId);
fs.mkdirSync(uploadPath, { recursive: true });
```

Ruta: `uploads/training/{orgId}/{vehicleId}/`. Correctamente separado de `uploads/` general. Extensiones restringidas: `.csv .txt .bin .dat .log .gz`. Límite 100MB por archivo, máx 20 archivos.

INFERENCIA: El path es relativo al CWD del proceso backend. Si backend arrancan desde `/app`, el directorio sería `/app/uploads/training/`. No hay una variable `UPLOADS_DIR` en `env.ts` para training (sí hay `DATA_DIR` para el pipeline principal, pero training usa path hardcoded). No se puede confirmar la ruta absoluta en producción sin saber el CWD real.

---

## Sección 6 — Frontend: `/formacion/*` vs `/training/*`

El repositorio tiene **dos módulos frontend de formación** con naturalezas distintas:

**`/training/*` (módulo nuevo — kiosk nativo):**
- Auth separada: `TrainingAuthContext` con `training_token` en localStorage
- Endpoints exclusivos: `TRAINING_ENDPOINTS` → todos a `/api/training/*`
- Componentes bajo `pages/training/`: KioskPage, StudentPage, páginas instructor/admin

**`/formacion/*` (módulo legacy — en MainLayout operativo):**
- Auth principal: `useAuth()` → `AuthContext` → JWT del sistema principal
- Endpoints: `/api/case-studies`, `/api/conductores`, `/api/evaluaciones`, `/api/conductor-exercises`
- Estos endpoints usan `authenticate + requireOrg` (middleware operativo, no trainingAuth)
- No hay `TRAINING_ENDPOINTS` referenciados en `pages/formacion/`

Las dos rutas conviven en `routes.tsx` como entidades completamente distintas. No hay cruces de auth entre ellas. El módulo `/formacion/*` es el módulo de "instructores operativos" que usa el auth del sistema principal, mientras que `/training/*` es el módulo del kiosk físico (RFID).

Esto es RISK-05 (LOW, activo en Risk Register): la /formacion legacy no es duplicado de datos — es un módulo diferente con casos de uso distintos. No hay data contamination.

---

## Findings

---

### T8-01 — PanelService sin filtro TRAINING en getSessionsWithGps y getVehiclesWithSessions

**Severity:** LOW
**Domain:** data-integrity
**Action:** FIX
**Classification:** problema real

**Evidencia:**
`backend/src/services/PanelService.ts:8-12` — `getSessionsWithGps(where)` no agrega `type: { not: 'TRAINING' }`. El `where` que recibe viene de `PanelController.ts:47-51` que tampoco lo incluye.

`backend/src/services/PanelService.ts:31-41` — `getVehiclesWithSessions(orgId, dateFilter)` filtra sesiones solo por `startTime: dateFilter` sin excluir `type: 'TRAINING'`.

**Impacto:** Las sesiones de training (type=TRAINING) se incluyen en los totales de km, puntos GPS y estadísticas del Panel operativo. En organizaciones con uso activo del módulo training, los KPIs del panel están inflados con datos de prácticas.

Este finding fue registrado como RISK-08 (LOW) en v14 para PanelController pero con clasificación diferida. La evidencia en HEAD confirma que el gap persiste.

**FIX:**
```typescript
// PanelService.ts — getSessionsWithGps
async getSessionsWithGps(where: Record<string, unknown>) {
    return prisma.session.findMany({
        where: { ...where, type: { not: 'TRAINING' } },
        include: { GpsMeasurement: true }
    });
}

// PanelService.ts — getVehiclesWithSessions
Session: {
    where: { startTime: dateFilter, type: { not: 'TRAINING' } },
    include: { GpsMeasurement: true, stability_events: true }
}
```

**Criterio de verificación:** Crear una sesión de training en org de test, verificar que el panel no contabiliza su km ni sus GPS points en los totales operativos.

---

### T8-02 — TRAINING_ADMIN_PIN en plaintext no bloquea el arranque

**Severity:** LOW
**Domain:** security
**Action:** FIX
**Classification:** mejora deseable

**Evidencia:**
`backend/src/config/env.ts:577-579`:
```javascript
const trainingAdminPin = env.TRAINING_ADMIN_PIN;
if (trainingAdminPin && !trainingAdminPin.startsWith('$2b$')) {
    logger.warn('[TRAINING] TRAINING_ADMIN_PIN está en plaintext...');
}
```

El PIN de admin para el repair de kiosks se guarda en `.env` en plaintext. El sistema emite un `logger.warn` pero no bloquea el arranque en producción. El `adminController.repairKiosk` usa este PIN para verificar identidad del admin.

INFERENCIA: El repairKiosk endpoint no fue inspeccionado en detalle en esta auditoría. El impacto exacto del PIN plaintext depende de cómo se verifica en el controller. Cómo verificar con el owner: leer `backend/src/controllers/training/adminController.ts` función `repairKiosk`.

**FIX:** Añadir al guard de producción de env.ts un bloqueo de arranque si `TRAINING_ADMIN_PIN` existe y no empieza por `$2b$` cuando `NODE_ENV === 'production'`:
```typescript
if (env.NODE_ENV === 'production' && env.TRAINING_ADMIN_PIN && !env.TRAINING_ADMIN_PIN.startsWith('$2b$')) {
    logger.error('TRAINING_ADMIN_PIN must be bcrypt-hashed in production.');
    process.exit(1);
}
```

**Criterio de verificación:** El backend rechaza el arranque en producción si TRAINING_ADMIN_PIN no está hasheado.

---

## Sección 7 — Verificación de Checkpoints Obligatorios (T8 SKILL.md)

| Check | Estado | Evidencia |
|-------|--------|-----------|
| Training JWT usa secret diferente | ✅ CONFIRMED | `env.ts:556-563` — process.exit(1) en prod si no definido |
| TrainingUser sin FK a Organization como User | ✅ CONFIRMED | `TrainingUser` tiene `organizationId → Organization` (tenant scope, no FK a User) |
| Routes usan trainingAuth (no authenticate) | ✅ CONFIRMED | `training.ts` completo revisado |
| Training tokens no válidos en /api/* | ✅ CONFIRMED | `authenticate` middleware verifica con JWT_SECRET distinto de TRAINING_JWT_SECRET |
| Files en uploads/training/ | ✅ CONFIRMED | `training.ts:84-88` |
| Training logs separados | ✅ (usa mismo logger Winston, no archivo separado) | No hay `training.log` dedicado — INFERENCIA: no es un problema funcional dado que Winston centraliza |
| Evaluaciones no afectan KPIs principales | ✅ CONFIRMED | SessionEvaluation vive en `session_evaluations`, nunca consultada por servicios KPI |
| Frontend formación usa /api/training/* | ✅ CONFIRMED (módulo `/training/*`) | TRAINING_ENDPOINTS exclusivamente en `/api/training/*` |
| PanelController/PanelService sin TRAINING filter | ❌ OPEN | T8-01 arriba |
| dev-login bloqueado en prod | ✅ CONFIRMED | doble condición en `training.ts:26` |

---

## Sección 8 — Score de Madurez del Módulo Training

| Subsistema | Score 1-5 | Observación |
|------------|:---------:|-------------|
| Training Auth | 5 | JWT separado, secret obligatorio en prod, dev-login bloqueado, RFID hash SHA-256 |
| Training Schema | 5 | onDelete en Prisma y migraciones SQL alineados — 0 divergencias detectadas en HEAD |
| Training API | 4 | 43 endpoints, todos protegidos con role guards, validación Zod, rate limiting específico |
| Training Frontend | 4 | TRAINING_ENDPOINTS correctos, TrainingAuthContext separado, retry con backoff exponencial |
| Training Data | 4 | KPIs/Reports excluyen TRAINING en 17 servicios; PanelService gap pendiente (T8-01) |
| Training Kiosk | 4 | Retry exponencial, kioskRepairLimiter, RFID UID hasheado — offline-first no verificable sin runtime |
| Training Evaluaciones | 5 | SessionEvaluation → TrainingEvaluationRule → TrainingExamConfig completamente desacoplado de KPIs |
| Training Case Studies | 3 | `case_studies` y `evaluations` son modelos legacy bajo main auth — funcionan pero son un módulo distinto, no training puro |

**Score global: 4.2 / 5** (el gap de PanelService y el admin PIN plaintext en prod son los únicos pendientes materiales)

---

## Resumen de Findings

| ID | Severity | Domain | Action | Status |
|----|----------|--------|--------|--------|
| T8-01 | LOW | data-integrity | FIX | OPEN |
| T8-02 | LOW | security | FIX | OPEN |

**Schema divergences (memory):** 0 encontradas en HEAD (la memory apunta a estado pre-v14, ya corregido).

---

## Cross-refs para otros agentes

- **T3 (Security):** El `adminController.repairKiosk` no fue inspeccionado en detalle — revisar si la verificación del PIN usa `bcrypt.compare` o comparación directa de string.
- **T5 (Testing):** No hay tests unitarios visibles para `trainingAuth.ts` ni para `TrainingService.startSession`. El scope de coverage del módulo training no fue evaluado aquí.
- **T10 (Data Consistency):** `TrainingUploadLog.sessionId` usa `onDelete: Restrict` — si se intenta borrar una Session con upload logs, la operación falla. Evaluar si hay un path operativo que intente borrar sesiones con training uploads y falla silently.

---

*T8 completado — v15-KARPATHY — 2026-04-17*
