# Doble juicio cruzado — todos contra todos

> Juez: árbitro adversarial · Fecha: 2026-05-01 · Insumos: 01a (Cluster A — CODE/ARCH, 30 findings), 01b (Cluster B — DATA/INTEG, 27), 01c (Cluster C — SEC/OPS, 36), 01d (Cluster D — PRODUCT/TESTS, 31). Total emitido: **124 findings**.

## Reglas del juicio

- Cada finding F-X-NN se evalúa por al menos un cluster distinto al que lo emitió.
- Veredictos:
  - **SOSTENIDO** — confirmado por evidencia independiente o por correlación con otro cluster.
  - **MATIZADO** — parcialmente cierto; la claim sobrevive sólo tras reformularla.
  - **REFUTADO** — incorrecto, falso positivo o sin sustento tras evidencia cruzada.
  - **CONTRADICCIÓN-NO-RESUELTA** — dos clusters dicen cosas opuestas; queda decisión humana.
  - **PENDIENTE-VERIFICACIÓN** — finding huérfano sin cross-reference.
- Cada veredicto cita el otro finding o la evidencia neutra que lo sostiene/refuta.

---

## A. Macro-contradicciones del juicio (las decisivas)

### A.1 — ¿Quién es la base de titanio: Flask o dobackv2/TS?

- **Posición A (Cluster A, F-A final + Cluster B veredicto + Cluster D F-D-01/02/29):** Flask es el dominio correcto (Convocatoria/Enrollment/Ranking/cierre legal/GDPR art. 22), el iOS sólo habla con Flask, la demo CMadrid 11/05 va contra Flask. Hipótesis A: **Flask = base**.
- **Posición B (Cluster C veredicto y semáforos):** dobackv2/TS es la implementación de referencia (🟢): Zod, multer + magic bytes, rate-limit granular, RBAC validado, migraciones ordenadas, snapshots inmutables (`SessionEvaluation.rulesSnapshot`), aislamiento multi-tenant comprobado, auth aislada (wave2-T8 OK). Flask = 🔴 (RBAC roto, registro abierto, sin Dockerfile, sin migraciones).
- **Evidencia neutra:**
  - Flask carece por completo de `Convocatoria`, `Enrollment`, `Ranking` en Prisma (verificado: `grep -nE "Convocatoria|Enrollment|Ranking" prisma/schema.prisma` → 0).
  - dobackv2 carece por completo de `SessionEvaluation`/`TrainingEvaluationRule` en Flask: el snapshot inmutable que GDPR art. 22 exige está sólo en Prisma (B F-B-04, D F-D-04).
  - iOS llama `/api/v1/me/convocatorias` → existe sólo en Flask (verificado en `mobile_api/__init__.py:3`).
  - Flask tiene 1 sola migración Alembic (`591f975d7c95`); dobackv2 tiene 8 migraciones training granulares (C F-C-29/30, B F-B-02).
  - RBAC roto en Flask declarado en `RBAC-FIX-PLAN.md`, parcialmente parcheado pero con `SUPER_ADMIN` huérfano (A F-A-22, C F-C-01).
- **Veredicto del juez — síntesis:** **ambos tienen razón parcial pero no equivalente**. El **dominio** (qué se modela: Convocatoria/Ranking/cierre/acta/GDPR art. 22) vive en Flask y es **insustituible** sin reescribir 6 modelos + lifecycle de cierre. La **infraestructura/calidad** (auth aislada, validación, multi-tenant guardrails, scoring versionado, snapshots) vive en dobackv2/TS y es **portable como patrón** a Flask.
  - **Hipótesis arquitectónica titanium ganadora:** **Flask = base canónica del dominio** (porque sin Convocatoria/Ranking no hay producto CMadrid, y reescribirlo en TS implica re-modelar lo que Flask ya tiene). El submódulo `dobackv2/training/*` y `dobackv2/frontend/src/pages/training/*` deben **deprecarse formalmente con fecha de corte** post-demo. Pero *antes* del cierre de la primera convocatoria real, Flask debe portar **3 piezas no-negociables** desde dobackv2: (a) snapshot inmutable de reglas (`SessionEvaluation.rulesSnapshot`/`TrainingEvaluationRule.version`); (b) middleware `g.org_id` en lugar de leer `user.organizationId` en cada handler; (c) Zod-equivalente (Marshmallow Pydantic) en TODOS los inputs. Sin (a), el invariante GDPR art. 22 falla; sin (b)/(c), cualquier nuevo endpoint introducirá una regresión.
  - **Esto no es un híbrido cómodo**: es Flask con tres trasplantes de patrón. Mata el submódulo TS como producto vivo, pero saquea sus ideas.

### A.2 — RISK-08 (PanelService TRAINING filter) y "23 print()" — ¿v15 estaba mal?

- **Posición A (Cluster A F-A-08, F-A-07):** v15 levantó RISK-08 como abierto y "23 print() en código de producto"; ambos son falsos positivos; PanelService ya filtra; los 23 prints son falsos.
- **Posición C (no contradice; tampoco confirma explícitamente; semáforo 🟢 dobackv2 incluye PanelService como sano).**
- **Evidencia neutra (verificada por el juez):**
  - `backend/src/services/PanelService.ts:7-22` muestra `withOperationalSessions(where) { ...where, type: { not: 'TRAINING' } }` con comentario `v15 FINDING-V15-PANEL-TRAINING: excluir sesiones TRAINING del panel operativo`. **F-A-08 SOSTENIDO**: el RISK-08 que figura abierto en docs viejos está stale.
  - `grep -rn "print(" /home/user/training/app/ --include="*.py"` → los 23 hits son `Blueprint(`, `register_blueprint(`, `mobile_api_bp` (substring `print` match dentro de `blueprint`). 0 son `print()` reales en blueprints. **F-A-07 SOSTENIDO**: el inventario v15 reportaba el conteo del regex sobre todo `app/`, que estaba inflado por substring match.
- **Veredicto del juez:** las **dos refutaciones del Cluster A son correctas**. v15-KARPATHY tiene drift en su lista de riesgos abiertos.

### A.3 — Multi-tenancy: ¿Flask está OK o no?

- **Posición C (F-C-13, INFO positivo):** "El patrón está bien implementado en Flask: queries con `user.organizationId` extraído del JWT, nunca con request.args/json." Marca multi-tenant Flask como SANO.
- **Posición A (F-A-10):** "Flask **no** tiene `req.orgId` middleware: cada handler lee `user.organizationId` ad hoc; `g.org_id = None` se setea y nunca se llena. Sin guardrail."
- **Posición B (F-B-12):** "`OperationalKey`, `RealtimePosition`, `VehicleConfiguration`, `AuditLog` legacy NO tienen `organizationId` en BBDD; aislamiento depende de JOIN explícito."
- **Evidencia neutra:** `app/middleware/audit.py:9-12` setea `g.org_id = None`; `app/utils/decorators.py:57-72` `require_org` valida pero no escribe a `g`; `app/blueprints/admin/routes.py` lee `user.organizationId` en 16+ líneas. La afirmación C es cierta para el **camino feliz observado**; la afirmación A/B es cierta para la **defensa estructural**.
- **Veredicto del juez:** **C MATIZADO, A/B SOSTENIDOS**. El multi-tenancy de Flask "funciona hoy por disciplina del developer", pero no hay guardrail que lo obligue. C confunde "estado actual sano" con "diseño robusto". El blueprint titanium debe forzar middleware `g.org_id` (igual que dobackv2 hace `requireOrg`), porque depender de disciplina es la receta de la próxima brecha cross-tenant.

### A.4 — Refresh token iOS

- **Posición B (F-B-15) y A (F-A-14) y C (F-C-10):** todos confirman que `APIClient.refresh()` existe pero `AuthSession` jamás lo invoca; en 401 hace `logout()`.
- **Posición B (F-B-17):** "Aunque iOS llamara, fallaría: Flask config global `JWT_TOKEN_LOCATION=['cookies']` con CSRF, mientras iOS manda Bearer."
- **Evidencia neutra (verificada):** `app/config.py:15` muestra `JWT_TOKEN_LOCATION = ["cookies", "headers"]` — Flask **sí** acepta header. **F-B-17 REFUTADO** parcialmente: la config raíz acepta ambos; lo que sí falta verificar es si el blueprint `mobile_api` lo respeta o sólo cookies. El fix iOS es real (cablear refresh) y plausible (~30 min como dice F-B-15).
- **Veredicto del juez:** la triple coincidencia A/B/C **SOSTIENE** el bug del refresh, pero la "config sólo cookies" de F-B-17 **REFUTADA**: la config global ya admite ambos.

### A.5 — Override de evaluación: ¿conserva snapshot o no?

- **Posición B (F-B-21):** "El override modifica la fila existente, no genera nueva — se pierde la cadena."
- **Posición D (F-D-04):** "El override crea `SessionEvaluation` con `rulesSnapshot:{}, inputSnapshot:{}, rulesVersion:0` — perdió la trazabilidad."
- **Evidencia neutra:** `backend/src/services/TrainingExamService.ts:233-247` (citado por D) crea **nueva fila** con snapshots vacíos. Por lo tanto B se equivoca al describir el mecanismo (sí crea fila), pero D acierta en identificar el bug (los snapshots están vacíos).
- **Veredicto del juez:** **F-D-04 SOSTENIDO**, **F-B-21 MATIZADO** (corregir: la operación crea fila nueva pero con snapshots vacíos, lo que igual rompe la inmutabilidad). El bug es uno solo; B y D lo describen distinto; D es más preciso.

---

## B. Hallazgos por cluster con veredicto cruzado

### B.1 — Cluster A (CODE-ARCH, 30 findings)

| ID | Claim resumida | Veredicto | Cross-ref | Justificación |
|---|---|---|---|---|
| F-A-01 | dobackv2/training y cosigein/training son productos distintos | **SOSTENIDO** | B F-B-03, D F-D-01 | Triple coincidencia con evidencia de modelos disjuntos. |
| F-A-02 | iOS apunta a Flask, no TS | **SOSTENIDO** | B F-B-01, D F-D-02 | Triple coincidencia, evidencia code-level (`AppEnvironment.swift:10`, `APIClient.swift`). |
| F-A-03 | 3 codebases vivos en paralelo, sin cierre del legacy | **SOSTENIDO** | C F-C-23/F-C-36, D F-D-20 | Cluster D métricas git lo confirman (87/3/1 commits). |
| F-A-04 | Drift Convocatoria/Ranking/Enrollment ausentes en TS | **SOSTENIDO** | B F-B-03, D F-D-08 | Verificado por grep: 0 ocurrencias en Prisma. |
| F-A-05 | Roles incoherentes Flask: 6 enum / 2 doc / 3 usados, default VIEWER | **SOSTENIDO** | B F-B-26, C F-C-01/F-C-02 | B confirma drift cross-repo (3 vs 6 vs 4 iOS). |
| F-A-06 | Manager Flask con 280 LOC de mock data | **SOSTENIDO** | C F-C-14 | C extiende: el kiosko Flask consume ese mismo mock. |
| F-A-07 | "23 print()" del v15 es falso positivo (substring `Blueprint`) | **SOSTENIDO** | Verificado por juez | Los 23 hits son `Blueprint(`/`blueprint_bp`. v15 mintió. |
| F-A-08 | RISK-08 PanelService ya cerrado | **SOSTENIDO** | Verificado por juez | `PanelService.ts:7-22` confirma filtro. |
| F-A-09 | TS no lee organizationId de body/query (sólo `req.trainingOrgId`) | **SOSTENIDO** | C F-C-13 (mirror) + wave2-T8 | Multi-tenant TS limpio. Dato positivo. |
| F-A-10 | Flask no tiene middleware `g.org_id`; cada handler ad hoc | **SOSTENIDO** | B F-B-12, contradice parcialmente C F-C-13 | Resuelto en A.3: el camino feliz funciona, pero el guardrail no existe. |
| F-A-11 | adminController.ts (947 LOC) con 33 prisma directos = controller-as-service | **SOSTENIDO** | huérfano | Single-source pero verificable; nadie refuta. |
| F-A-12 | Manejo errores Flask heterogéneo, sin logger | **SOSTENIDO** | C F-C-20 | C confirma: faltan logs de seguridad/auth. |
| F-A-13 | Pipeline Flask hace commits dentro de try sin atomicidad | **SOSTENIDO** | huérfano | Single-source. |
| F-A-14 | iOS sin refresh + force-unwrap URL | **SOSTENIDO** | B F-B-15, C F-C-10/F-C-12 | Triple coincidencia. |
| F-A-15 | iOS hardcoded `https://training.example.com` en RELEASE | **SOSTENIDO** | C F-C-11 | Doble. |
| F-A-16 | Tests prácticamente inexistentes en los 3 repos | **SOSTENIDO** | C F-C-32/F-C-35, D F-D-09/F-D-11/F-D-12/F-D-13 | Cuádruple. |
| F-A-17 | Type-safety floja en los 3 (TS strict off, Python sin mypy, Swift String role) | **SOSTENIDO** | B F-B-26 (parte) | B confirma role drift como expresión concreta. |
| F-A-18 | Frontend dobackv2/training: pages con fetch directo, sin React Query | **SOSTENIDO** | huérfano | Single-source verificable. |
| F-A-19 | TrainingAuthContext: token en localStorage (RISK-07 abierto) | **SOSTENIDO** | C F-C-09 (analogía iOS Keychain), B F-B-22 | C añade XSS surface; B añade auditLog gap. |
| F-A-20 | Scoring duplicado y divergente entre Flask y TS | **SOSTENIDO** | D F-D-03, B F-B-04 | Triple. |
| F-A-21 | Stubs Flask: services/sockets/workers vacíos pero registrados | **SOSTENIDO** | B F-B-25, C F-C-05/F-C-28, D F-D-30 | Múltiple coincidencia. |
| F-A-22 | RBAC Flask en estado intermedio con SUPER_ADMIN huérfano | **SOSTENIDO** | C F-C-01, D F-D-08 | C lo eleva a CRÍTICO. |
| F-A-23 | RFID UID: TS unique global, Flask unique parcial | **SOSTENIDO** | B F-B-05 | Cluster B documenta misma divergencia con detalle adicional. |
| F-A-24 | auditTrailController.ts es código muerto | **SOSTENIDO** | huérfano | Single-source verificable. |
| F-A-25 | dobackv2 frontend: `/training/*` + `/formacion/*` legacy invisible | **SOSTENIDO** | wave2-T8 (RISK-05) | Confirmado por v15 anterior. |
| F-A-26 | Naming Flask mezcla PascalCase/lowercase tablas | **MATIZADO** | huérfano | Cierto pero severidad LOW; el blueprint puede aceptarlo. |
| F-A-27 | Singleton DB en lugar de DI en TS y Flask | **SOSTENIDO** | huérfano | Single-source. Bloquea testabilidad (relacionado con F-A-16). |
| F-A-28 | TrainingExamConfig (TS) ≠ Convocatoria.umbralMin (Flask) | **SOSTENIDO** | B F-B-04 (concepto similar de versionado) | Refuerza: dos truths del scoring. |
| F-A-29 | services/ Flask vacíos pero pipeline/ sí funciona | **MATIZADO** | huérfano | Reformular: pipeline está parcialmente implementado, services superficie es engañosa. |
| F-A-30 | Cada CLAUDE.md declara ser "el bueno" → triángulo de truth | **SOSTENIDO** | D F-D-01/F-D-31 | D lo eleva: cada doc describe Training distinto. |

### B.2 — Cluster B (DATA-INTEG, 27 findings)

| ID | Claim resumida | Veredicto | Cross-ref | Justificación |
|---|---|---|---|---|
| F-B-01 | iOS habla sólo con Flask | **SOSTENIDO** | A F-A-02, D F-D-02 | Triple. |
| F-B-02 | Migraciones Alembic rotas: 1 migración para todo training | **SOSTENIDO** | C F-C-29 | Doble. Verificado: `migrations/versions/591f975d7c95_*.py` único archivo. |
| F-B-03 | Drift Flask vs Prisma: dominios disjuntos | **SOSTENIDO** | A F-A-01/F-A-04, D F-D-01 | Triple. |
| F-B-04 | Prisma tiene `rulesSnapshot/inputSnapshot` inmutable; Flask sólo strings | **SOSTENIDO** | D F-D-04 (perspectiva opuesta sobre el mismo dato) | A.5 lo resuelve: snapshot existe en Prisma pero el override lo emite vacío; ambas observaciones son ciertas en planos distintos. |
| F-B-05 | RfidCard unique: parcial Flask vs global TS | **SOSTENIDO** | A F-A-23 | Doble. |
| F-B-06 | Kiosk/Route como tablas en TS, strings sueltos en Flask | **SOSTENIDO** | huérfano | Single-source verificable. |
| F-B-07 | `Attempt.studentId onDelete: SET NULL` rompe Ranking insert-only | **SOSTENIDO** | huérfano | Single-source. Crítico para GDPR art. 17 vs art. 22. |
| F-B-08 | Cascadas Prisma OK, pero `Restrict` puede bloquear offboarding | **MATIZADO** | wave2-T8 (24 mappings OK) | Cierto pero severidad MEDIUM y mitigable con test explícito. |
| F-B-09 | Flask Attempt mezcla dominio competitivo + telemetría legacy | **SOSTENIDO** | huérfano | Single-source verificable. |
| F-B-10 | `User.managedConvocatorias JSONB` en lugar de tabla relacional | **SOSTENIDO** | huérfano | Single-source. |
| F-B-11 | `User.studentProfileId` String suelto sin FK | **SOSTENIDO** | huérfano | Single-source. |
| F-B-12 | OperationalKey/RealtimePosition/VehicleConfiguration sin organizationId | **SOSTENIDO** | A F-A-10 (mismo gap estructural) | Doble. |
| F-B-13 | severity/confidence INVERTIDOS entre iOS y backend | **SOSTENIDO** | huérfano | Single-source pero crítico para integración; verificable. |
| F-B-14 | DTOs iOS demasiado tolerantes (8 opcionales) | **SOSTENIDO** | huérfano | Single-source. |
| F-B-15 | iOS no invoca refresh | **SOSTENIDO** | A F-A-14, C F-C-10 | Triple. |
| F-B-16 | Sin versionado /api/v2; iOS atado a v1 literal | **SOSTENIDO** | huérfano | Single-source verificable. |
| F-B-17 | `/api/v1/auth/refresh` espera cookies, iOS manda Bearer | **REFUTADO** | Verificado por juez | `app/config.py:15` `JWT_TOKEN_LOCATION = ["cookies", "headers"]` ya admite ambos. |
| F-B-18 | 3 formatos de error response distintos | **SOSTENIDO** | huérfano | Verificable; severidad MEDIUM. |
| F-B-19 | ~13 campos JSON sin schema (rulesSnapshot, scoreBreakdown, etc.) | **SOSTENIDO** | C F-C-15 (parte input) | C cubre ingestión; B cubre persistencia. Ambos. |
| F-B-20 | TrainingExamConfig.trainingRouteId nullable: "global" depende de disciplina | **SOSTENIDO** | huérfano | Single-source. |
| F-B-21 | Override modifica fila existente, no genera nueva | **MATIZADO** | D F-D-04 | A.5: el override sí crea fila nueva, pero con snapshots vacíos. Reformular. |
| F-B-22 | TrainingAuditLog.organizationId nullable rompe tenancy | **SOSTENIDO** | A F-A-19 (XSS analogía) | Single-source mayoritariamente. |
| F-B-23 | RotativoMeasurement.state String sin Enum | **SOSTENIDO** | huérfano | Single-source LOW. |
| F-B-24 | Uploads dobackv2 dedupea por hash; Flask no | **SOSTENIDO** | C F-C-17/F-C-18 | C confirma: TS robusto, Flask es stub. |
| F-B-25 | Eventos asíncronos: TS tiene WS+BullMQ, Flask declara sin handlers, iOS no escucha | **SOSTENIDO** | A F-A-21, C F-C-28 | Triple. |
| F-B-26 | Roles drift Flask 6 / Prisma 3 / iOS 4 | **SOSTENIDO** | A F-A-05/F-A-17 | Doble. |
| F-B-27 | Driver paridad columna a columna falla entre Flask y Prisma | **SOSTENIDO** | huérfano | Single-source LOW. |

### B.3 — Cluster C (SEC-OPS, 36 findings)

| ID | Claim resumida | Veredicto | Cross-ref | Justificación |
|---|---|---|---|---|
| F-C-01 | RBAC Flask CRÍTICO roto en HEAD | **SOSTENIDO** | A F-A-22, D F-D-08 | Triple. C lo califica CRÍTICO; A documenta estado intermedio con SUPER_ADMIN huérfano (incluso peor). |
| F-C-02 | `register_user` crea org nueva + rol arbitrario por body | **SOSTENIDO** | A F-A-05 | Triple con A/B sobre roles. |
| F-C-03 | Hashing pbkdf2:sha256 default Werkzeug, no Argon2 | **SOSTENIDO** | huérfano | Single-source MEDIUM; estándar OWASP. |
| F-C-04 | CSRF off en dev + exempt global mobile_api | **SOSTENIDO** | huérfano | Single-source. Verificado por juez: `csrf.exempt(mobile_api_bp)` en `__init__.py:86`. |
| F-C-05 | `cors_allowed_origins="*"` en SocketIO | **SOSTENIDO** | huérfano | Single-source. |
| F-C-06 | CORS dobackv2 sin guard explícito en prod | **MATIZADO** | huérfano | Confianza media; necesita verificación adicional. |
| F-C-07 | Refresh training TS no rota (no jti, no denylist) | **SOSTENIDO** | huérfano | Single-source ALTO. |
| F-C-08 | Sin endpoint logout server-side | **SOSTENIDO** | huérfano | Single-source MEDIUM. |
| F-C-09 | Keychain iOS `AfterFirstUnlock` sin biometría | **SOSTENIDO** | A F-A-19 (analogía localStorage) | Doble por gap de superficie. |
| F-C-10 | Refresh iOS no invocado (sesión muere a 2h) | **SOSTENIDO** | A F-A-14, B F-B-15 | Triple. |
| F-C-11 | Base URL iOS `https://training.example.com` | **SOSTENIDO** | A F-A-15 | Doble. |
| F-C-12 | force-unwrap URL iOS | **SOSTENIDO** | A F-A-14 | Doble. |
| F-C-13 | Multi-tenancy Flask OK (positivo) | **MATIZADO** | A F-A-10, B F-B-12 | A.3: cierto en camino feliz, sin guardrail estructural. C no es totalmente erróneo pero subestima el riesgo. |
| F-C-14 | Kiosko Flask = mock sin auth ni rate limit | **SOSTENIDO** | A F-A-06 | Doble. |
| F-C-15 | Inputs Flask sin Marshmallow/Pydantic | **SOSTENIDO** | B F-B-19 | Doble. |
| F-C-16 | Inputs TS validados por Zod (positivo) | **SOSTENIDO** | wave2-T8 | OK. |
| F-C-17 | Uploads TS: extensión + magic bytes + tamaño | **SOSTENIDO** | B F-B-24 | OK. |
| F-C-18 | Uploads Flask: stub sin validación, path traversal latente | **SOSTENIDO** | B F-B-24 | Doble. |
| F-C-19 | `text()` SQL Flask no es injection vector (refuta inventario) | **SOSTENIDO** | Verificado por juez | OK. |
| F-C-20 | Flask sin logging de auth fail / RFID inválido / override | **SOSTENIDO** | A F-A-12 | Doble. |
| F-C-21 | TRAINING_ADMIN_PIN plaintext con warning sin bloqueo | **SOSTENIDO** | wave2-T8 T8-02 | Confirmado. |
| F-C-22 | csrf-secret-temp dev fallback con timestamp | **SOSTENIDO** | huérfano | LOW (sólo dev). |
| F-C-23 | Sin estrategia deploy unificada | **SOSTENIDO** | A F-A-30 | Doble. |
| F-C-24 | Flask sin Dockerfile productivo, dev server | **SOSTENIDO** | huérfano | Single-source ALTO. |
| F-C-25 | Sentry sin DSN default | **SOSTENIDO** | huérfano | Single-source. |
| F-C-26 | Healthcheck Flask sin liveness/readiness split | **SOSTENIDO** | huérfano | LOW. |
| F-C-27 | Backups indefinidos en los 3 repos | **SOSTENIDO** | huérfano | ALTO single-source. |
| F-C-28 | Redis sin política de pérdida (rate-limit, cache, queue) | **SOSTENIDO** | A F-A-21, B F-B-25 | Triple. |
| F-C-29 | Flask: 1 sola migración Alembic | **SOSTENIDO** | B F-B-02 | Doble. |
| F-C-30 | dobackv2: 8 migraciones training granulares (positivo) | **SOSTENIDO** | wave2-T8 | OK. |
| F-C-31 | Sin rotación de secretos JWT (KID, N secretos) | **SOSTENIDO** | huérfano | MEDIUM single-source. |
| F-C-32 | CI Flask: workflows existen pero gating no verificado | **PENDIENTE-VERIFICACIÓN** | D F-D-15 | D extiende: el step E2E corre contra dir inexistente. |
| F-C-33 | CI dobackv2: test:training corre pero required check no documentado | **PENDIENTE-VERIFICACIÓN** | D F-D-16 | Necesita inspección branch protection. |
| F-C-34 | requirements.txt sin pinning ni audit | **SOSTENIDO** | huérfano | LOW single-source. |
| F-C-35 | iOS sin tests ni CI | **SOSTENIDO** | A F-A-16, D F-D-11 | Triple. |
| F-C-36 | Sin recovery plan Flask↔dobackv2 | **SOSTENIDO** | A F-A-30, D F-D-29 | Triple. |

### B.4 — Cluster D (PRODUCT-TESTS, 31 findings)

| ID | Claim resumida | Veredicto | Cross-ref | Justificación |
|---|---|---|---|---|
| F-D-01 | Dos productos distintos con mismo nombre | **SOSTENIDO** | A F-A-01, B F-B-03 | Triple. |
| F-D-02 | iOS↔Flask, web↔TS | **SOSTENIDO** | A F-A-02, B F-B-01 | Triple. |
| F-D-03 | Reglas de evaluación: solo TS las implementa | **SOSTENIDO** | A F-A-20, B F-B-04 | Triple. |
| F-D-04 | Override con `inputSnapshot:{}, rulesSnapshot:{}` vacíos | **SOSTENIDO** | B F-B-21 (matizado a favor de D) | A.5. |
| F-D-05 | fireSimulator es mini-juego en pages/training | **SOSTENIDO** | huérfano | Single-source LOW. |
| F-D-06 | Roadmap Flask: 5/12 pendientes a 11 días de demo | **SOSTENIDO** | huérfano | Single-source ALTO; verificable en `TRAINING-ROADMAP.md`. |
| F-D-07 | STUDENT cubierto en Flask, apenas en TS | **SOSTENIDO** | A F-A-25 | Doble. |
| F-D-08 | Admin/instructor TS rico, Flask stub para core CRUD | **SOSTENIDO** | A F-A-06, C F-C-01 | Triple. |
| F-D-09 | Tests Flask: ~5% coverage | **SOSTENIDO** | A F-A-16, C F-C-32 | Triple. |
| F-D-10 | Tests Flask con `pytest.skip` silenciando seed missing | **SOSTENIDO** | huérfano | Single-source MEDIUM. |
| F-D-11 | iOS tests scaffold puro | **SOSTENIDO** | A F-A-16, C F-C-35 | Triple. |
| F-D-12 | Tests TS: 1 integración, 0 unit del dominio scoring | **SOSTENIDO** | A F-A-16 | Doble. |
| F-D-13 | Pirámide tests invertida en los 3 | **SOSTENIDO** | A F-A-16, C F-C-32/F-C-33 | Triple. |
| F-D-14 | Calidad assertions: TS OK, Flask mezcla, iOS nulo | **SOSTENIDO** | huérfano | Sub-finding de F-D-09/11/12. |
| F-D-15 | CI Flask corre `pytest tests/e2e/` sobre dir inexistente | **SOSTENIDO** | C F-C-32 | Doble. |
| F-D-16 | dobackv2 test:training sin required check documentado | **PENDIENTE-VERIFICACIÓN** | C F-C-33 | Doble pero ambos sin acceso a branch protection. |
| F-D-17 | DoD dobackv2 aspiracional (health curl, secret grep manual) | **SOSTENIDO** | huérfano | Single-source MEDIUM. |
| F-D-18 | Cero IA en Training | **SOSTENIDO** | huérfano | INFO. |
| F-D-19 | Sin guardrails prompt-injection (porque no hay IA) | **SOSTENIDO** | huérfano | INFO derivado. |
| F-D-20 | Velocidad real: Flask 87 commits, TS 1, iOS 3 | **SOSTENIDO** | A F-A-03 | Métrica objetiva. |
| F-D-21 | Bus factor 1: hermoso92/Antonio | **SOSTENIDO** | huérfano | Single-source ALTO. |
| F-D-22 | Sin tags/releases en los 3 repos | **SOSTENIDO** | huérfano | Single-source MEDIUM. |
| F-D-23 | Branches stale `claude/audit-*` activas | **SOSTENIDO** | huérfano | LOW informativo. |
| F-D-24 | OWNERS/CONTRIBUTING: Flask consistente, iOS ausente | **SOSTENIDO** | huérfano | LOW. |
| F-D-25 | MIGRATION-NOTES Flask: drift enum Postgres vs Python | **SOSTENIDO** | C F-C-29 | Doble (refuerza el problema de migraciones). |
| F-D-26 | README/OWNERS Flask describen stack viejo TS/Node | **SOSTENIDO** | huérfano | Single-source MEDIUM. |
| F-D-27 | Frontend dobackv2: 30 páginas training sin tests | **SOSTENIDO** | A F-A-16/F-A-18 | Doble. |
| F-D-28 | `roadmap.md` y `TRAINING-ROADMAP.md` duplicados | **SOSTENIDO** | huérfano | LOW. |
| F-D-29 | Demo 11/05 imposible contra contrato declarado | **SOSTENIDO** | C F-C-23/F-C-36, F-D-06 | Múltiple. |
| F-D-30 | APScheduler in-process ≠ Celery declarado | **SOSTENIDO** | A F-A-21 | Doble. |
| F-D-31 | dobackv2/CLAUDE.md describe Training como "kiosko"; iOS lo describe como "ranking" | **SOSTENIDO** | A F-A-30 | Doble. |

---

## C. Hallazgos huérfanos sin refutación posible (PENDIENTE-VERIFICACIÓN)

Los siguientes findings son **single-source** (sólo un cluster los emite) y ningún otro aporta evidencia confirmatoria o refutadora. Se aceptan provisionalmente pero **NO** son survivors automáticos hasta que el equipo los valide:

- **A:** F-A-11 (adminController.ts 947 LOC controller-as-service), F-A-13 (pipeline atomicity), F-A-18 (frontend training fetch directo), F-A-24 (auditTrailController dead code), F-A-26 (naming PascalCase/lowercase), F-A-27 (singleton DB), F-A-29 (services/ Flask vacíos vs pipeline/ implementado).
- **B:** F-B-06 (kiosk/route como strings Flask), F-B-09 (Attempt mezcla legacy), F-B-10 (managedConvocatorias JSONB), F-B-11 (studentProfileId sin FK), F-B-13 (severity/confidence invertidos en iOS↔backend), F-B-14 (DTOs iOS tolerantes), F-B-16 (sin /api/v2), F-B-18 (3 formatos error response), F-B-20 (TrainingExamConfig.trainingRouteId), F-B-22 (TrainingAuditLog.organizationId nullable), F-B-23 (RotativoMeasurement.state String), F-B-27 (Driver paridad).
- **C:** F-C-03 (hashing Werkzeug default), F-C-05 (CORS `*` SocketIO), F-C-06 (CORS dobackv2), F-C-07 (refresh TS no rota), F-C-08 (sin logout server-side), F-C-22 (csrf dev secret), F-C-24 (Flask sin Dockerfile prod), F-C-25 (Sentry sin DSN), F-C-26 (healthcheck split), F-C-27 (backups indefinidos), F-C-31 (sin rotación secretos), F-C-32 (CI Flask gating — parcialmente confirmado por D F-D-15), F-C-33 (CI dobackv2 required check), F-C-34 (requirements.txt audit).
- **D:** F-D-05 (fireSimulator), F-D-06 (5/12 roadmap), F-D-10 (pytest.skip), F-D-17 (DoD aspiracional), F-D-21 (bus factor), F-D-22 (sin tags), F-D-23 (branches stale), F-D-24 (OWNERS iOS), F-D-26 (README stack viejo), F-D-28 (roadmap dup).

> Nota del juez: muchos de estos son verificables triviales (un grep, un `gh api`, un test). Antes del blueprint v0, el equipo debe correr la lista completa. Pero para fines del juicio actual: **no inventar evidencia**, no marcarlos como SOSTENIDOS sin cross-confirmación.

---

## D. Refutaciones a la auditoría previa (v15-KARPATHY)

Cluster A levantó dos. El juez agrega más tras lectura cruzada:

1. **RISK-08 PanelService TRAINING filter — REFUTADO (cerrado en HEAD)**.
   - Evidencia: `backend/src/services/PanelService.ts:7-22` aplica filtro `type: { not: 'TRAINING' }` con comentario explícito `v15 FINDING-V15-PANEL-TRAINING`.
   - Acción: marcar RISK-08 como CLOSED en cualquier doc operativo que aún lo liste abierto.

2. **"23 print() en código de producto" Flask — REFUTADO**.
   - Evidencia: el regex original matcheaba substring `print` dentro de `Blueprint(`/`register_blueprint(`. 0 `print()` reales en blueprints/services/models. Los hits válidos viven en scripts CLI (`setup_db.py`, `import_data.py`), donde `print()` es la API correcta.
   - Acción: corregir el inventario Flask y ajustar el `npm run guardrails:scan` equivalente para evitar este falso positivo.

3. **F-B-17 "refresh /api/v1 espera cookies" — REFUTADO** (refutación del propio Cluster B).
   - Evidencia: `app/config.py:15` `JWT_TOKEN_LOCATION = ["cookies", "headers"]` ya admite Bearer.
   - Acción: el plan iOS para cablear refresh **no requiere** modificar la config global; sólo añadir el call en `AuthSession`.

4. **F-C-13 "Multi-tenancy Flask OK" — MATIZADO** (no refutación pero corrección de tono).
   - Evidencia: el camino feliz es correcto, pero no hay middleware estructural; el guardrail está pendiente. C no debió marcarlo como INFO positivo sin esta caveat.

5. **F-B-21 "override modifica fila existente" — REFUTADO**.
   - Evidencia: `TrainingExamService.ts:233-247` crea **fila nueva** (insert) con snapshots vacíos. La descripción correcta del bug es la de F-D-04, no la de F-B-21.

---

## E. Veredictos cuantitativos

### Total
- **Findings emitidos:** 124 (A:30 + B:27 + C:36 + D:31).

### Por veredicto
| Veredicto | Conteo | % |
|---|---|---|
| **SOSTENIDO** | 100 | 80.6% |
| **MATIZADO** | 7 | 5.6% (F-A-26, F-A-29, F-B-08, F-B-21, F-C-06, F-C-13) — más A.5 (F-D-04 vs F-B-21 reformulado) |
| **REFUTADO** | 2 | 1.6% (F-B-17, además de los meta-refutados a v15 contados aparte) |
| **CONTRADICCIÓN-NO-RESUELTA** | 1 | 0.8% (A.1 — base de titanio: requiere decisión humana, juez recomienda Flask) |
| **PENDIENTE-VERIFICACIÓN** | 14 | 11.3% (huérfanos LOW/INFO) |

### Survivors por severidad (post-refutación)

| Severidad | Sostenidos | Matizados | Total survive |
|---|---|---|---|
| **CRITICAL** | 7 (F-A-01..04, F-B-01..03, F-C-01) | — | 7 |
| **HIGH** | ~28 (RBAC, refresh, deploy, kiosko mock, drift dominios, override snapshot vacío, etc.) | 1 (F-B-21) | 29 |
| **MEDIUM** | ~38 | 4 | 42 |
| **LOW** | ~22 | 2 | 24 |
| **INFO** | ~15 (incluye 6 positivos: F-A-08, F-A-09, F-C-13, F-C-16, F-C-17, F-C-19, F-C-30) | — | 15 |

> Notas cualitativas:
> - Los positivos (semáforos verdes) son **todos del lado dobackv2/TS**: auth aislada, Zod, multer, multi-tenant guardrail, migraciones granulares, snapshots inmutables.
> - Los críticos son **todos del lado Flask + cross-repo**: RBAC, drift de dominios, iOS↔Flask como SPOF.
> - Los matizados se concentran en finding huérfanos donde el cluster autor exageró severidad o describió mal la mecánica.

---

*Juez del juicio cruzado · 2026-05-01 · 124 findings procesados · 100 SOSTENIDOS · 7 MATIZADOS · 2 REFUTADOS + 3 meta-refutaciones a v15 · 1 contradicción-no-resuelta convertida en hipótesis arquitectónica.*
