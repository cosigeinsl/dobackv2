# 01d — Eje PRODUCT + TESTS + IA + VALOR + GITHUB

> Auditoría adversarial **training-titanium**, Cluster D.
> Fecha: 2026-05-01. Auditor: Cluster-D.
> Repos auditados:
> - `/home/user/training` (Flask 3 / Python 3.12 — `cosigein/training`)
> - `/home/user/training-ios` (Swift 5 / SwiftUI — `cosigein/training-ios`)
> - `/home/user/dobackv2` (Node + Express + React + Prisma — `cosigein/dobackv2`, submódulo `training/`)

Insumos primarios:
- `training/docs/AUDIT-TITANIUM/00-inventory.md`
- `training-ios/docs/AUDIT-TITANIUM/00-inventory.md`
- `dobackv2/docs/CALIDAD/training-titanium/00-inventory-dobackv2-training.md`
- `dobackv2/docs/CALIDAD/AUDIT-v15-KARPATHY/wave2-T8-training.md`
- `training/TRAINING-ROADMAP.md`, `training/CLAUDE.md`, `training/OWNERS.md`, `training/MIGRATION-NOTES.md`
- `dobackv2/CLAUDE.md`, `dobackv2/docs/sistema/training.md`

---

## 0. Síntesis del producto antes de los hallazgos

Lo que voy a llamar "Training" es un **sistema de evaluación competitiva de conducción para bomberos**. El cliente es CMadrid (Cuerpo de Bomberos de la Comunidad de Madrid) y la motivación de negocio es una **oposición pública**: candidatos con plaza fija, con un proceso de identificación RFID en kiosko montado en el camión, una conducción evaluada por sensores Doback Elite + Webfleet, y un cierre formal de convocatoria con doble validación administrativa, acta PDF firmada SHA-256 y ventana de reversa de 24 h. El producto está hoy partido en **dos backends diferentes** (Flask y TS) que **no coinciden en modelo de dominio**: el Flask piensa en convocatorias / enrollments / ranking / cierre legal, y el TS piensa en kioscos / rutas / sesiones / APTO-SUSPENSO con override manual. El cliente iOS apunta al **Flask** (`/api/v1/*`); la web React apunta al **TS** (`/api/training/*`). Esa partición vertebra casi todos los hallazgos siguientes.

---

## 1. Hallazgos

### F-D-01 — Dos productos distintos bajo el mismo nombre "Training"

- **Repo:** training + dobackv2 / **Capa:** product / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** `training/TRAINING-ROADMAP.md` modela `Convocatoria/Enrollment/Attempt/Ranking/closure 3-pasos/acta`; `dobackv2/backend/src/routes/training.ts` modela `TrainingKiosk/TrainingRoute/TrainingSession/SessionEvaluation` con APTO/SUSPENSO directo (47 endpoints, ninguno habla de "convocatoria" ni de cierre legal). `training/CLAUDE.md` se autodescribe como "reescritura deliberada en Flask del producto previo dobackv2-main", sin que dobackv2 se haya marcado como deprecated. / **Claim:** No existe una sola promesa de valor: hay dos productos con dominios incompatibles. / **Por qué importa:** Cualquier afirmación tipo "Training hace X" es ambigua. La demo del 11/05 y el iOS apuntan al Flask, pero el dobackv2 mantiene 30 páginas frontend y 47 endpoints "vivos" que no se van a deprecar antes de la demo. / **Refutación esperable:** "Son dos fases temporales: dobackv2 sale del producto pronto". Falta evidencia documental: no hay ADR de deprecación ni fecha de corte.

### F-D-02 — Cliente iOS sólo habla con Flask, frontend web sólo habla con TS

- **Repo:** training-ios + dobackv2 / **Capa:** product / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** `training-ios/docs/AUDIT-TITANIUM/00-inventory.md` documenta endpoints `GET /api/v1/me`, `GET /api/v1/convocatorias`, `GET /api/v1/me/convocatorias/{id}/standing`. `training/CLAUDE.md` §"Cliente nativo Apple" exige `URLSession` contra `/api/v1/*` (Flask). `dobackv2/frontend/src/config/api.ts` define `TRAINING_ENDPOINTS` apuntando a `/api/training/*` (TS). No hay un solo endpoint compartido. / **Claim:** El cliente móvil y el cliente web están atados a backends diferentes: lo que ve un alumno en iPad puede no existir en la web y al revés. / **Por qué importa:** En el día de la demo, instructor en web + alumno en iPad ven realidades distintas. / **Refutación esperable:** "El iOS es read-only, no hay corrupción de datos". Cierto pero no resuelve el split de modelo.

### F-D-03 — Reglas de evaluación documentadas pero sin paridad cross-repo

- **Repo:** dobackv2 / **Capa:** product / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** `dobackv2/docs/sistema/training.md` lista umbrales (10 LEVE / 3 MODERADA / 1 GRAVE estabilidad; 60/30/10 s velocidad). `dobackv2/backend/src/services/TrainingExamService.ts:11-15` calcula severidad por excess (`>20→GRAVE, >10→MODERADA`). `training/TRAINING-ROADMAP.md` §3 marca scoring "⚠ parcial" y `app/services/stability_processor.py` está vacío (cero líneas, según inventory Flask §5). / **Claim:** Sólo el TS implementa hoy el scoring; el Flask declara que falta y la doc canónica vive en dobackv2. / **Por qué importa:** Si el iOS muestra ranking y el ranking depende de scoring del Flask, la nota mostrada al alumno es ficción. / **Refutación esperable:** "El scoring del Flask se entrega en T8 antes de la demo". Aceptable si se traceea, pero hoy no está.

### F-D-04 — Override de evaluación con `inputSnapshot:{}` y `rulesSnapshot:{}` vacíos

- **Repo:** dobackv2 / **Capa:** product / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** `backend/src/services/TrainingExamService.ts:233-247` (`createManualOverride`) crea `SessionEvaluation` con `rulesSnapshot: {}, inputSnapshot: {}, rulesVersion: 0`. El `overrideReason` sí queda (schema exige `min(10).max(500)`, `backend/src/schemas/training.ts:176-181`) y se inserta `TrainingAuditLog SESSION_EVALUATION_OVERRIDDEN`. / **Claim:** El override pierde la trazabilidad de qué reglas/datos había en juego cuando el instructor decidió. Cumple el requisito de "razón obligatoria" pero no el invariante "snapshot inmutable" anunciado en la doc. / **Por qué importa:** En un proceso público de oposición la decisión APTO/SUSPENSO debe ser reproducible. Que la fila de audit no contenga las reglas/entradas vigentes es la diferencia entre defender la decisión en juicio o no. / **Refutación esperable:** "Las reglas vivas están en `TrainingEvaluationRule` versionadas". Cierto, pero el override no las vincula por id.

### F-D-05 — `fireSimulator` es un mini-juego dentro de training, no un módulo de training real

- **Repo:** dobackv2 / **Capa:** product / **Severidad:** BAJA / **Confianza:** ALTA / **Evidencia:** `frontend/src/pages/training/fireSimulator/{useFireSimulator.ts, constants.ts, components/RoadOverlay.tsx}`. El hook usa `VEHICLES, UPGRADES, OBSTACLES, HAZARDS, GRAVITY`, calcula `staticRolloverThresholdG = trackWidth/(2·cgHeight)` y guarda `loadProgress()`/`saveProgress()` a localStorage; nada de RFID, nada de sesión real, nada de scoring contra `TrainingExamService`. / **Claim:** `fireSimulator` es un sandbox lúdico, no una feature de evaluación. Vivir bajo `pages/training/` confunde el menú real del producto. / **Por qué importa:** El menú V3 oficial documentado en `dobackv2/CLAUDE.md` no incluye un "simulador". Vender al cliente "tenemos simulación" basándose en este código sería deshonesto. / **Refutación esperable:** "Es prototipo de UX". Aceptable, pero entonces va fuera de `pages/training/` o detrás de feature flag dev-only.

### F-D-06 — Roadmap Flask: 5 de 12 tareas pendientes a 11 días de la demo

- **Repo:** training / **Capa:** product / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** `training/TRAINING-ROADMAP.md` §"Progreso (7/12)": pendientes T8 (ingesta + detector + scoring "THE BIG ONE", ~14 h), T9 (cron daily-ranking, ~4 h), T10 (cierre 3 pasos + acta PDF + reversa 24 h, ~10 h), T11 (Dashboard STUDENT + Matriz MANAGER, ~8 h), T12 (Auditoría + GDPR export, ~6 h). Total ~42 h. La demo es 11/05/2026 (10 días naturales desde 01/05). / **Claim:** El producto Flask aún no tiene scoring real ni cierre formal: 4 semanas de trabajo declaradas y queda <2. / **Por qué importa:** El cierre 3 pasos y el acta SHA-256 son la pieza legal del producto (PDF maestro §9, GDPR art. 22). Demo sin eso es demo de carcasa. / **Refutación esperable:** "Demo va con datos seedeados, no con cierre real". Si se acepta, el producto demostrado no corresponde con el contratado.

### F-D-07 — Roles y journeys: STUDENT en Flask completo, en TS apenas iniciar/finalizar

- **Repo:** training + dobackv2 / **Capa:** product / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** TS `studentController.ts` expone 4 endpoints (rutas, history, start, finish — inventario §3). Flask tiene `alumno_portal/` 427 líneas con dashboard, intentos, GDPR (`training/docs/AUDIT-TITANIUM/00-inventory.md` §3). El journey "ver mi posición en ranking" sólo existe en Flask. / **Claim:** La cobertura del rol ALUMNO no es paritaria entre los dos backends. / **Por qué importa:** Si el roadmap de producto pide "alumno ve dónde está", solo Flask lo da, así que la web TS no es presentable a alumno. / **Refutación esperable:** "El TS es solo kiosko, el portal alumno es Flask". Hoy esa separación no está documentada como contrato.

### F-D-08 — Admin/instructor cubierto en TS (47 endpoints) pero CRUD core de Flask declarado faltante

- **Repo:** training / **Capa:** product / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** Inventario TS lista 22 endpoints admin + 12 instructor; inventario Flask §3 dice manager/admin existe pero "RBAC roto" + "Manager sirve mock data hardcodeado" (`OWNERS.md` línea Manager). Roadmap §2 marca `POST /admin/convocatorias`, `GET /admin/convocatorias/:id` y los 5 endpoints de cierre como ❌ falta. / **Claim:** El admin journey en Flask es vitrina, no producto. La administración real (alta de convocatoria, cierre formal) no existe. / **Por qué importa:** Es la única vía para que CMadrid cierre una oposición. / **Refutación esperable:** "Lo cubrimos con el TS". El TS no tiene concepto de Convocatoria (revisar inventario §3 dobackv2: no aparece la palabra).

### F-D-09 — Tests Flask: 246 líneas totales, sólo 1 archivo de integración (10 tests), ~5 % coverage

- **Repo:** training / **Capa:** tests / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** `tests/conftest.py` 74 líneas, `tests/api/test_mobile_api.py` 163 líneas (10 funciones `def test_*`), `tests/smoke/test_health.py` 9 líneas (2 tests). Inventario §6 reporta ~5 % coverage. Sólo cubre rutas `/api/v1/*` (mobile API) y `/health`. / **Claim:** El backend Flask está casi sin tests, en un repo que va a producción CMadrid en 11 días. / **Por qué importa:** Flask es donde vive el iOS. El iOS no tiene tests. La integración crítica no se valida en ninguno de los dos lados. / **Refutación esperable:** "Joel agrega Playwright antes del 11/05". Aceptable si hay PR abierto, pero no aparece en `git log`.

### F-D-10 — Tests Flask: dependencia silenciosa de `seed_demo.py` con `pytest.skip`

- **Repo:** training / **Capa:** tests / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** `tests/api/test_mobile_api.py` lineas 77, 87, 100, 137, 155: `if X is None: pytest.skip("seed_demo.py no creó STUDENT")`. La fixture `app` en `conftest.py:21-37` además silenciosamente reapunta `DATABASE_URL_TEST` a `DATABASE_URL` si no es alcanzable (TODO Joel: "deja de ser hack"). / **Claim:** Los tests fingen pasar cuando el seed no está; un `pytest -q` puede mostrar "verde" con todos los assertions skipped. / **Por qué importa:** Métricas de calidad mentirosas. CI puede reportar verde con 0 tests efectivos. / **Refutación esperable:** "Es deliberado para dev local". Razón legítima en local; en CI con seed vivo debería fallar duro.

### F-D-11 — iOS: tests de scaffold puro, 0 % coverage

- **Repo:** training-ios / **Capa:** tests / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** `Dobacksoft TrainingTests/Dobacksoft_TrainingTests.swift` (18 líneas, único `@Test func example()` con cuerpo vacío). `Dobacksoft TrainingUITests/Dobacksoft_TrainingUITests.swift` (43 líneas, `testExample` solo lanza la app, `testLaunchPerformance` mide arranque). Cero asserts del producto. / **Claim:** No hay tests reales en iOS. El target de tests existe para satisfacer Xcode. / **Por qué importa:** App nativa que va a las manos de bomberos en un examen, sin tests, sin smoke de DTO decoding. / **Refutación esperable:** "Es V1, viene fase 2". Aceptable como plan, pero como auditor no puedo dar pase.

### F-D-12 — Tests dobackv2: 1 integración (708 LOC, 34 `it`), ~0 unit del dominio

- **Repo:** dobackv2 / **Capa:** tests / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** `backend/src/__tests__/integration/training.integration.test.ts` 708 LOC, 34 `it()`, 18 `describe()`. Cubre health, auth (start/rfid/dev-login), RBAC negativo (alumno→admin 403, instructor→admin 403, admin→student 403), unassigned sessions, RFID list, start/finish session, invalidate, validate, reprocess, cross-org isolation. Unit: `trainingFilterDataPaths.test.ts` (116 LOC) y `trainingMetadata.test.ts` (248 LOC) cubren utilidades, no controladores ni `TrainingExamService`. / **Claim:** La integración es buena en RBAC y org-isolation, pero el motor de evaluación (donde está la decisión APTO/SUSPENSO) no tiene tests unit. / **Por qué importa:** El cálculo de severidad (`>20→GRAVE`, `>10→MODERADA`) es la lógica clave del producto. Cambiar un umbral sin tests es una bomba. / **Refutación esperable:** "La integración cubre el resultado final". No: la integración usa fixtures sin eventos reales (no encontré sesiones con eventos sintéticos en el setup, líneas 26-180).

### F-D-13 — Pirámide de tests invertida en los tres repos

- **Repo:** training + training-ios + dobackv2 / **Capa:** tests / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** Flask: 0 unit + 12 integración + 0 E2E (Playwright declarado, no escrito). iOS: 0 unit + 0 UI + 1 launch performance. dobackv2: 1 integración pesada + 2 unit auxiliares + Playwright `test:e2e:critical` no incluye training (verificado en `package.json` raíz). / **Claim:** En ningún repo existe la pirámide unit→integration→E2E. Todo está concentrado en una capa. / **Por qué importa:** Sin unit tests, los bugs se detectan tarde y caros. Sin E2E, el journey real (kiosko→ruta→sesión→evaluación→PDF) nunca se ejercita. / **Refutación esperable:** Ninguna razonable.

### F-D-14 — Calidad de assertions: dobackv2 OK, Flask mezcla 200/skip, iOS nulo

- **Repo:** training / **Capa:** tests / **Severidad:** BAJA / **Confianza:** ALTA / **Evidencia:** `test_mobile_api.py:108-115` valida shape (`"convocatoria" in body, "entries" in body`) y comprueba `"withinCutoff" not in body_text` para verificar privacidad GDPR. Pero también `test_health_endpoint`: `assert response.status_code == 200` y stop. iOS: ningún assert. dobackv2: assertions con shape (`expect(res.body.evaluation).toMatchObject({...})` en la integración, líneas 350+). / **Claim:** Donde hay tests, calidad razonable. Donde no hay, no hay. / **Por qué importa:** No es la severidad lo que mata, es la cobertura cero en iOS y semi-cero en Flask.

### F-D-15 — CI Flask ejecuta E2E Playwright sin tener archivos E2E

- **Repo:** training / **Capa:** tests + github / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** `.github/workflows/ci.yml:53-56` corre `pytest tests/e2e/ -v`, pero `find /home/user/training/tests/e2e` no existe (confirmado en estructura `tests/{api, smoke, fixtures}`). Pytest sale 5 (no tests collected) → step fallaría salvo que se ignore. / **Claim:** CI tiene un step que apunta a un directorio inexistente. O CI está rojo y nadie lo mira, o fue silenciado vía `--passWithNoTests` ausente. / **Por qué importa:** CI no es status check confiable de DoD. / **Refutación esperable:** "Es scaffolding para cuando Joel los escriba". Aceptable, pero no debería estar en `main`.

### F-D-16 — CI dobackv2: `test:training` corre en CI pero no es required check documentado

- **Repo:** dobackv2 / **Capa:** github / **Severidad:** BAJA / **Confianza:** MEDIA / **Evidencia:** `.github/workflows/ci.yml:307-309` ejecuta `npm run test:training` con `TEST_DATABASE_URL`. `:323-337` añade `training-env-check` (verifica que prod no tenga dev-login ni PIN 123). `:371` los lista en `needs:` del job final. No encontré `.github/CODEOWNERS` ni doc de branch protection requerida. / **Claim:** El job existe; la obligatoriedad como required check para merge no está documentada en repo. / **Por qué importa:** "Hay CI" ≠ "no se mergea con CI rojo". / **Refutación esperable:** "Branch protection en GitHub UI". No verificable desde el repo.

### F-D-17 — DoD declarada vs realidad: `tsc + build:check + prisma migrate status`

- **Repo:** dobackv2 / **Capa:** tests + github / **Severidad:** MEDIA / **Confianza:** MEDIA / **Evidencia:** `dobackv2/CLAUDE.md` §"DoD antes de merge": tsc, secret grep, health 200, `prisma migrate status` limpio. El job `tests` en `ci.yml` corre tests pero no `prisma migrate status`. Job `database-check` existe (línea 371) pero no inspeccionado al detalle aquí. / **Claim:** La DoD es aspiracional: hay pasos no automatizados (health curl, secret grep). / **Por qué importa:** Una DoD que el desarrollador puede saltarse a mano no es DoD. / **Refutación esperable:** "El flujo se cumple en review humana". Auditable solo cualitativamente.

### F-D-18 — Cero IA en el dominio Training (los 3 repos)

- **Repo:** los 3 / **Capa:** ai / **Severidad:** INFO / **Confianza:** ALTA / **Evidencia:** `grep -ri "openai|llm|gpt|prompt|fleetmind"` en `training/app` y `training-ios/Dobacksoft Training`: 0 hits. En `dobackv2/backend/src/services/training` y `controllers/training`: 0 hits. FleetMind RAG existe en dobackv2 pero está en `apps/api/.../fleetmind/`, fuera del submódulo training. / **Claim:** No hay uso de IA en Training. No hay sugerencias automatizadas al instructor, no hay scoring asistido, no hay generación de explicación pedagógica. / **Por qué importa:** Si comercial vende "Training con IA", es venta vacía. Si el roadmap §3 menciona "scoreExplanation" como text humano, no es IA. / **Refutación esperable:** "FleetMind se integra en fase 2". Aceptable como plan; hoy no es producto.

### F-D-19 — Sin guardrails de prompt-injection (no aplican porque no hay IA)

- **Repo:** los 3 / **Capa:** ai / **Severidad:** INFO / **Confianza:** ALTA / **Evidencia:** Derivada de F-D-18. / **Claim:** Riesgo IA = 0 hoy. Si se agrega FleetMind a Training (RAG sobre datos de alumnos = PII GDPR), recordar que dobackv2 no tiene guardrails específicos para Training. / **Por qué importa:** Pre-aviso para fase 2. / **Refutación esperable:** N/A.

### F-D-20 — Velocidad real: Flask alta (87 commits / 90 días), iOS 3 commits, dobackv2-training 1 commit relevante

- **Repo:** los 3 / **Capa:** value / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** `git log --since=2026-02-01 --oneline | wc -l` → training:87, training-ios:3 (incluye initial commit), dobackv2 total:50 pero filtrado a archivos training: 1. Top contributor en dobackv2 últimos 90 días: hermoso92 (50), Claude (2). / **Claim:** Flask es el repo activo del producto. dobackv2-training está congelado. iOS apenas existe. / **Por qué importa:** Calibra el peso de cada hallazgo: gastar tiempo en mejorar tests de dobackv2/training si nadie lo toca es ROI bajo. / **Refutación esperable:** Ninguna; es métrica.

### F-D-21 — Bus factor extremo: prácticamente todo lo escribe `hermoso92`

- **Repo:** dobackv2 + training-ios / **Capa:** value / **Severidad:** ALTA / **Confianza:** ALTA / **Evidencia:** `git shortlog -sn --since=2026-02-01` en dobackv2: hermoso92=50, Claude=2. iOS: 3 commits, todos del mismo Antonio. Flask: contribuciones más distribuidas pero el inventario lista al equipo (4 personas) y `OWNERS.md` concentra 8 áreas en Antonio o Jesús. / **Claim:** Si Antonio se enferma 1 semana antes de la demo, el proyecto se detiene. / **Por qué importa:** La auditoría no puede asumir continuidad operativa. / **Refutación esperable:** "Es un sprint, no un equipo permanente". Cierto, pero el cliente compró un servicio.

### F-D-22 — Sin tags / releases en ninguno de los 3 repos

- **Repo:** los 3 / **Capa:** github / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** `git tag -l` vacío en los tres repos verificados localmente (training, training-ios, dobackv2). / **Claim:** No hay versionado semántico. La frase "Training V1" no tiene anclaje en commit ni tag. / **Por qué importa:** Si la demo del 11/05 falla, no se sabe a qué SHA hay que volver. Forensía post-demo imposible sin tag. / **Refutación esperable:** "Tagueamos el día de la demo". Habría que prometerlo en runbook.

### F-D-23 — Branches stale: rama `claude/audit-system-titanium-base-H2wKo` activa en los 3 repos sin tracking

- **Repo:** los 3 / **Capa:** github / **Severidad:** BAJA / **Confianza:** ALTA / **Evidencia:** `git branch -a` en los tres repos muestra `* claude/audit-system-titanium-base-H2wKo` y `main`. Ningún tag, no veo PR abiertas (gh no disponible offline aquí). / **Claim:** Rama de auditoría como "rama actual" en los tres checkouts. No es bug; es señal de que el repo se navega desde el contexto de auditoría, no del trabajo de producto. / **Por qué importa:** Asegurarse de que los hallazgos se midan contra `origin/main`, no contra esta rama temporal. / **Refutación esperable:** "Es la rama del auditor". Correcto; nota informativa.

### F-D-24 — `OWNERS.md` y `CONTRIBUTING.md` consistentes en Flask, ausentes/genéricos en iOS, presentes en dobackv2

- **Repo:** los 3 / **Capa:** github / **Severidad:** BAJA / **Confianza:** ALTA / **Evidencia:** `training/OWNERS.md` (matriz por archivo + Antonio review obligatoria + lista anti-patrones), `training/CONTRIBUTING.md` (branches feat/<area>, PRs, conventional commits). `training-ios/`: no encontré `OWNERS.md` ni `CONTRIBUTING.md` (solo `docs/`). `dobackv2/CONTRIBUTING.md` y `AGENTS.md` presentes. / **Claim:** El gobierno está bien definido en Flask, ausente en iOS. / **Por qué importa:** Sin OWNERS, no hay claridad de quién aprueba `Dobacksoft TrainingApp.swift` o `APIClient.swift` cambios sensibles. / **Refutación esperable:** "El iOS tiene un solo dev". Cierto y, por eso mismo, el bus factor es 1.

### F-D-25 — `MIGRATION-NOTES.md` Flask reconoce drift de enum Postgres bloqueante en dev

- **Repo:** training / **Capa:** product + tests / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** `training/MIGRATION-NOTES.md` documenta que `db.create_all()` no actualiza enums; `STUDENT`/`SUPER_ADMIN` no existen en BD live a pesar de existir en Python; recomendación es `DROP DATABASE`. / **Claim:** Hay un footgun entre modelo y BD que sólo se resuelve regenerando la BD. Cualquier alumno/manager/admin creado contra la DB vieja revienta. / **Por qué importa:** Si CI usa esa DB, los tests RBAC van a romper de un día para otro sin cambio aparente. / **Refutación esperable:** "Es solo dev local". El CI corre fresh, pero el dev/CI gap eleva el costo de hallazgos.

### F-D-26 — Flask CLAUDE.md admite docs raíz (`README.md`, `OWNERS.md`) describen stack viejo (TS/Node)

- **Repo:** training / **Capa:** product / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** `training/CLAUDE.md` §"OJO": "README.md, CONTRIBUTING.md, OWNERS.md y partes de memory/ siguen describiendo el stack viejo. Eso es texto desactualizado". / **Claim:** Los documentos canónicos de onboarding están desincronizados con el código. Un dev nuevo lee README, instala Node, fracasa. / **Por qué importa:** Pérdida de tiempo + desconfianza. CMadrid leerá README. / **Refutación esperable:** "Sprint corto, se arregla post-demo". Aceptar implica aceptar que el cliente vea docs incorrectos.

### F-D-27 — Páginas frontend dobackv2: 30 páginas, gap de testing 100 %

- **Repo:** dobackv2 / **Capa:** tests + product / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** Inventario §5 lista `KioskPage, StudentPage, AdminKiosksPage, AdminUploadPage, AdminComparatorPage, AuditLogPage, StudentsListPage, SessionDetailPage, etc.` (30 archivos). `frontend/src/__tests__/` o `*.test.tsx` para training: 0 (verificado por inspección de inventario §6 "Frontend Vitest sin tests específicos del módulo training"). Playwright config `playwright.audit.config.ts` y `playwright.e2e.config.ts` no muestran specs training. / **Claim:** 30 páginas en producción sin un solo test de UI. / **Por qué importa:** Cambio en `KioskPage.tsx` (entrada del flujo) puede romper la conexión y nadie se entera hasta el kiosko en producción. / **Refutación esperable:** "Tests E2E generales cubren". No hay specs Playwright que importen `/training/`.

### F-D-28 — `roadmap.md` Flask listado en raíz duplica `TRAINING-ROADMAP.md` (drift latente)

- **Repo:** training / **Capa:** product / **Severidad:** BAJA / **Confianza:** MEDIA / **Evidencia:** `ls /home/user/training` muestra ambos: `TRAINING-ROADMAP.md` y `roadmap.md`. Solo leí `TRAINING-ROADMAP.md`. La presencia de dos roadmaps es señal estructural. / **Claim:** Posible doble fuente de verdad en backlog. / **Por qué importa:** "El roadmap dice X" se vuelve ambiguo. / **Refutación esperable:** "Uno es histórico". Necesita un encabezado "DEPRECATED" o se borra.

### F-D-29 — Demo del 11/05/2026 imposible de cumplir contra el contrato declarado

- **Repo:** training / **Capa:** value / **Severidad:** ALTA / **Confianza:** MEDIA / **Evidencia:** Combinando F-D-06 (~42 h pendientes), F-D-09 (5 % coverage), F-D-21 (bus factor 1) y F-D-25 (drift enum). El "contrato declarado" en `PROPUESTA-CMADRID.md` y `CLAUDE.md` Flask habla de cierre con doble admin, acta SHA-256 y reversa 24 h. / **Claim:** En 10 días naturales, con un equipo de 4 y la mayoría del scoring/cierre/acta sin empezar, la demo va a ser parcial o requerir reducir scope explícitamente. / **Por qué importa:** Auditoría adversarial debe llamar el riesgo, no taparlo. / **Refutación esperable:** "Demo va con happy-path mockeado". Defensible si se comunica al cliente; inaceptable si no.

### F-D-30 — Flask scheduler usa APScheduler (in-process) y no Celery, pero docs hablan de Celery

- **Repo:** training / **Capa:** product / **Severidad:** MEDIA / **Confianza:** ALTA / **Evidencia:** `app/scheduler.py:12-16` usa `apscheduler.schedulers.background.BackgroundScheduler(timezone="Europe/Madrid")`. `CLAUDE.md` Flask y `TRAINING-ROADMAP.md` §6 hablan de "Celery beat schedule". `celery_worker.py` 13 líneas (vacío). / **Claim:** Scheduler real ≠ scheduler documentado. APScheduler in-process muere con cada restart de gunicorn worker; pierde rankings si el daily-ranking corre justo en redeploy. / **Por qué importa:** El cron de las 06:00 Madrid (ranking diario) es lógica de negocio crítica, y APScheduler in-process sin lock distribuido = duplicación si hay >1 worker. / **Refutación esperable:** "Es paso intermedio, Celery viene". Marcar deuda dura.

### F-D-31 — `dobackv2/CLAUDE.md` describe Training como "kiosko de evaluación" y eso colisiona con el rol "iOS standing"

- **Repo:** dobackv2 + training-ios / **Capa:** product / **Severidad:** BAJA / **Confianza:** ALTA / **Evidencia:** `dobackv2/CLAUDE.md` §"Resumen": "submódulo `training/` (kiosko de evaluación con JWT propio)". El iOS tiene `StandingView`, `RankingView`, `ConvocatoriasListView` — nada que ver con kiosko. / **Claim:** Cada doc describe Training distinto. Si el lead lee dobackv2/CLAUDE.md piensa "kiosko"; si lee `TRAINING-ROADMAP.md` piensa "competición de oposiciones"; si abre el iOS piensa "vista de ranking del alumno". / **Por qué importa:** Onboarding lentísimo y suposiciones erradas en QA. / **Refutación esperable:** "Hay una doc maestra"; no la encontré.

---

## 2. Estado del producto en una frase por repo

- **`training` (Flask):** El **producto verdadero** del sprint — modelo de Convocatoria/Enrollment/Ranking/cierre 3 pasos cogente, 7/12 tareas hechas, 5 grandes pendientes (scoring, ranking diario, cierre, dashboards STUDENT, GDPR), tests al 5 %, RBAC roto declarado, demo 11/05 con riesgo alto de scope reducido.
- **`training-ios` (Swift):** **Cliente nativo embrionario** — DTOs y vistas para login, lista de convocatorias, standing, ranking, attempt detail; consume `/api/v1/*` Flask; 0 tests reales (sólo scaffolding Xcode).
- **`dobackv2` submódulo training (TS):** **Kiosko de evaluación funcional pero divergente** — 47 endpoints, 30 páginas frontend, evaluador APTO/SUSPENSO operativo, integración test sólida en RBAC y org-isolation, pero override pierde snapshot, no tiene concepto de Convocatoria, está congelado (1 commit relevante en 90 días).

---

## 3. Coverage estimado vs aceptable para titanio

| Repo | Capa | Coverage actual | Aceptable titanio | Gap |
|---|---|---|---|---|
| training (Flask) | unit | 0 % | 60 % | -60 pp |
| training (Flask) | integration | ~5 % (10 tests, mobile_api solo) | 70 % | -65 pp |
| training (Flask) | E2E Playwright | 0 % (declarado, no escrito) | 30 % happy paths | -30 pp |
| training-ios (Swift) | unit | 0 % | 50 % (DTO decode + ViewModels) | -50 pp |
| training-ios (Swift) | UI | 0 % | 20 % (login + tab switch smoke) | -20 pp |
| dobackv2/training (TS) | unit dominio | <10 % (helpers, no `TrainingExamService`) | 70 % | -60 pp |
| dobackv2/training (TS) | integration | razonable (708 LOC, 34 it, RBAC + cross-org) | 80 % | ~-15 pp |
| dobackv2/training (TS) | E2E Playwright | 0 % (no specs `training/*`) | 30 % | -30 pp |

**Conclusión coverage:** ningún repo está cerca del nivel "titanio". El menos lejos es dobackv2/training en integration; el más lejos es iOS en todo.

---

## 4. Resumen ejecutivo (<250 palabras)

Auditoría del Cluster D sobre tres repos que dicen ser **un mismo producto** "Training" pero hoy son **tres productos distintos**: Flask con dominio competitivo (Convocatoria/Ranking/cierre legal), TS con dominio de kiosko (sesiones/APTO-SUSPENSO), iOS leyendo solo Flask. **31 hallazgos** levantados.

**Por severidad:** ALTA: F-D-01, 02, 04, 06, 08, 09, 11, 20, 21, 29 (10 hallazgos — todos atacan el corazón: producto fragmentado, demo en riesgo, tests inexistentes, bus factor 1). MEDIA: 12 (drift docs, override sin snapshot completo, scheduler equivocado, RBAC Flask roto, CI engaña). BAJA/INFO: 9.

**Gap de tests más grande:** **iOS con 0 % real** (un `@Test` vacío) sumado a **Flask con ~5 %** + **frontend dobackv2 con 0 %** sobre 30 páginas Training. Es decir: la app que va a la mano del bombero y el portal de los 30 ítems de admin se construyen a ciegas. La integración TS de dobackv2 (708 LOC, 34 cases) es el único pilar de testing real, pero su producto no es el que se demostrará el 11/05.

**Valor entregado vs deuda:** 87 commits Flask en 90 días = velocidad alta de **construcción**, pero deuda dura: 5/12 tareas pendientes a 11 días de la demo, RBAC roto, scoring vacío, cierre legal sin empezar, scheduler in-process. **Velocidad de calidad ≈ 0**: ningún test agregado significativamente, sin tags/releases. La auditoría recomienda priorizar test de scoring puro (F-D-03/12) y cierre de convocatoria con doble admin (F-D-04/29) antes de cualquier feature nueva, y firmar un ADR explícito sobre cuál de los dos backends es la verdad post-demo (F-D-01).
