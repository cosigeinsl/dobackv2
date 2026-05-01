# Executive Closure — Training Titanium

**Fecha:** 2026-05-01
**Cobertura:** `cosigein/training` (Flask 3 + Python 3.12), `cosigein/training-ios` (Swift), `cosigein/dobackv2` (TS/Express/Prisma, submódulo `training/`)
**Método:** auditoría adversarial doble-juicio. 4 clusters paralelos (CODE-ARCH, DATA-INTEG, SEC-OPS, PRODUCT-TESTS) emitieron 124 findings; juez cruzado refutó/matizó/sostuvo cada uno; 14 verdades de titanio + 25 single-source sobreviven.
**HEAD auditado** (rama `claude/audit-system-titanium-base-H2wKo` en los 3 repos):
- `cosigein/training`: `2194767ecf5dee8a7c95ed989bb95b7ec017d49f`
- `cosigein/training-ios`: `c1f848448c5c65764d2d5241f8cbc04db08fd615`
- `cosigein/dobackv2`: `1d57c359ae994c57fa379270cf8ae21691cf5f12`

**Decisión arquitectónica adoptada:** **Flask = base canónica del dominio**. iOS = único cliente nativo. `dobackv2/training/*` y `dobackv2/frontend/src/pages/{training,formacion}/*` se deprecan formalmente con fecha de corte 30/06/2026. Justificación dura en §9 y en `03-survivors.md` §6.

---

## 1. Semáforo ejecutivo

| Repo / Eje | Código | Datos | Seguridad | Tests | Ops |
|---|---|---|---|---|---|
| **`cosigein/training` (Flask)** | 🟡 87 commits/90d, dominio correcto pero estado intermedio (RBAC parchado a medias, services/ vacíos junto a pipeline/ implementado). | 🟡 modela Convocatoria/Ranking/cierre-3-pasos/acta SHA-256, pero `Attempt.studentId onDelete:SET NULL` rompe insert-only y pinning de criterios es String suelto sin tabla. | 🔴 RBAC roto (TR-5), `register_user` permite rol arbitrario por body, kiosko mock sin auth, hashing pbkdf2 default, CSRF exempt global de `mobile_api`. | 🔴 ~5% coverage; `pytest.skip` silencia seed missing; cierre 3-pasos y acta sin un solo test. | 🔴 sin Dockerfile productivo (corre `python wsgi.py` dev server), 1 sola migración Alembic, APScheduler in-process ≠ Celery declarado. |
| **`cosigein/training-ios` (Swift)** | 🟡 1.3k LOC limpios, pero base URL hardcoded `https://training.example.com` + `URL(string:...)!` force-unwrap. | 🟢 DTOs alineados con Flask `/api/v1/*` (con caveat F-B-13: `severity/confidence` documentados invertidos vs backend, pendiente verificación). | 🔴 `APIClient.refresh()` existe pero `AuthSession` no lo invoca; Keychain `AfterFirstUnlock` sin biometría ni `ThisDeviceOnly` (sincroniza vía iCloud). | 🔴 0 tests reales (un `@Test func example()` vacío + UI test de launch). | 🔴 sin `Config.xcconfig`, sin CI, sin runbook de cambio de baseURL. |
| **`cosigein/dobackv2` (TS, submódulo `training/`)** | 🟡 calidad técnica superior pero **operativamente muerto** (1 commit relevante 90d). `adminController.ts` 947 LOC con 33 prisma directos. | 🟢 `SessionEvaluation.{rulesSnapshot,inputSnapshot,rulesVersion}` + `TrainingEvaluationRule.{version,effectiveDate,expiryDate,deprecated}` — la única implementación real de GDPR art. 22 en los 3 repos. | 🟢 Zod en todos los públicos, multer + magic bytes (rechaza ELF/MZ), rate-limit granular, CSRF activo, helmet+CSP+HSTS, multi-tenant guardrail (`requireOrg.ts`). 🟡 refresh no rota, sin denylist, sin logout server-side. | 🟡 1 suite integración 708 LOC / 34 it (RBAC + cross-org isolation OK), pero **0 unit tests del `TrainingExamService`** — el motor APTO/SUSPENSO va sin red. | 🟡 8 migraciones granulares, BullMQ+Redis OK, pero submódulo congelado: el frontend `pages/training/*` (30 páginas, 0 tests) seguirá apuntando a un backend que vamos a deprecar. |

**Decisión:** **Flask como base** + tres trasplantes no-negociables desde dobackv2 (snapshot inmutable de reglas, middleware `g.org_id`, schemas de input estilo Zod) + tres fixes propios de Flask pre-demo (RBAC matriz de 4 roles aplicada de verdad, Dockerfile + gunicorn-eventlet, kiosko gateado o eliminado).

---

## 2. Hallazgos top — 7 CRITICAL + 29 HIGH

### CRITICAL (7)

| ID survivors | Título | Repo |
|---|---|---|
| TR-1 | Bajo "Training" conviven dos productos disjuntos (Convocatoria/Ranking Flask vs SessionEvaluation TS) | cross |
| TR-2 | iOS consume **exclusivamente** Flask (`/api/v1/me`, `/me/convocatorias`, `/convocatorias/{id}/ranking`); el submódulo TS no tiene equivalente | cross |
| TR-3 | El snapshot inmutable de reglas (invariante GDPR art. 22) **sólo existe** en TS; Flask sólo "promete" con strings sin registro persistido | cross |
| TR-5 | RBAC Flask roto en HEAD (parche aplicado a medias, `SUPER_ADMIN` huérfano, `register_user(role=data.get("role","VIEWER"))`) | training |
| TR-7 | iOS hardcodea `https://training.example.com` + `http://localhost:5000` y no tiene fallback si Flask cae el día de la demo | training-ios |
| TR-10 | Manager portal Flask + kiosko Flask consumen 280 LOC de mock data hardcoded; kiosko **sin auth** (recibe `plaza` por URL) | training |
| TR-14 | 5/12 tareas del `TRAINING-ROADMAP.md` pendientes a 11 días de demo: T8 (ingesta+detector+scoring), T9 (cron daily-ranking), T10 (cierre+acta+reversa), T11 (Dashboard+Matriz), T12 (Auditoría+GDPR export) | training |

### HIGH (29)

| ID | Título resumido |
|---|---|
| TR-4 | Override de evaluación crea fila nueva pero con `rulesSnapshot:{}, inputSnapshot:{}, rulesVersion:0` — regresión silenciosa de TR-3. |
| TR-6 | Flask sin Dockerfile productivo + dev server + 1 sola migración Alembic + APScheduler ≠ Celery declarado. |
| TR-8 | Refresh token: 3 bugs convergentes (iOS no llama `refresh()`, Keychain sin biometría/iCloud sync, TS refresh no rota sin denylist). |
| TR-9 | Cobertura de tests inexistente sobre dominio crítico (Flask ~5%, iOS 0%, TS 0 unit del motor APTO/SUSPENSO). |
| TR-11 | Drift de modelo: Convocatoria/Enrollment/Ranking sólo en Flask; SessionEvaluation/TrainingEvaluationRule sólo en TS. |
| TR-12 | Roles fragmentados: 6 (Flask `UserRole`) vs 3 (Prisma `TrainingRole`) vs 4 (iOS hardcoded) vs 2 (CLAUDE.md y RBAC-FIX-PLAN). Default Flask = `VIEWER` (silently denied). |
| TR-13 | Bus factor 1 + asimetría 87/3/1 commits 90d entre los 3 repos. |
| TR-S-1 | `adminController.ts` 947 LOC con 33 llamadas directas a `prisma.*` (controller-as-service). |
| TR-S-5 | `AttemptEvent.severity/confidence` documentados invertidos entre iOS y backend (bloqueante de cualquier integración futura). |
| TR-S-8 | ~13 campos JSON sin schema en Prisma+Flask (`rulesSnapshot`, `scoreBreakdown`, `geometry`, `dataQuality`, `payload`, `auditLog`, `delta`, etc.). |
| TR-S-9 | Refresh training TS no rota ni tiene denylist (`jti` ausente). |
| TR-S-12 | Sin estrategia de backup documentada en los 3 repos (GDPR art. 32). |
| F-A-19 / TR-S-(localStorage) | `TrainingAuthContext` guarda token en `localStorage` (RISK-07 abierto, XSS surface). |
| F-A-25 | `dobackv2/frontend/src/pages/{training,formacion}/*` legacy invisible — drift web. |
| F-B-07 | `Attempt.studentId onDelete:SET NULL` rompe Ranking insert-only (GDPR art. 17 vs art. 22 colisionan). |
| F-B-09 | Flask `Attempt` mezcla 14 columnas legacy fleet con dominio competitivo. |
| F-B-12 | `OperationalKey`, `RealtimePosition`, `VehicleConfiguration`, `AuditLog` legacy NO tienen `organizationId` en BBDD. |
| F-B-13 | (mismo que TR-S-5, listado por relevancia integración). |
| F-B-25 | Eventos asíncronos: TS tiene WS+BullMQ; Flask declara SocketIO+Celery con handlers vacíos; iOS no escucha. |
| F-C-04 | CSRF off en dev + `csrf.exempt(mobile_api_bp)` global por blueprint, no por endpoint. |
| F-C-15 | Inputs Flask sin Marshmallow/Pydantic (instalados, sin uso aparente). |
| F-C-18 | Uploads Flask: stub sin validación, path traversal latente. |
| F-C-20 | Flask sin logging de auth fail / RFID inválido / override eval. |
| F-C-23 | Tres repos sin estrategia de deploy unificada y sin runbook. |
| F-C-27 | Backups y restore: política indefinida en los 3 repos. |
| F-C-29 | Flask: 1 sola migración Alembic para todo el dominio training. |
| F-C-35 | iOS sin tests ni CI. |
| F-C-36 | Sin recovery plan / fallback Flask↔dobackv2. |
| F-D-06 | `TRAINING-ROADMAP.md`: 5/12 pendientes (~42h declaradas) a 11 días de demo. |
| F-D-15 | CI Flask corre `pytest tests/e2e/` sobre directorio inexistente (gating ciego). |

---

## 3. Fortalezas que se preservan

| # | Fortaleza | Repo / Archivo |
|---|---|---|
| 1 | **Snapshot inmutable de reglas** (`SessionEvaluation.rulesSnapshot/inputSnapshot/rulesVersion` + `TrainingEvaluationRule.{version,effectiveDate,expiryDate,deprecated}`). Único patrón GDPR art. 22 estructural. | `dobackv2/prisma/schema.prisma` (modelos `SessionEvaluation`, `TrainingEvaluationRule`) → portar a Flask como tablas Alembic dedicadas. |
| 2 | **Middleware `requireOrg.ts`** — un único punto que lee `organizationId` de query/body, único override controlado para ADMIN. Disciplina mantenida 902 commits. | `dobackv2/backend/src/middleware/requireOrg.ts` → equivalente Flask `g.org_id` en `before_request`. |
| 3 | **Validación de input con Zod** en todos los endpoints públicos training (kioskStart, rfidLogin, devLogin, refresh) con manejo `ZodError → 400`. | `dobackv2/backend/src/schemas/training.ts` + `controllers/training/authController.ts:42-47, 79-86, 158-167, 230-239` → portar como Marshmallow/Pydantic en Flask. |
| 4 | **Validación de uploads en profundidad** (extensión + magic bytes ELF `0x7f454c46` / MZ `0x4d5a` / gzip `0x1f8b` + `fileSize 100MB` + `files 20` + SHA-256 idempotency). | `dobackv2/backend/src/routes/training.ts:80-103` + `controllers/training/uploadController.ts:24-72`. |
| 5 | **JWT separado para training** (`training_token` con `signTrainingToken`/`verifyTrainingToken`). Aísla la superficie de la app principal. | `dobackv2/backend/src/middleware/trainingAuth.ts:36-38`. |
| 6 | **Auditabilidad de overrides** (Zod `min(10).max(500)` sobre `reason` + `TrainingAuditLog SESSION_EVALUATION_OVERRIDDEN`) — la razón siempre se persiste, aunque el snapshot esté roto (TR-4 a corregir). | `dobackv2/backend/src/services/TrainingExamService.ts:233-247`. |
| 7 | **Dominio competitivo correcto en Flask** (Convocatoria → Enrollment → Attempt → Ranking → cierre 3-pasos → acta SHA-256 → reversa 24 h → GDPR art. 22 doble validación administrativa). Insustituible sin reescribir 6 modelos. | `cosigein/training/app/models/` + `app/services/ranking_service.py`. |
| 8 | **Pipeline de stability scoring parcialmente implementado** (event_detector, scorer, sensor_parser, pipeline). La superficie `app/services/` con archivos vacíos engaña; `app/services/pipeline/` sí funciona. | `cosigein/training/app/services/pipeline/`. |
| 9 | **Migraciones training granulares** (8 archivos ordenados, `onDelete` coherente). Patrón a portar al lado Flask. | `dobackv2/prisma/migrations/*training*`. |
| 10 | **Rate limiting granular** (`trainingAuthLimiter`, `kioskRepairLimiter`, `trainingUploadLimiter`). | `dobackv2/backend/src/middleware/rateLimit.ts`. |

---

## 4. Riesgos top y mitigación

| # | Riesgo (ID survivors) | Prob × Imp | Mitigación 1-frase | Dueño |
|---|---|---|---|---|
| 1 | TR-5 RBAC Flask roto + `register_user` rol arbitrario por body | Alta × Crítica | Aplicar RBAC-FIX-PLAN con matriz de 4 roles (Q-3) y eliminar `data.get("role")` antes de demo. | Antonio + reviewer |
| 2 | TR-10 kiosko Flask mock sin auth | Alta × Crítica | Gatear `/kiosko/` detrás de auth real o eliminar el blueprint del bundle de demo. | Manager+Kiosko owners |
| 3 | TR-6 Flask sin Dockerfile + dev server | Alta × Crítica | Dockerfile multi-stage + `gunicorn` con `eventlet` worker; smoke test del compose en CI. | DevOps |
| 4 | TR-8 refresh token (iOS no invoca + Keychain sync iCloud + TS no rota) | Alta × Alta | Cablear `APIClient.refresh()` en `AuthSession`; cambiar Keychain a `ThisDeviceOnly` + biometría; añadir `jti` + denylist Redis en TS si sobrevive a Q2. | Antonio (iOS) + dobackv2 |
| 5 | TR-7 iOS hardcoded baseURL + sin fallback | Alta × Alta | `Config.xcconfig` con dominio real + runbook de switch + force-unwrap reemplazado por `guard let`. | Antonio (iOS) |
| 6 | TR-3 + TR-4 snapshot inmutable inexistente en Flask y vacío en TS | Media × Crítica (legal) | Portar `SessionEvaluation.rulesSnapshot/inputSnapshot` + `TrainingEvaluationRule.version` a Flask como modelos Alembic; override copia snapshots vivos al insertar fila nueva. | Tech lead |
| 7 | TR-9 cobertura de tests del dominio crítico = ~0 | Alta × Alta | Suite mínima de smoke pre-demo: cierre 3-pasos, acta SHA-256, reversa 24 h, override con snapshot. Joel define golden inputs. | Joel (QA) + Antonio |
| 8 | TR-11 drift de modelo cross-repo | Media × Alta | Congelar el submódulo TS (no más writes a Prisma `Training*`); migrar lectores a Flask post-demo. | Tech lead |
| 9 | TR-12 roles fragmentados | Media × Alta | Decisión Q-3: 4 roles {SUPER_ADMIN, ADMIN, MANAGER, STUDENT}, OPERATOR/VIEWER eliminados, default removido o = `STUDENT`. | Tech lead + Antonio |
| 10 | TR-S-12 sin estrategia backup (GDPR art. 32) | Media × Crítica (legal) | `pg_dump` + retención + restore drill mensual; doc en `docs/RUNBOOK-BACKUP.md`. | DevOps |
| 11 | TR-13 bus factor 1 sobre Antonio | Alta × Alta | Pair programming en los 3 fixes pre-demo; OWNERS.md por área en los 3 repos; revisor secundario obligatorio en PR a `main`. | Liderazgo |
| 12 | F-D-15 CI Flask corre E2E sobre dir inexistente | Alta × Media | Auditar workflows + remover step ciego o crear `tests/e2e/` con al menos un smoke real. | DevOps |

---

## 5. Preguntas abiertas — decisiones requeridas para arrancar v0

(Provienen de `02-cross-refutation.md` §A y `03-survivors.md` §4. Se necesitan firmadas por Antonio+Jesús+tech lead antes del arranque del blueprint v0.)

1. **Q-1 — Base de titanio: Flask vs TS vs reescritura.** Recomendación juez: Flask + 3 trasplantes (snapshot inmutable, `g.org_id`, schemas input). Decisión humana pendiente.
2. **Q-2 — Demo 11/05/2026: scope reducido + comunicación al cliente, happy-path mockeado, o cancelar.** Recomendación juez: A1 (scope reducido firmado por Antonio en `docs/AUDIT-TITANIUM/STATE-2026-04-29.md`). Cliente CMadrid debe firmar la reducción.
3. **Q-3 — Matriz de roles final: 2, 4 o 6.** Recomendación juez: 4 roles {SUPER_ADMIN, ADMIN, MANAGER, STUDENT}, OPERATOR/VIEWER eliminados.
4. **Q-4 — Frontend training: matar `dobackv2/pages/training` (recom A1) o reusarlo apuntando a Flask (A2).** Si A1, hay que re-implementar admin web en Jinja (Flask ya tiene 36 archivos `.html` de base).
5. **Q-5 — `RfidCard.uid` unique global o parcial.** Recomendación juez: parcial (caso "tarjeta perdida → re-emisión con mismo chip" es real para autoescuelas).
6. **Q-6 — Migración Alembic seria.** Generar baseline desde el modelo SQLAlchemy actual + congelar `db.create_all()` a sólo dev seed. ¿Se hace antes o después de la demo?
7. **Decisión cliente CMadrid:** ¿se demuestra producto real con scope reducido y roadmap firmado, o se demuestra carcasa con happy-path? La auditoría rechaza la opción 2 bajo NDA.
8. **Decisión retiro de TS:** ¿fecha de corte 30/06/2026 (recomendada) o más laxa? ¿Quién migra los lectores frontend `pages/training/*` (30 páginas, 0 tests)?
9. **Decisión rotación de secretos JWT (TR-S-13):** ¿KID + N secretos válidos pre-demo (mejor) o post-demo (aceptable)?
10. **Decisión backup (TR-S-12):** ¿quién operativiza el `pg_dump` + restore drill antes de tener el primer dato real persistido en Madrid?

---

## 6. Plan 30 días (mayo)

### Pre-demo CMadrid — bloqueantes para 11/05

| # | Acción | Dueño | Fecha tope | Métrica de aceptación |
|---|---|---|---|---|
| 1 | Decidir Q-1 / Q-2 / Q-3 / Q-4 (4 firmas en `docs/AUDIT-TITANIUM/STATE-2026-05-02.md`). | Antonio + Jesús + tech lead | 02/05 | Documento commiteado y firmado. |
| 2 | RBAC-FIX-PLAN aplicado con matriz de 4 roles: cada blueprint con `@require_role([...])`, `register_user` sin `data.get("role")`, default = `STUDENT`, `DELETE /sessions/<id>` con role check. | Antonio + reviewer | 06/05 | 0 endpoints sin gating; suite manual de 4 roles × 13 endpoints pasa. |
| 3 | Eliminar mock data de `app/blueprints/manager/routes.py:54-336` y `app/blueprints/kiosko/routes.py` o gatear el kiosko detrás de auth real con `plaza` validada contra DB. | Manager+Kiosko owners | 07/05 | `grep -n "CONVOCATORIAS = \[" app/blueprints/` → 0 hits. |
| 4 | Dockerfile multi-stage Flask + `gunicorn -k eventlet -w 4` + entry en `docker-compose.yml`; smoke test `curl /api/v1/health` en CI. | DevOps | 08/05 | `docker compose up app && curl :5000/api/v1/health` → 200. |
| 5 | iOS: `Config.xcconfig` con `BASE_URL` real para Release y staging para Debug; reemplazar `URL(string:...)!` por `guard let`. | Antonio (iOS) | 06/05 | App build Release apunta a dominio CMadrid; 0 force-unwrap en `APIClient.swift`/`AppEnvironment.swift`. |
| 6 | iOS: `AuthSession` invoca `APIClient.refresh()` ante 401 (1 vez antes de logout). | Antonio (iOS) | 06/05 | Test manual con token expirado: refresh ejecuta, sesión sobrevive. |
| 7 | iOS Keychain: `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` + biometría sobre `auth_token`. | Antonio (iOS) | 07/05 | Token no aparece en backup iCloud (verificación manual). |
| 8 | Suite smoke Flask pre-demo: 1 test por flujo crítico (login Bearer, list convocatorias, ranking, attempt, override con razón). | Joel (QA) | 09/05 | 5/5 tests verdes en CI. |
| 9 | Runbook de demo: qué levantar, en qué orden, contactos, plan B (si Flask cae → mostrar capturas + roadmap). | Antonio + tech lead | 10/05 | `docs/RUNBOOK-DEMO-CMADRID.md` commiteado. |
| 10 | Comunicación a CMadrid del scope reducido + roadmap post-demo firmado. | Jesús | 09/05 | Email/acta firmada en `docs/AUDIT-TITANIUM/STATE-2026-05-09.md`. |

### Post-demo (12-31/05)

| # | Acción | Dueño | Fecha tope | Métrica |
|---|---|---|---|---|
| 11 | Trasplante 1: `SessionEvaluation` + `TrainingEvaluationRule` como tablas Alembic en Flask, con `rulesSnapshot/inputSnapshot/rulesVersion` y override que copie snapshots vivos. | Tech lead | 22/05 | Test que verifica que un override post-cambio de rules guarda el snapshot vigente al instante T-1. |
| 12 | Trasplante 2: middleware Flask `before_request` que pueble `g.org_id` desde JWT (equivalente `requireOrg.ts`). Migrar todos los handlers que leen `user.organizationId` (16+ líneas) a `g.org_id`. | Antonio + tech lead | 25/05 | 0 ocurrencias de `user.organizationId` en blueprints; test multi-tenant cross-org devuelve 403. |
| 13 | Trasplante 3: schemas Marshmallow/Pydantic en TODOS los POST/PUT (no sólo serialización de salida); `ValidationError → 400` uniforme. | Antonio | 29/05 | 100% de endpoints POST/PUT con schema declarado; test de payload inválido en 5 endpoints clave. |
| 14 | Migración Alembic seria: baseline desde modelo SQLAlchemy actual; `db.create_all()` queda sólo en `setup_db.py` para dev seed. | DevOps | 26/05 | `alembic history` muestra ≥2 revisiones; `alembic upgrade head` desde DB vacía funciona. |
| 15 | Eliminar OPERATOR y VIEWER del `UserRole` enum (Alembic migration) + default removido o = `STUDENT`. | Antonio | 27/05 | `grep -n "OPERATOR\|VIEWER" app/models/` → 0 (excepto migración de retiro). |
| 16 | Backup pg_dump + retención 7d + restore drill documentado. | DevOps | 31/05 | Drill ejecutado y registrado en `docs/RUNBOOK-BACKUP.md`. |
| 17 | Marcar `dobackv2/training/*` como `@deprecated` en código + banner en frontend `pages/training/*`. | Tech lead | 31/05 | README de submódulo con fecha de corte 30/06/2026. |

---

## 7. Plan 90 días (junio-agosto, cierre Q2)

Foco: **trasplante de las 3 piezas TS → Flask (en sí), deprecación TS, hardening seguridad**.

| # | Acción | Dueño | Fecha tope | Métrica |
|---|---|---|---|---|
| 1 | Cron daily-ranking real (Celery + Redis broker, no APScheduler in-process); job idempotente con lock. | Antonio + DevOps | 15/06 | Ranking de Madrid se calcula a las 02:00 todos los días sin intervención. |
| 2 | Cierre 3-pasos + acta PDF SHA-256 + reversa 24 h: implementación completa con tests. | Antonio + Joel | 30/06 | Test E2E: cerrar convocatoria → acta firmada → revertir <24h → estado consistente. |
| 3 | Sustituir `TrainingAuditLog.organizationId nullable` por NOT NULL + backfill. | Tech lead | 20/06 | Migración Alembic + verificación 0 filas con `organizationId IS NULL`. |
| 4 | Refresh token rotation con `jti` + denylist Redis (si TS sobrevive como cliente externo, si no, sólo Flask). | Antonio | 30/06 | Token usado 2 veces → segundo intento 401. |
| 5 | Endpoint `/api/v1/auth/logout` server-side con denylist. | Antonio | 30/06 | Logout invalida access+refresh inmediatamente. |
| 6 | KID en JWT header + soporte de N secretos válidos simultáneamente (rotación ZDT). | Antonio | 31/07 | Rotación con 0 logout masivo. |
| 7 | Hashing migrado a Argon2id (sólo nuevos altas; legacy se rehash al login). | Antonio | 15/07 | `User.passwordHash` con prefijo `$argon2id$` en todos los altas posteriores. |
| 8 | Logging de seguridad estructurado (auth fail, RFID inválido, override eval) → Sentry + log shipper. | DevOps + Antonio | 15/07 | 100% de eventos de seguridad indexados en el último 30d. |
| 9 | Suite de tests del dominio crítico Flask al ≥40% coverage de `app/services/`. | Joel | 31/07 | `pytest --cov=app/services` ≥40% rama. |
| 10 | iOS: tests automatizados ≥30% coverage del flujo login→listado→ranking; CI con xcodebuild. | Antonio | 15/08 | `xcodebuild test` corre en GH Actions verde. |
| 11 | Deprecación TS: borrar `dobackv2/backend/src/{routes,controllers,services}/training/*` y `dobackv2/frontend/src/pages/{training,formacion}/*`. Schema Prisma `Training*` mantenido sólo lectura para histórico. | Tech lead | 30/06 | PR de deletion mergeado en `main` de dobackv2. |
| 12 | Migrar lectores web a templates Jinja Flask (admin + manager). | Antonio + UI | 31/08 | 0 referencias `pages/training/` en navegación viva. |
| 13 | Versionado API: introducir `/api/v2` aunque arranque vacío + plan de deprecation de v1 documentado. | Tech lead | 31/08 | `/api/v2/health` responde; ADR en `docs/ADR/`. |
| 14 | OWNERS.md por área en los 3 repos; revisor secundario obligatorio en PR a `main`. | Liderazgo | 15/06 | Branch protection requiere 2 approvals en los 3 repos. |
| 15 | Tags/releases: empezar a etiquetar `v0.1.0`, `v0.2.0`, etc. en los 3 repos. | DevOps | 15/06 | `git tag -l` muestra ≥1 tag por repo. |

---

## 8. Métricas de éxito post-cierre (KPI titanium)

| # | KPI | Tipo | Meta |
|---|---|---|---|
| 1 | Cobertura de tests del dominio crítico Flask (`app/services/`) | numérica | ≥40% al 31/07 (hoy ~5%) |
| 2 | Endpoints Flask con `@require_role([...])` correctamente asignado | binaria por endpoint | 100% al 06/05 (hoy parcial con SUPER_ADMIN huérfano) |
| 3 | Incidentes de producción Sev1 en demo CMadrid + 90d post | numérica | 0 |
| 4 | Tiempo de deploy (push a main → producción verificada) | numérica | ≤15 min al 30/06 (hoy `[POR ESTIMAR]` — no hay deploy automatizado) |
| 5 | Override de evaluación con `rulesSnapshot != {}` y `inputSnapshot != {}` | binaria por fila | 100% al 30/06 (hoy 0% por TR-4) |
| 6 | Restore drill ejecutado y verificado | binaria | 1× cumplido en mayo + recurrente mensual |
| 7 | NPS interno del equipo de desarrollo (4 personas: Antonio, Jesús, Joel, tech lead) | numérica | ≥7/10 al 31/07 (hoy `[POR ESTIMAR]`) |
| 8 | Bus factor (commits 90d concentrados en 1 persona) | numérica | ≤60% concentración al 31/08 (hoy ~95% en Antonio + Jesús, según gráfica `git shortlog -sne`) |

---

## 9. Recomendación final

### Diagnóstico (3 frases)

Bajo el rótulo "Training" conviven dos productos disjuntos: el **legalmente cogente** (Convocatoria → Ranking → cierre 3-pasos → acta SHA-256 → GDPR art. 22) vive en `cosigein/training` (Flask) y es lo que el iOS y CMadrid consumen, y el **técnicamente superior** (Zod, multer, multi-tenant guardrail, snapshots inmutables, migraciones granulares) vive en `cosigein/dobackv2` y está operativamente muerto (1 commit 90d). Flask tiene RBAC roto, sin Dockerfile productivo, kiosko mock y override sin snapshot inmutable; dobackv2 no tiene ni Convocatoria ni Ranking ni cierre legal. La elección "TS como base" obliga a reescribir el dominio en Prisma y rehacer 10 endpoints + el iOS, lo que mata la demo CMadrid 11/05.

### Decisión adoptada (vs alternativas)

**Flask = base canónica del dominio** + tres trasplantes no-negociables desde dobackv2 (snapshot inmutable, `g.org_id`, schemas input) + tres fixes propios pre-demo (RBAC matriz de 4, Dockerfile + gunicorn, kiosko sin mock). El submódulo `dobackv2/training/*` y `dobackv2/frontend/src/pages/{training,formacion}/*` se deprecan formalmente con fecha de corte **30/06/2026**.

Alternativas descartadas:
- **TS como base**: ~12-16 semanas, demo cancelada, tira 87 commits 90d.
- **Reescritura desde cero**: ~16-20 semanas, demo cancelada, tira ambos productos.
- **Híbrido permanente**: drift indefinido, audit imposible bajo NDA, doble fuente de verdad.

### Coste estimado (brocha gorda)

| Bloque | Días-persona | Ventana |
|---|---|---|
| Pre-demo (acciones 1-10 §6) | ~10 d-p (Antonio FT + DevOps 30% + Joel 30% + reviewer 20%) | 02/05 → 11/05 |
| Post-demo mayo (acciones 11-17 §6) | ~15 d-p | 12/05 → 31/05 |
| Plan 90d Q2 (§7, sin contar mantenimiento) | ~40-50 d-p | 01/06 → 31/08 |
| **Total Q2** | **~65-75 d-p** | mayo-agosto |

Con equipo de 4, equivale a ~4 meses calendario con foco titanium + mantenimiento de fleet management en paralelo.

### Riesgo principal y plan B

**Riesgo principal:** Antonio (bus factor 1) cae 1 semana antes de la demo y nadie más conoce el flujo Convocatoria/Ranking/cierre.

**Plan B:** (a) pair programming obligatorio en las acciones #2/#5/#6 de §6 antes del 06/05 con Joel o tech lead como segundo conocedor; (b) `docs/RUNBOOK-DEMO-CMADRID.md` (acción #9) escrito de forma que un humano nuevo levante la demo desde cero con sólo el README; (c) si Antonio cae igualmente, postponer demo a 4-6 semanas (opción A3 de Q-2) en vez de presentarla rota — el coste comercial es menor que el de un acta legalmente indefendible bajo NDA.

### Nota crítica para CMadrid — scope acordado para demo 11/05

**Scope que SÍ se demuestra:**
- Login Bearer iOS contra Flask con dominio real.
- Listado de convocatorias del alumno + ranking de la convocatoria.
- Una sesión completa (start → measurement upload → score) con datos reales.
- RBAC funcionando (4 roles, no se puede registrar como ADMIN por body).
- Manager portal con datos reales (no mock).

**Scope que NO está listo (comunicar antes de la demo):**
- Cierre 3-pasos + acta PDF SHA-256 + reversa 24 h: **roadmap Q2, fecha estimada 30/06/2026**.
- Override de evaluación con snapshot inmutable: **30/06/2026**.
- Cron daily-ranking automático: **15/06/2026** (durante demo, ranking se calcula manualmente o on-demand).
- GDPR export end-to-end: **30/06/2026**.
- iOS biometría + ThisDeviceOnly: aplicado al 07/05, validar con CMadrid.
- Tests automatizados ≥40% del dominio: **31/07/2026**.

CMadrid debe firmar este scope reducido en `docs/AUDIT-TITANIUM/STATE-2026-05-09.md` antes del 09/05. Sin firma, **se recomienda postponer demo** (opción Q-2 A3) en vez de presentar carcasa con mock data.

---

*Executive Closure — Training Titanium · 2026-05-01 · 14 verdades de titanio + 25 single-source · 7 CRITICAL + 29 HIGH · base recomendada Flask con trasplantes específicos de dobackv2 · próximo entregable: `04-blueprint-titanium-v0.md`.*
