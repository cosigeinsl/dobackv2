# Auditoría: Documentación, Tests y Calidad — Módulo Training (Formación)

**Proyecto:** DobackSoft (StabilSafe V3)  
**Fecha:** 2026-03-23  
**Alcance:** docs/training/, docs/MODULOS/formacion/, plans, tests, implementación real  
**Convención:** AGENTS.md — "no documentar hasta cierre de fase". Propuestas mínimas cuando docs contradicen código.

---

## 1. Resumen Ejecutivo

| Área | Estado | Resumen |
|-----|--------|---------|
| **docs/training/** | Parcialmente alineado | API.md actualizada 2026-03-18; faltan 4 endpoints en docs; ARCHITECTURE desactualizado |
| **docs/MODULOS/formacion/** | Desincronizado | Describe módulo distinto (case-studies, evaluaciones); enlaces rotos; mezcla legacy/core |
| **API vs rutas reales** | 4 endpoints sin documentar | POST/PUT admin/users; POST validate; getSessionsList en FLUJOS |
| **Tests integración** | Insuficientes | 4 grupos; faltan auth, pipeline, invalidate, PDF, upload |
| **Tests E2E/smoke** | Parcial | audit-training-playwright cubre navegación por rol; no valida reglas de negocio |
| **trainingMetadata.test.ts** | No relacionado | Prueba tipos legacy (driverProfile, evaluaciones); no es Training R1..R20 |

---

## 2. Alineación Docs ↔ Código

### 2.1 docs/training/ — Estado por documento

| Documento | Estado | Detalle |
|-----------|--------|---------|
| **API.md** | Actualizado (con gaps) | Fuente: `backend/src/routes/training.ts`. Falta: POST /admin/users, PUT /admin/users/:id, PUT /admin/users/:id (actualización parcial), POST /admin/sessions/:id/validate |
| **ARCHITECTURE.md** | Desactualizado | `studentController` no tiene `getVehicles`; `sessionDataController` no figura en árbol; `instructorController` omite `getSessionsList` |
| **DATA_MODEL.md** | OK | Coherente con `prisma/schema.prisma` |
| **PIPELINE_HOOK.md** | OK | Condiciones y guardrails alineados con `IngestionService.processGroup` |
| **QA_STAGING.md** | OK | 10 pruebas (T1–T10) coherentes con flujos; responsive documentado |
| **DEPLOYMENT.md** | OK | Variables de entorno, puertos, seeds |
| **TECHNICAL_DEBT.md** | OK | Comparador no implementado documentado |
| **FLUJOS_AUDITADOS.md** | Parcial | Falta GET /instructor/sessions; POST validate; POST/PUT admin/users |
| **README.md** | OK | Resumen, roles, estados, quick start |
| **SEED_RUTAS_ORG.md** | OK | Solución H3, verificación SQL |
| **AUDIT-AUTOMATION.md** | OK | Script Playwright, variables, resultados |
| **DISCOVERY.md** | N/A | Paths, canary (gate PR1) — no verificado en esta auditoría |

### 2.2 docs/MODULOS/formacion/ — Desincronización

| Aspecto | docs/MODULOS/formacion | Realidad (Training) |
|---------|------------------------|---------------------|
| **Rutas API** | `/api/case-studies`, `/api/evaluations`, `/api/students` | Training usa `/api/training/*` (auth, student, instructor, admin) |
| **Páginas** | `/formacion/visor`, `/formacion/casos-estudio`, etc. | Training: `/training/kiosk`, `/training/student`, `/training/instructor/*`, `/training/admin/*` |
| **Tablas** | CaseStudy, Evaluation, Student | Training: TrainingUser, TrainingRoute, TrainingRfidCard, TrainingKiosk, TrainingAuditLog, TrainingExamConfig |
| **Enlaces** | API-ENDPOINTS.md, COMPONENTES.md, BASE-DATOS.md, TROUBLESHOOTING.md | No existen (404) |

**Conclusión:** docs/MODULOS/formacion describe un módulo de formación anterior (visor, casos de estudio, evaluaciones). El módulo actual Training (RFID, kiosk, R1..R20, sesiones training) está en docs/training/. La referencia desde ARCHITECTURE a "Visor `/formacion/visor`" apunta al visor de Formación integrado; Training usa `/training/viewer/:sessionId`.

---

## 3. API.md vs Rutas Reales

### 3.1 Rutas en código que NO están en API.md

| Método | Ruta | Controlador | Descripción |
|--------|------|-------------|-------------|
| POST | `/admin/users` | adminController.createUser | Crear TrainingUser |
| PUT | `/admin/users/:id` | adminController.updateUser | Actualizar TrainingUser |
| POST | `/admin/sessions/:id/validate` | adminController.validateSession | Revalidar sesión INVALIDATED |

### 3.2 Rutas en API.md — Verificación

| Sección API.md | Rutas reales | Estado |
|----------------|--------------|--------|
| Público | health, auth/start, auth/rfid, auth/dev-login (condicional) | OK |
| Auth | GET /me | OK |
| Student | routes, sessions/start, sessions/:id/finish | OK |
| Session Data | gps-track, metrics, events | OK |
| Instructor | students, students/:id, sessions, sessions/:id/summary, exam-result, pdf, pdf/download, invalidate | OK |
| Admin | vehicles, kiosks, routes, users (GET), users/:id/vehicle (PUT), rfid, sessions/unassigned, sessions/:id/assign, reprocess, validate, audit-log, exam-config, upload | Parcial — faltan createUser y updateUser en sección users |

### 3.3 Payloads y contratos

- API.md no documenta body de `POST /admin/users` ni `PUT /admin/users/:id`.
- `createTrainingUserSchema` y `updateTrainingUserSchema` existen en `schemas/training.ts`; conviene reflejarlos en API.md.

---

## 4. Tests y Cobertura

### 4.1 training.integration.test.ts

| Grupo | Casos | Cobertura |
|-------|-------|-----------|
| GET /health | ok: true sin auth | Endpoint público |
| POST /auth/start | kiosk válido → vehicleId/orgId, kiosk inválido → 404 | Auth público |
| GET /student/routes | Rutas por org, rechazo sin token | Filtrado org, auth |
| POST /student/sessions/start | Crear RUNNING, reused si ya RUNNING, 401 sin token | Regla 1 RUNNING/alumno |
| POST /student/sessions/:id/finish | RUNNING→FINISHED, 401 sin token | Transición estado |
| GET /admin/sessions/unassigned | Items por org, rechazo sin token | Filtrado org, auth |
| POST /admin/sessions/:id/assign | Asignación OK, body inválido | Asignación, validación Zod |
| POST /instructor/sessions/:id/invalidate | OK con ENTENDIDO, 400 si confirm distinto, 401 sin token | Invalidación |
| POST /admin/sessions/:id/validate | INVALIDATED→FINISHED, 400 si no INVALIDATED | Revalidación |
| POST /admin/sessions/:id/reprocess | 400 si INVALIDATED, 401 sin token | Reproceso |
| GET /admin/rfid | Tarjetas por org, rechazo sin token | Filtrado org, auth |
| Filtrado cross-org | Admin otra org no ve unassigned de esta org | Aislamiento multi-tenant |

**Casos críticos NO probados (actualizado 2026-03-23):**

| Flujo | Endpoint / Acción | Prioridad | Estado |
|-------|-------------------|-----------|--------|
| Start session (reused) | POST /student/sessions/start | P0 | ✅ Cubierto |
| Finish session | POST /student/sessions/:id/finish | P0 | ✅ Cubierto |
| Invalidación | POST /instructor/sessions/:id/invalidate | P0 | ✅ Cubierto |
| Validate | POST /admin/sessions/:id/validate | P1 | ✅ Cubierto |
| Reprocess (rechazos) | POST /admin/sessions/:id/reprocess | P1 | ✅ Cubierto |
| Auth | POST /auth/rfid, POST /auth/dev-login | P1 | Parcial (auth/start cubierto) |
| PDF | POST /instructor/sessions/:id/pdf | P2 | Pendiente |
| Upload | POST /admin/upload (TRAINING UNASSIGNED) | P1 | Pendiente |
| Canary / idempotencia | Pipeline con existingSession + alreadyHasMetrics | P0 | Manual QA_STAGING T6 |

### 4.2 audit-training-playwright.js

| Rol | Pruebas | Limitaciones |
|-----|---------|--------------|
| ALUMNO | Login dev → StudentPage, screenshot | No verifica START/FINISH; usa inyección token |
| INSTRUCTOR | Login → students, detalle alumno, detalle sesión | No verifica PDF, invalidar, Visor |
| ADMIN | 7 páginas (routes, rfid, kiosks, unassigned, subida-manual, audit-log, exam-config) | No verifica upload real, assign, reprocess |
| Kiosk | UI login "Modo pruebas" si visible | Depende de VITE_TRAINING_DEV_LOGIN |

**Cobertura:** navegación y carga de páginas. No valida reglas de negocio (1 RUNNING por alumno, ENTENDIDO en invalidar, canary skip).

### 4.3 trainingMetadata.test.ts

Tests del tipo `TrainingMetadata` (driverProfile, isTrainingSession, evaluated, convertToReference). No pertenece al módulo Training R1..R20/RFID/kiosk. Es tipo reutilizable posiblemente de Formación legacy.

---

## 5. Gaps Priorizados

### P0 — Críticos

| ID | Gap | Acción propuesta |
|----|-----|------------------|
| G1 | START: regla 1 RUNNING por alumno no testeada | Añadir test: start segunda ruta sin finish → reused: true, mismo sessionId |
| G2 | FINISH: transición RUNNING→FINISHED no testeada | Añadir test: finishSession → trainingStatus FINISHED |
| G3 | INVALIDATE: confirm "ENTENDIDO" no testeada | Añadir test: invalidate sin ENTENDIDO → 400; con ENTENDIDO → 200 |
| G4 | Canary / idempotencia solo en QA manual | Mantener T6 en QA_STAGING; documentar que no hay test automatizado (decisión consciente) |

### P1 — Importantes

| ID | Gap | Acción propuesta |
|----|-----|------------------|
| G5 | API.md sin POST/PUT admin/users | Añadir sección Admin Users con schemas |
| G6 | FLUJOS_AUDITADOS sin GET /instructor/sessions, POST validate, createUser, updateUser | Actualizar tabla de endpoints |
| G7 | ARCHITECTURE: studentController.getVehicles inexistente | Eliminar referencia a getVehicles |
| G8 | Auth (rfid, dev-login) sin tests de integración | Añadir tests con rate limit considerado |
| G9 | Upload, reprocess, validate sin tests | Añadir tests básicos cuando sea viable (mock de UnifiedFileProcessor) |
| G10 | docs/MODULOS/formacion desactualizado | Añadir nota de advertencia: "Contenido histórico; ver docs/training para módulo actual" |

### P2 — Mejora

| ID | Gap | Acción propuesta |
|----|-----|------------------|
| G11 | Playwright no verifica reglas de negocio | Añadir checks: botón Finalizar visible, badge PROCESSED, etc. |
| G12 | PDF, download no automatizados | Mantener en QA manual; documentar en QA_STAGING |
| G13 | GET /api/training/health no listado en AGENTS.md | Añadir a endpoints públicos permitidos |
| G14 | Integración Training en CI | CI no ejecuta `test:training`; añadir job o paso en backend-check cuando haya Postgres disponible |

---

## 6. Plan de Mejora

### 6.1 Sync documentación (corto plazo)

1. **API.md:** Añadir POST /admin/users y PUT /admin/users/:id con body según schemas.
2. **ARCHITECTURE.md:** Quitar getVehicles de studentController; añadir sessionDataController al árbol.
3. **FLUJOS_AUDITADOS.md:** Añadir GET /instructor/sessions, POST validate, createUser, updateUser.
4. **docs/MODULOS/formacion/README.md:** Añadir aviso: "Documentación histórica; módulo actual en docs/training/."

### 6.2 Tests de integración

| Fase | Tests | Estimación |
|------|-------|------------|
| Fase A | startSession (reused), finishSession, invalidate (confirm) | 1–2 días |
| Fase B | auth (rfid/dev-login con mock o BD test), validate, upload (mock) | 2–3 días |
| Fase C | reprocess, PDF (opcional, mock) | 1 día |

### 6.3 Automatización

| Tipo | Herramienta | Acción |
|------|-------------|--------|
| Integración | Jest | Ampliar training.integration.test.ts según Fase A/B/C |
| E2E/Smoke | Playwright | Añadir checks de reglas de negocio (badges, botones) |
| CI | GitHub Actions | Verificar que `test:training` se ejecute en PRs que toquen training |
| Smoke post-deploy | audit:training | Ejecutar en staging tras deploy; documentar en DEPLOYMENT |

### 6.4 Verificación CI

**Estado actual:** CI no ejecuta tests de Training.

- Job `tests`: ejecuta `npm test` sin Postgres → training.integration fallaría por falta de BD.
- Job `plasma-tests`: tiene Postgres pero solo ejecuta tests PLASMA (`LensService|AuditService|...`).

**Propuesta:** Añadir paso en `plasma-tests` (o job similar con Postgres) para ejecutar `npm run test:training`:

```yaml
- name: 🧪 Tests Training (integración)
  working-directory: ./backend
  run: npm run test:training
  env:
    DATABASE_URL: postgresql://postgres:cosigein@localhost:5432/dobacksoft_test
```

---

## 7. Troubleshooting: tests fallan por columna `existe`

Si `npm run test:training` falla con `The column 'existe' does not exist in the current database`:

1. **Verificar migraciones:** `npx prisma migrate status --schema=prisma/schema.prisma`
2. **Aplicar migraciones en BD de test:** `DATABASE_URL=<url_test> npx prisma migrate deploy --schema=prisma/schema.prisma`
3. **Regenerar cliente:** `cd backend && npx prisma generate --schema=../prisma/schema.prisma`

La columna `existe` no figura en el schema Prisma actual; el error suele indicar desincronización entre schema, cliente generado y BD.

---

## 8. Referencias

| Recurso | Ubicación |
|---------|-----------|
| Rutas backend | `backend/src/routes/training.ts` |
| Controladores | `backend/src/controllers/training/` |
| Tests integración | `backend/src/__tests__/integration/training.integration.test.ts` |
| Script Playwright | `scripts/testing/audit-training-playwright.js` |
| Docs Training | `docs/training/` |
| Docs Formación legacy | `docs/MODULOS/formacion/` |
| Plan auditoría | `docs/plans/2026-02-26-training-audit-validation-tests-plan.md` |
| Informe backend | `docs/AUDITORIA/INFORME-AUDITORIA-BACKEND-TRAINING-2026-03-23.md` |
| Troubleshooting existe | Sección 7 de este documento |
