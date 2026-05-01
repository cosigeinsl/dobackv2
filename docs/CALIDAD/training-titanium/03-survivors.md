# Survivors — verdad operativa post-refutación

> Salida del juicio cruzado (`02-cross-refutation.md`). Sólo lo que sobrevive a la crítica adversarial. Esta es la base sobre la que se construye el blueprint titanium v0.

---

## 1. Verdades de titanio (SOSTENIDAS por ≥2 clusters, severity ≥ HIGH)

> Reformuladas por el juez. No son las claims literales de los clusters; son la versión sintetizada que pesa para el blueprint.

### TR-1 — Bajo el rótulo "Training" conviven dos productos disjuntos
- **Reformulación del juez:** lo que el repo `training` (Flask) modela (oposición pública con Convocatoria→Enrollment→Attempt→Ranking→cierre 3-pasos→acta SHA-256→reversa 24 h→GDPR art. 22 doble validación) y lo que `dobackv2/training` (Prisma/TS) modela (kiosko de práctica con TrainingSession→SessionEvaluation APTO/SUSPENSO por sesión individual con override 1-firma) **no son ni el mismo dominio ni fases temporales del mismo producto**.
- **Cross-evidencia:** A F-A-01/F-A-04, B F-B-03 (tabla de drift), D F-D-01.
- **Dueño natural:** decisión cross-repo (Antonio + Jesús + lead técnico).
- **Por qué pesa para el blueprint:** cualquier afirmación tipo "unificamos training" es vacía hasta que se decida cuál dominio desaparece. Ver §4 contradicción A.1.

### TR-2 — El cliente iOS es exclusivamente Flask
- **Reformulación:** `training-ios` consume `/api/v1/me`, `/me/convocatorias`, `/convocatorias/{id}/ranking`, `/attempts/{id}` — todos endpoints que **sólo** existen en Flask. El submódulo TS no tiene equivalente y los roles que iOS espera (`STUDENT/ADMIN/MANAGER/SUPER_ADMIN`) corresponden a Flask `UserRole`, no a Prisma `TrainingRole`.
- **Cross-evidencia:** A F-A-02, B F-B-01, D F-D-02.
- **Dueño natural:** training (Flask) + training-ios (Antonio).
- **Por qué pesa:** mata cualquier opción "titanium = TS"; cambiar el iOS al submódulo TS implica reescribir el dominio Convocatoria/Ranking en Prisma y rehacer 10 endpoints + DTOs.

### TR-3 — El submódulo TS tiene la única pieza GDPR art. 22 implementada (snapshot inmutable de reglas)
- **Reformulación:** `SessionEvaluation.{rulesSnapshot Json, inputSnapshot Json, rulesVersion Int, evaluatedBy enum}` + `TrainingEvaluationRule.{version, effectiveDate, expiryDate, deprecated}` materializan en BBDD el invariante "qué reglas se aplicaron en cada evaluación, persistidas e inmutables". Flask lo "promete" con strings (`Attempt.criteriaVersionPinned/normalizerVersionPinned`) que **no apuntan a registro persistido**: si las thresholds cambian, no se puede recuperar la versión histórica.
- **Cross-evidencia:** B F-B-04, A F-A-28, D F-D-03/F-D-04.
- **Dueño natural:** dobackv2 (origen del patrón) → portar a training (Flask) como modelos Alembic dedicados.
- **Por qué pesa:** **es el invariante legal del producto CMadrid**. Sin esto, una decisión APTO/SUSPENSO es indefendible en juicio. NO es opcional para titanium.

### TR-4 — Override de evaluación pierde trazabilidad incluso en TS
- **Reformulación:** `TrainingExamService.createManualOverride` (TS) sí inserta nueva `SessionEvaluation` (no muta la previa, contra lo que dice F-B-21), pero la inserta con `rulesSnapshot:{}, inputSnapshot:{}, rulesVersion:0`. La razón se conserva (Zod min(10).max(500)) y se loguea en `TrainingAuditLog SESSION_EVALUATION_OVERRIDDEN`, pero el snapshot de qué reglas/datos había es **vacío**. Es decir, el invariante TR-3 está roto incluso en su mejor implementación.
- **Cross-evidencia:** D F-D-04 (preciso); B F-B-21 (impreciso, matizado por el juez).
- **Dueño natural:** dobackv2 (corregir antes de portar) o ya en su versión Flask (corregir al portar).
- **Por qué pesa:** una **regresión silenciosa** del invariante de TR-3. El blueprint titanium debe forzar que el override copie los snapshots vivos al momento del override.

### TR-5 — RBAC Flask roto en HEAD (parcialmente parcheado, peor de lo que parece)
- **Reformulación:** `RBAC-FIX-PLAN.md` describe 13 endpoints sin gating correcto, sidebar único para todo logueado, `DELETE /sessions/<id>` sin role check. El parche aplicado introdujo `SUPER_ADMIN` en decoradores de blueprints sin que la matriz original (2 roles) lo contemple. Resultado: estado intermedio entre v0 roto y v1 fixed, con SUPER_ADMIN huérfano. Combinado con `register_user(role=data.get("role", "VIEWER"))` permitiendo subir el rol por body, y `User.role default=VIEWER` (silently denied).
- **Cross-evidencia:** C F-C-01 (CRÍTICO), C F-C-02, A F-A-05/F-A-22, D F-D-08.
- **Dueño natural:** training (Flask) — Antonio + reviewer.
- **Por qué pesa:** **bloqueante absoluto para demo CMadrid 11/05**. Un MANAGER puede borrar Attempts (rompe Ranking insert-only). Cualquier persona puede registrarse como ADMIN.

### TR-6 — Flask no tiene Dockerfile productivo + corre dev server
- **Reformulación:** `docker-compose.yml` Flask sólo levanta postgres+redis; el servicio app no tiene Dockerfile en la compose. Despliegue documentado = `python wsgi.py` (Flask dev server: single-thread, no DoS protection). Migraciones Alembic = 1 sola para todo training. SocketIO/Celery declarados pero handlers vacíos (deuda + scheduler in-process APScheduler ≠ Celery declarado).
- **Cross-evidencia:** C F-C-24 + C F-C-29 + B F-B-02 + D F-D-30.
- **Dueño natural:** training (Flask) — DevOps.
- **Por qué pesa:** **demo 11/05 sin Dockerfile/gunicorn = caída en plena demo**. Y sin migraciones ordenadas, no hay path de evolución a partir del primer dato real persistido.

### TR-7 — Recovery plan inexistente: Flask es SPOF para iOS
- **Reformulación:** Si Flask cae el día de la demo, el iOS no tiene fallback porque hardcodea `URL(string: "https://training.example.com")!` (placeholder) en RELEASE y `http://localhost:5000` en DEBUG. No hay `Config.xcconfig`. Y dobackv2 no replica el dominio Convocatoria/Ranking, así que aunque cambiara el baseURL, los endpoints no existen.
- **Cross-evidencia:** A F-A-15, B F-B-01/F-B-16, C F-C-11/F-C-23/F-C-36, D F-D-29.
- **Dueño natural:** training-ios (Antonio) + training (deploy).
- **Por qué pesa:** SPOF en la demo, runbook ausente.

### TR-8 — Refresh token: tres bugs convergentes en iOS
- **Reformulación:** (a) iOS no llama `APIClient.refresh()` nunca (`AuthSession` hace logout en 401); (b) Keychain con `kSecAttrAccessibleAfterFirstUnlock` sin biometría ni `ThisDeviceOnly` (sincroniza vía iCloud); (c) en TS, refresh no rota (no jti, no denylist) y no hay logout server-side. Resultado: alumno expulsado cada 2h en demo, y un refresh filtrado vive 24 h sin posibilidad de invalidación.
- **Cross-evidencia:** A F-A-14, B F-B-15, C F-C-07/F-C-08/F-C-09/F-C-10.
- **Dueño natural:** training-ios + dobackv2.
- **Por qué pesa:** UX rota en demo + brecha de seguridad estructural.

### TR-9 — Cobertura de tests inexistente en los 3 repos sobre el dominio crítico
- **Reformulación:** Flask ~5% (10 tests `mobile_api`, con `pytest.skip` silencioso si seed missing); iOS 0% (un `@Test func example()` vacío + UI test de launch); dobackv2 con integración OK (708 LOC, 34 it, RBAC + cross-org isolation) pero **0 unit tests del `TrainingExamService` (motor APTO/SUSPENSO)**. El frontend dobackv2 tiene 30 páginas training con 0 tests. El cron daily-ranking, el cierre 3-pasos, el acta SHA-256, el override con snapshot — ninguno tiene test alguno.
- **Cross-evidencia:** A F-A-16, C F-C-32/F-C-33/F-C-35, D F-D-09..14.
- **Dueño natural:** Joel (QA) + Antonio.
- **Por qué pesa:** **el dominio legalmente sensible bajo GDPR art. 22 va a producción sin red**.

### TR-10 — Manager portal Flask + kiosko Flask consumen 280 LOC de mock data hardcoded
- **Reformulación:** `app/blueprints/manager/routes.py:54-336` define `CONVOCATORIAS = [...]` y `CANDIDATOS = [...]` con datos personales inventados (nombres, plazas, notas R01..R08). El kiosko Flask (`app/blueprints/kiosko/routes.py:9-10`) **importa** ese mismo mock y opera sobre listas en memoria sin DB ni multi-tenancy ni auth (recibe `plaza` por URL string). El `ranking_service.py` real existe pero convive con el mock sin feature flag.
- **Cross-evidencia:** A F-A-06, C F-C-14.
- **Dueño natural:** training (Flask) — Manager + Kiosko owners.
- **Por qué pesa:** la demo CMadrid puede mostrar "Carlos Rodríguez con 8.5" como si fuera real. Y cualquier persona en la red Madrid puede entrar al `/kiosko/` sin auth.

### TR-11 — Dominios disjuntos también en datos: drift de modelo
- **Reformulación:** Convocatoria/Enrollment/Ranking sólo en Flask. SessionEvaluation/TrainingEvaluationRule/TrainingKiosk/TrainingRoute/TrainingExamConfig sólo en TS. RfidCard.uid: Flask permite reasignación tras revoke (índice parcial unique only-active); TS lo bloquea globalmente — el caso operativo "tarjeta perdida → re-emisión con mismo UID" se cae en TS. Si titanium = Flask, hay que portar SessionEvaluation/TrainingEvaluationRule. Si titanium = TS, hay que portar Convocatoria + lifecycle de cierre.
- **Cross-evidencia:** A F-A-04/F-A-23/F-A-28, B F-B-03/F-B-04/F-B-05/F-B-06, D F-D-03/F-D-08.
- **Dueño natural:** decisión arquitectónica (§4) + dueños de schema en cada repo.
- **Por qué pesa:** la elección de base define el costo total del titanium.

### TR-12 — Roles fragmentados: 6 (Flask) vs 3 (Prisma) vs 4 (iOS)
- **Reformulación:** `UserRole` Flask {SUPER_ADMIN, ADMIN, MANAGER, STUDENT, OPERATOR, VIEWER} + comentario "OPERATOR/VIEWER pendiente remover". Default `VIEWER`. Prisma `TrainingRole` {ALUMNO, INSTRUCTOR, ADMIN_TRAINING}. iOS asume {STUDENT, ADMIN, MANAGER, SUPER_ADMIN}. CLAUDE.md dice "2 roles". RBAC-FIX-PLAN dice "2 roles". Blueprints usan `SUPER_ADMIN` en 16+ decoradores. Nada cuadra.
- **Cross-evidencia:** A F-A-05/F-A-17, B F-B-26, C F-C-01/F-C-02.
- **Dueño natural:** training (Flask) — definir matriz canónica única.
- **Por qué pesa:** prerequisito del fix RBAC; sin esto, RBAC-FIX-PLAN se aplica sobre arena.

### TR-13 — Bus factor 1 + 87 commits Flask vs 1 commit dobackv2 vs 3 iOS en 90 días
- **Reformulación:** Flask es el repo activo del producto (87 commits 90d, equipo de 4 con `OWNERS.md`). iOS = 3 commits (Antonio único). dobackv2/training = 1 commit relevante (congelado). Si Antonio cae 1 semana antes de la demo, el proyecto se detiene.
- **Cross-evidencia:** D F-D-20/F-D-21, A F-A-03.
- **Dueño natural:** liderazgo.
- **Por qué pesa:** confirma que **dobackv2/training está muerto operativamente**, refuerza A.1 — Flask es el producto vivo aunque dobackv2 sea técnicamente mejor.

### TR-14 — Pipeline de scoring Flask incompleto (5/12 roadmap pendientes a 11 días de demo)
- **Reformulación:** `TRAINING-ROADMAP.md` lista pendientes: T8 (ingesta+detector+scoring), T9 (cron daily-ranking), T10 (cierre 3 pasos + acta PDF + reversa 24h), T11 (Dashboard STUDENT + Matriz MANAGER), T12 (Auditoría + GDPR export). ~42h declaradas. `app/services/stability_processor.py` vacío. APScheduler in-process en lugar del Celery declarado. La pieza legal del producto (cierre 3-pasos + acta SHA-256) **no existe todavía**.
- **Cross-evidencia:** D F-D-06/F-D-29, A F-A-21, F-D-30.
- **Dueño natural:** training (Flask) — equipo completo.
- **Por qué pesa:** la demo será de carcasa, no de producto. El blueprint debe aceptar esta realidad y planificar cierre real para Fase 2.

---

## 2. Verdades sólidas pero de un solo cluster (SOSTENIDAS, single-source)

Marcadas con asterisco. El blueprint las acepta provisionalmente; el equipo debe verificar antes de implementar.

- **TR-S-1\*** — adminController.ts (947 LOC) tiene 33 llamadas directas a `prisma.*` desde el handler; controller-as-service violación del patrón presentation/business/data (A F-A-11). HIGH.
- **TR-S-2\*** — Flask `Attempt` mezcla 14 columnas legacy fleet con dominio competitivo; `studentId onDelete:SET NULL` rompe Ranking insert-only (B F-B-07/F-B-09). MEDIUM.
- **TR-S-3\*** — `User.managedConvocatorias JSONB` sin tabla relacional ni audit de quién hizo manager a quién (B F-B-10). MEDIUM.
- **TR-S-4\*** — `User.studentProfileId` String suelto sin FK (B F-B-11). LOW.
- **TR-S-5\*** — `AttemptEvent.severity/confidence` documentados invertidos entre iOS y backend (B F-B-13). HIGH (verificar; bloqueante de cualquier integración futura).
- **TR-S-6\*** — Sin versionado API: ni Flask ni TS exponen `/api/v2`; iOS atado a `v1` literal (B F-B-16). MEDIUM.
- **TR-S-7\*** — 3 formatos de error response distintos entre Flask, TS, iOS (B F-B-18). MEDIUM.
- **TR-S-8\*** — ~13 campos JSON sin schema en Prisma+Flask (rulesSnapshot, scoreBreakdown, geometry, dataQuality, payload, auditLog, delta, etc.) (B F-B-19). HIGH.
- **TR-S-9\*** — Refresh training TS no rota ni tiene denylist (C F-C-07). HIGH.
- **TR-S-10\*** — Sin endpoint `/auth/logout` server-side (C F-C-08). MEDIUM.
- **TR-S-11\*** — `TRAINING_ADMIN_PIN` plaintext con warning sin bloqueo (C F-C-21, T8-02). LOW.
- **TR-S-12\*** — Sin estrategia de backup documentada en los 3 repos (C F-C-27). HIGH (GDPR art. 32).
- **TR-S-13\*** — Sin rotación de secretos JWT (KID, N secretos válidos) (C F-C-31). MEDIUM.
- **TR-S-14\*** — Sentry sin DSN default y sin doc de handoff a prod (C F-C-25). MEDIUM.
- **TR-S-15\*** — `cors_allowed_origins="*"` en SocketIO Flask (C F-C-05). MEDIUM.
- **TR-S-16\*** — Hashing Flask = default Werkzeug (pbkdf2:sha256/scrypt), no Argon2id (C F-C-03). MEDIUM.
- **TR-S-17\*** — CSRF off en dev + `csrf.exempt(mobile_api_bp)` global por blueprint, no por endpoint (C F-C-04). MEDIUM.
- **TR-S-18\*** — Pipeline Flask hace `db.session.commit()` dentro de try sin atomicidad (A F-A-13). MEDIUM.
- **TR-S-19\*** — Frontend dobackv2/training con 12+ páginas que hacen fetch directo en lugar de React Query / Zustand (A F-A-18). MEDIUM.
- **TR-S-20\*** — auditTrailController.ts es código muerto (A F-A-24). LOW.
- **TR-S-21\*** — DTO iOS tolera 8 campos opcionales que el backend declara obligatorios (B F-B-14). MEDIUM.
- **TR-S-22\*** — Manager portal `_get_org_id()` reinventado por blueprint en lugar de helper central (A F-A-10 extendido). MEDIUM.
- **TR-S-23\*** — APScheduler in-process ≠ Celery declarado en docs (D F-D-30). MEDIUM (deuda dura).
- **TR-S-24\*** — Cero IA en Training; FleetMind RAG no integrado (D F-D-18). INFO.
- **TR-S-25\*** — Sin tags/releases en ninguno de los 3 repos (D F-D-22). MEDIUM.

---

## 3. Hallazgos matizados (reformulación final)

| ID original | Reformulación post-juez |
|---|---|
| **F-A-26** (naming inconsistente Flask) | Aceptado pero severidad LOW; el blueprint puede convivir con `User`/`vehicle`/`Organization` mixto si se documenta. **No bloqueante.** |
| **F-A-29** (services/ Flask vacíos) | Reformular: la superficie `app/services/` tiene 5 archivos vacíos pero `app/services/pipeline/` (event_detector, scorer, sensor_parser, pipeline) **sí está implementada**. El inventario engañó al subestimar madurez del pipeline. **No es bloqueante; es señal de pulido pendiente.** |
| **F-B-08** (cascadas Restrict bloquean offboarding) | Aceptado pero severidad MEDIUM y mitigable con test explícito que documente la garantía. **No re-priorizar.** |
| **F-B-21** (override modifica fila existente) | **Corregido**: el override sí crea fila nueva, pero con snapshots vacíos. El bug real es F-D-04 (TR-4). **Reformulado bajo TR-4.** |
| **F-C-06** (CORS dobackv2 sin guard explícito) | Confianza media; necesita verificación del `corsOrigins` con `credentials: true/false` y headers permitidos. **Mover a PENDIENTE-VERIFICACIÓN dura, no bloqueante.** |
| **F-C-13** (multi-tenancy Flask OK) | **Matizado**: cierto en camino feliz observado, pero **sin guardrail estructural** equivalente a `requireOrg.ts` de dobackv2. El blueprint debe forzar middleware `g.org_id`. No es un INFO positivo limpio; es un MEDIUM con caveat. |
| **F-D-04** (override snapshot vacío) | **Promovido a TR-4** — verdad de titanio. |

---

## 4. Contradicciones NO resueltas → decisiones requeridas para el blueprint

### Q-1 — Base de titanio: Flask o dobackv2/TS o reescritura
**Trade-offs:**

| Opción | Pros | Contras | Costo estimado |
|---|---|---|---|
| **A — Flask como base, importar patrones de TS** *(recomendación del juez)* | Domino correcto ya implementado (Convocatoria/Ranking/cierre/GDPR art. 22 estructural). iOS sigue funcionando. 87 commits/90d demuestran momentum. | Flask 🔴 en seguridad: RBAC roto, registro abierto, sin Dockerfile, kiosko mock, hashing débil, sin migraciones. Hay que portar 3 piezas críticas de TS (snapshot inmutable, middleware org, validación schema). Hay que matar `dobackv2/training/*` + `dobackv2/frontend/src/pages/training/*` + `pages/formacion/*`. | ~6-8 semanas para consolidar Flask al nivel TS y portar patrones. Demo 11/05 con scope reducido + roadmap claro post-demo. |
| **B — TS como base, reescribir dominio competitivo en Prisma** | Calidad técnica superior. Auth aislada, Zod, multer, multi-tenant guardrail, migraciones granulares ya. | Reescribir 6 modelos Flask (Convocatoria/Enrollment/Ranking/AttemptEvent/AuditRequest/Gdpr*) + cierre 3 pasos + acta PDF + reversa 24h + GDPR art. 22 doble validación. Reescribir el iOS para `/api/training/*`. Tirar 87 commits 90d de Flask. CMadrid demo 11/05 imposible. | ~12-16 semanas. Demo 11/05 cancelada. |
| **C — Reescritura desde cero, ninguno de los dos** | Diseño limpio, sin deuda. | Tira ambos productos. Demo cancelada. Cliente CMadrid descontento. | ~16-20 semanas. |
| **D — Híbrido permanente (Flask + dobackv2 coexistiendo)** | "Funciona hoy". | Drift permanente, doble fuente de verdad, audit imposible bajo NDA, costo de mantenimiento se duplica indefinidamente. | Indefinido + alta probabilidad de incidente. |

**Recomendación juez:** **A** (Flask como base con trasplantes TS específicos). Detalles en §6.

### Q-2 — Demo 11/05/2026: ¿cumplir contrato declarado o reducir scope explícitamente?
**Trade-offs:**

| Opción | Pros | Contras |
|---|---|---|
| **A1 — Demo con scope reducido + comunicación al cliente** *(recomendación)* | Honestidad técnica. Roadmap post-demo claro. CMadrid sabe qué firmó. | Riesgo comercial si CMadrid no acepta la reducción. |
| **A2 — Demo con happy-path mockeado, sin comunicar** | Apariencia de cumplimiento. | Inaceptable bajo NDA + auditoría posterior detecta el engaño + acta PDF inexistente. |
| **A3 — Cancelar demo, posponer 4-6 semanas** | Tiempo para hacer cierre real + acta. | Riesgo comercial alto. Antonio pierde compromiso. |

**Recomendación juez:** **A1**, comunicado en `docs/AUDIT-TITANIUM/STATE-2026-04-29.md` (o equivalente) con scope explícito firmado por Antonio.

### Q-3 — RBAC final: ¿2 roles, 4 roles o 6?
**Trade-offs:**

| Opción | Pros | Contras |
|---|---|---|
| **2 roles (ADMIN + MANAGER)** | RBAC-FIX-PLAN ya escrito. CLAUDE.md alineado. | No cubre STUDENT (alumno) ni SUPER_ADMIN (interno) que **ya están en uso**. |
| **4 roles (SUPER_ADMIN + ADMIN + MANAGER + STUDENT)** *(recomendación)* | Refleja realidad: blueprints ya usan los 4. iOS los espera. | RBAC-FIX-PLAN debe re-escribirse con la matriz de 4. |
| **Mantener 6** | Compatibilidad con código actual. | OPERATOR/VIEWER son legacy "pendientes de remover" según comentario; default VIEWER es trampa silenciosa. |

**Recomendación juez:** **4 roles**, con OPERATOR/VIEWER eliminados y default cambiado a `STUDENT` (no VIEWER) o sin default (forzar elección al alta).

### Q-4 — Frontend para training: ¿matar dobackv2/pages/training o mantenerlo?
**Trade-offs:**

| Opción | Pros | Contras |
|---|---|---|
| **A1 — Matarlo, usar templates Jinja Flask + iOS como únicos clientes** *(recomendación)* | Una sola web. Coherente con A.1. Mata `pages/formacion/` legacy también. | Pérdida de 4478 LOC frontend training + 30 páginas. Re-implementar admin web en Jinja (Flask ya tiene 36 archivos `.html`). |
| **A2 — Mantenerlo apuntando a Flask** | Reusa la React app. | Hay que reescribir toda la capa de fetching para hablar `/api/v1/*`. Auth context Flask en lugar de TrainingAuthContext. RISK-07 (localStorage) hay que resolverlo. |
| **A3 — Status quo (apunta a TS y nadie lo migra)** | Cero esfuerzo. | Doble producto, doble fuente de verdad, drift permanente. |

**Recomendación juez:** **A1** (matar). Si se decide A2, planificar como Fase 2 post-demo.

### Q-5 — `RfidCard.uid`: unique global o unique parcial?
- Flask permite reusar UID tras revocar; TS bloquea globalmente.
- Para autoescuelas/CMadrid el caso "tarjeta perdida → re-emisión con mismo chip" es real.
- **Recomendación juez:** unique parcial (modelo Flask) — soporta el caso operativo. Si titanium = Flask, ya está OK; si se porta a TS, cambiar el constraint.

### Q-6 — Migración a Alembic seria
- Flask tiene 1 sola migración para todo training. `setup_db.py` con `db.create_all()` no convive con Alembic.
- **Recomendación juez:** generar migración baseline desde el modelo SQLAlchemy actual + congelar `db.create_all()` a sólo dev seed. Antes del primer deploy productivo.

---

## 5. Falsos positivos / refutados (NO contaminan el blueprint)

| ID | Estado | Por qué no entra al blueprint |
|---|---|---|
| **v15 RISK-08** (PanelService TRAINING filter abierto) | **REFUTADO** | Cerrado en HEAD (`PanelService.ts:7-22` aplica filtro). |
| **v15 "23 print() en código de producto"** | **REFUTADO** | Substring match `Blueprint(`/`register_blueprint(`. 0 prints reales en blueprints. |
| **F-B-17** (refresh espera cookies, iOS manda Bearer) | **REFUTADO** | `app/config.py:15` `JWT_TOKEN_LOCATION = ["cookies", "headers"]` admite ambos. |
| **F-B-21** (override modifica fila existente) | **REFUTADO** parcialmente; reformulado en TR-4. |
| **F-C-13** (multi-tenancy Flask OK como INFO positivo) | **MATIZADO** a MEDIUM con caveat de guardrail estructural ausente. |
| **F-A-29** (services/ Flask vacíos) | **MATIZADO** — pipeline/ sí está implementado; superficie engañosa, no bloqueante. |

---

## 6. Hipótesis arquitectónica final (consolidada del juez)

**La base de titanio es `cosigein/training` (Flask 3 + Python 3.12) consumida por `cosigein/training-ios` como cliente nativo único.** El submódulo `dobackv2/training/*` (backend + frontend) y `dobackv2/frontend/src/pages/formacion/*` se deprecan formalmente con fecha de corte post-demo CMadrid (sugerencia: 30/06/2026). Justificación dura: el dominio legalmente cogente (Convocatoria → Enrollment → Attempt → Ranking → cierre 3-pasos → acta SHA-256 → reversa 24h → GDPR art. 22 doble validación administrativa) **vive sólo en Flask**, el cliente real (CMadrid) y el iOS oficial **ya consumen Flask**, y reescribir ese dominio en Prisma/TS implica el mismo esfuerzo que consolidar Flask al nivel de calidad de dobackv2. Pero Flask **no puede ser titanium tal como está**: tiene RBAC roto, registro abierto, sin Dockerfile productivo, sin migraciones serias, override sin snapshot inmutable y kiosko en mock. Antes de aceptar Flask como base, el blueprint debe forzar tres trasplantes desde dobackv2 (no negociables): (1) `SessionEvaluation.rulesSnapshot/inputSnapshot` + `TrainingEvaluationRule` versionada como tablas Alembic en Flask, con override que copie snapshots vivos al momento de crear la nueva fila (corrige TR-4 antes del primer cierre real); (2) middleware `g.org_id` poblado en `before_request` (equivalente a `requireOrg.ts`) para reemplazar el patrón ad-hoc de leer `user.organizationId` en cada handler; (3) Marshmallow/Pydantic input schemas en TODOS los POST/PUT (no sólo serialización de salida), equivalente a Zod. Y tres fixes propios de Flask (también no negociables pre-demo): aplicar RBAC-FIX-PLAN con matriz de 4 roles (TR-12), Dockerfile + gunicorn-eventlet productivo (TR-6), kiosko Flask gateado detrás de auth real o eliminado (TR-10). El iOS retiene su contrato `/api/v1/*` con dos fixes obligatorios pre-demo: cablear `APIClient.refresh()` desde `AuthSession` (TR-8a) y mover `baseURL` a `Config.xcconfig` con dominio real (TR-7).

---

*Survivors consolidados · 2026-05-01 · 14 verdades de titanio · 25 single-source · 6 contradicciones convertidas en decisiones para el blueprint v0 · base recomendada: Flask con trasplantes específicos de dobackv2.*
