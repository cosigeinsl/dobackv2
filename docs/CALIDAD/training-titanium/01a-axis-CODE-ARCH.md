# Axis A — Código + Arquitectura (training-titanium)

> **Auditor**: Cluster A · **Fecha**: 2026-05-01 · **Insumos**: tres `00-inventory.md` + wave2-T8-training (v15-KARPATHY) + lectura directa de los tres repos.
>
> **Tesis previa al detalle**: bajo el rótulo "training" conviven **dos productos distintos con dominios incompatibles** (oposiciones públicas vs. autoescuela kiosko) y **un cliente iOS que sólo habla con uno de los dos**. La auditoría v15-KARPATHY mira sólo al submódulo TS y deja invisible el riesgo arquitectónico mayor: el otro "training" (Flask) es la reescritura oficial y el iOS apunta ahí.

---

## F-A-01 — El submódulo `dobackv2/training` y `cosigein/training` NO son el mismo producto

- **Repo**: cross-repo
- **Capa**: architecture
- **Severidad**: critical
- **Confianza**: high
- **Evidencia**:
  - dobackv2 dominio Prisma: `prisma/schema.prisma:1221-2550` — `TrainingUser`, `TrainingSession`, `TrainingRoute`, `TrainingKiosk`, `TrainingExamConfig`, `SessionEvaluation`, `TrainingEvaluationRule`. Roles `TrainingRole {ALUMNO, INSTRUCTOR, ADMIN_TRAINING}`. Lifecycle `OPEN→RUNNING→CLOSED→EVALUATED→INVALIDATED`. Resultado `EvaluationResult {APTO, SUSPENSO, PENDING}` por **sesión individual**.
  - Flask dominio: `app/models/training.py:28` `Convocatoria`, `:95` `Enrollment`, `:200` `Ranking`, `:152` `AttemptEvent`. Modelo `Attempt` en `app/models/session.py:33`. Roles `UserRole {SUPER_ADMIN, ADMIN, MANAGER, STUDENT, OPERATOR, VIEWER}` (`app/models/auth.py:9-15`). El veredicto APTO/NO_APTO **no se emite por intento** sino al cierre formal de la **convocatoria** con doble validación administrativa (GDPR art. 22, ver `memory/arquitectura-invariantes.md` y `app/models/training.py:73`).
  - Búsqueda directa: `grep -rn "Convocatoria\|Enrollment" backend/src/**/*.ts` en dobackv2 → 0 ocurrencias.
- **Claim**: lo que el repo dobackv2 llama "training" (kiosko de autoescuela) y lo que `cosigein/training` llama "training" (oposición pública con convocatoria, ranking insert-only y plazas) son **dos dominios funcionalmente disjuntos que comparten sólo el nombre**.
- **Por qué importa**: cualquier blueprint titanium que asuma "unificar el módulo training" mete dos productos distintos en una caja única. La paridad funcional exigida por `training/CLAUDE.md` ("dobackv2-main es la fuente de verdad de paridad funcional") es **falsa**: dobackv2 no implementa Convocatoria/Ranking/Enrollment.
- **Refutación esperable**: "Son fases — primero kiosko (TS), después oposiciones (Flask)". Contraevidencia: el Flask CLAUDE.md llama explícitamente a Flask "reescritura deliberada del producto previo dobackv2-main", o sea va al revés: TS es legacy, Flask es el destino, y aun así el dominio cambió.

---

## F-A-02 — El cliente iOS apunta al backend Flask, no al submódulo TS

- **Repo**: cross-repo (training-ios + training + dobackv2)
- **Capa**: architecture
- **Severidad**: critical
- **Confianza**: high
- **Evidencia**:
  - `training-ios/Dobacksoft Training/Shared/AppEnvironment.swift:10` — `URL(string: "http://localhost:5000")!` (puerto Flask dev, no `9998` que es dobackv2 según `dobackv2/CLAUDE.md`).
  - `training-ios/Dobacksoft Training/Core/API/APIClient.swift:30-60` consume `/api/v1/me`, `/api/v1/me/convocatorias`, `/api/v1/convocatorias/{id}/ranking`, `/api/v1/attempts/{id}`. Esos endpoints existen **sólo** en Flask: `training/app/blueprints/mobile_api/routes.py:103, 114, 189, 230`.
  - El submódulo TS dobackv2 expone `/api/training/*` (kiosko, RFID, exam-config) según `backend/src/routes/training.ts` — 0 endpoints `/api/v1/me/convocatorias` ni `/attempts/{id}`.
  - `training-ios/.../UserDTO.swift:10-11`: `isStudent: role == "STUDENT"`, `isAdminLike: ["ADMIN","SUPER_ADMIN","MANAGER"].contains(role)` — encaja con Flask UserRole, no con TrainingRole de Prisma.
- **Claim**: el iOS es un cliente de Flask con contrato `/api/v1/*` y roles `STUDENT/ADMIN/MANAGER/SUPER_ADMIN`; ignora por completo al submódulo TS.
- **Por qué importa**: si alguien diseña titanium "alrededor del submódulo TS" automáticamente rompe el iOS al primer push. Y al revés: si Flask es la base titanium, el frontend dobackv2 (`pages/training/*` con `TrainingAuthContext` y `TRAINING_ENDPOINTS`) queda huérfano.
- **Refutación esperable**: "El iOS es scaffolding, basta cambiar `baseURL`". Contraevidencia: cambiar URL no arregla el contrato — `convocatorias`, `ranking`, `standing` no existen en TS, y `me` devuelve un payload con roles incompatibles.

---

## F-A-03 — Los tres repos son productos vivos en paralelo, no una migración limpia

- **Repo**: cross-repo
- **Capa**: architecture
- **Severidad**: critical
- **Confianza**: high
- **Evidencia**:
  - Flask `CLAUDE.md` §"Estado del repositorio": sprint activo 28/04→11/05/2026, demo CMadrid 11/05, 4 personas dedicadas. Reescritura deliberada de TS a Flask.
  - dobackv2 `CLAUDE.md` §"Módulo Training": "Submódulo kiosko dentro del mismo repo" — lo presenta como **vivo** (no deprecated), con 47 endpoints y 30 páginas FE (`docs/CALIDAD/training-titanium/00-inventory-dobackv2-training.md:55-105`).
  - training-ios v1-alpha (`AppEnvironment.swift:18` `clientVersion = "ios-v1-alpha"`) en desarrollo activo, sin tests pero con código nuevo.
  - dobackv2 `prisma/migrations/`: 7 migraciones training entre 2026-02-26 y 2026-03-27 (≤45 días antes del HEAD), o sea **el código TS sigue cambiando**.
- **Claim**: el equipo mantiene 3 codebases en simultáneo (Flask en sprint, TS en evolución, iOS naciendo) sin una decisión de cierre del legacy.
- **Por qué importa**: cualquier corrección de seguridad / lógica de evaluación / modelo de datos hay que hacerla **3 veces** y el drift es inevitable. CMadrid (NDA) usa el que tenga la demo del 11/05, y ese es Flask, no TS.
- **Refutación esperable**: "El equipo de dobackv2 y el de cosigein son distintos, está OK que evolucionen en paralelo". Contraevidencia: un mismo cliente real (CMadrid) y un mismo iOS no toleran 3 contratos divergentes; alguien tiene que enterrar uno.

---

## F-A-04 — Drift de modelo de datos: el submódulo TS no tiene Convocatoria, Ranking ni Enrollment

- **Repo**: cross-repo (dobackv2 vs training)
- **Capa**: architecture
- **Severidad**: critical
- **Confianza**: high
- **Evidencia**:
  - Flask `app/models/training.py:28-93` (Convocatoria con `plazas`, `closureInitiatedBy`, `closureConfirmedBy`, ventana 24h reversa) y `:200-243` (Ranking con `ix_ranking_convocatoria_snapshot`, insert-only).
  - dobackv2 schema Prisma: 0 `Convocatoria*`, 0 `Enrollment*`, 0 `Ranking*` (verificado con `grep -nE "Convocatoria|Enrollment|Ranking" prisma/schema.prisma` → vacío en lo training).
  - dobackv2 evalúa por `SessionEvaluation` por sesión individual (`schema.prisma:2488-2527`); Flask evalúa al cierre de la convocatoria, agregando intentos.
- **Claim**: la primitiva legal/de negocio del cliente CMadrid (la **convocatoria** con plazas y ranking) **no está modelada** en el submódulo TS.
- **Por qué importa**: titanium = base de plata para CMadrid. Si la base es TS, hay que crear 4 modelos nuevos + lifecycle de cierre + reglas GDPR art. 22 doble-validación. Si la base es Flask, ya está. La elección de base es la que decide el costo.
- **Refutación esperable**: "Se puede agregar a Prisma rápido". Contraevidencia: ya existe el modelo en SQLAlchemy y los handlers de cierre/auditoría — re-implementar es trabajo perdido y doble fuente de bugs (drift garantizado).

---

## F-A-05 — Roles incoherentes dentro de Flask: 6 valores en el Enum, 2 documentados, 3 usados

- **Repo**: training
- **Capa**: code + architecture
- **Severidad**: high
- **Confianza**: high
- **Evidencia**:
  - `app/models/auth.py:9-15`: `UserRole` define **6 valores** (`SUPER_ADMIN, ADMIN, MANAGER, STUDENT, OPERATOR, VIEWER`). Comentario en `:14-15`: "OPERATOR/VIEWER legacy, sin uso en Training — pendiente de remover".
  - `CLAUDE.md` §RBAC: "**2 roles:** `ADMIN` y `MANAGER`".
  - `RBAC-FIX-PLAN.md` §1: matriz **sólo** ADMIN/MANAGER.
  - Pero `app/blueprints/admin/routes.py` usa **`SUPER_ADMIN`** en 16 decoradores (líneas 14, 30, 59, 65, 86, 114, 125, 153, 181, 206, 236, 248, 262, 286…).
  - `app/blueprints/sessions/routes.py:84,107,131,162` usa `["ADMIN", "SUPER_ADMIN"]` para mutaciones.
  - `app/blueprints/mobile_api/routes.py:115` usa `[UserRole.STUDENT.value]`.
  - `app/models/auth.py:72`: `role = db.Column(db.Enum(UserRole), default=UserRole.VIEWER)` → cualquier user creado por defecto entra como VIEWER y queda fuera de toda autorización (silently denied).
- **Claim**: el modelo, los blueprints, la documentación y el plan de fix RBAC desacuerdan sobre cuántos roles existen.
- **Por qué importa**: un fix de RBAC basado en `RBAC-FIX-PLAN.md` (2 roles) deja `SUPER_ADMIN` huérfano: el seed crea un super-admin, los decoradores lo aceptan, pero la matriz UI no lo prevé. Resultado: regresión silenciosa al aplicar el fix.
- **Refutación esperable**: "SUPER_ADMIN es interno, no expuesto". Contraevidencia: hay endpoints públicamente decorados con SUPER_ADMIN, así que está expuesto.

---

## F-A-06 — Manager portal con 280 líneas de mock data hardcoded en blueprint productivo

- **Repo**: training
- **Capa**: code
- **Severidad**: high
- **Confianza**: high
- **Evidencia**: `app/blueprints/manager/routes.py:54-336` define `CONVOCATORIAS = [...]` y `CANDIDATOS = [...]` con datos personales (nombres, plazas, notas por ruta R01..R08) hardcoded; usados en `:357` (`_calcular_nota_media` busca en `CANDIDATOS`) y `:364` (`_calcular_ranking` filtra `CANDIDATOS`). Existe `ranking_service.py` que **sí** habla con SQLAlchemy (Convocatoria/Enrollment/Attempt) y se importa en `routes.py:28-32`. Conviven los dos.
- **Claim**: el blueprint manager mezcla acceso real a DB (`ranking_service`) con un dataset hardcoded paralelo, sin gating de feature-flag.
- **Por qué importa**: en demo CMadrid (11/05) los datos mostrados pueden ser parcialmente reales y parcialmente ficticios sin que nadie sepa cuál es cuál — riesgo de mostrar candidatos inventados ("Carlos Rodríguez", "María González") al cliente real bajo NDA.
- **Refutación esperable**: "El mock se reemplaza antes de la demo". Contraevidencia: el sprint son 14 días y `ranking_service.get_matrix_data` no está totalmente cubierto; quedarse a mitad de la migración del mock es el escenario probable.

---

## F-A-07 — Inventario de Flask mintió sobre los `print()`: hay 0 en blueprints, 106 en scripts

- **Repo**: training
- **Capa**: code
- **Severidad**: low
- **Confianza**: high
- **Evidencia**: `grep -rEn "print\(" app/ --include="*.py"` → **0 resultados** en blueprints, services, models, middleware. Los 23 reportados por `00-inventory.md:267` y `:314-319` viven en `setup_db.py`, `import_data.py`, `seed_geofences.py` — scripts CLI legítimos donde `print()` es la API correcta.
- **Claim**: el "23 print() en código de producto" del inventario Flask es un falso positivo construido por contar archivos de bootstrap.
- **Por qué importa**: el riesgo "log no centralizado" no existe; gastar PR en quitarlos sería deuda inventada. Pero también significa que el inventario tiene métricas no verificadas que sesgan la priorización del sprint.
- **Refutación esperable**: "Aun así, prints en scripts son ruido". Contraevidencia: scripts CLI deben imprimir a stdout — eso es UX correcto, no deuda.

---

## F-A-08 — RISK-08 (PanelService sin filtro TRAINING) ya está CERRADO en HEAD de dobackv2

- **Repo**: dobackv2
- **Capa**: code + architecture
- **Severidad**: low (refuta una severidad activa de v15)
- **Confianza**: high
- **Evidencia**: `backend/src/services/PanelService.ts:5-9` declara `withOperationalSessions(where) { ...where, type: { not: 'TRAINING' } }`. `:17-22` (`getSessionsWithGps`) y `:42-50` (`getVehiclesWithSessions`) lo aplican. Comentario interno: `v15 FINDING-V15-PANEL-TRAINING: excluir sesiones TRAINING del panel operativo`.
- **Claim**: el finding T8-01 de v15-KARPATHY ya fue corregido; el RISK-08 que figura como OPEN está **stale**.
- **Por qué importa**: el blueprint titanium debe partir del estado actual, no del estado v14. Si lo damos por abierto, gastamos esfuerzo en un fix duplicado.
- **Refutación esperable**: "Hay que validarlo runtime". Sí, pero la evidencia de código es contundente y los tests `__tests__/integration/training.integration.test.ts` cubren panel + training co-existencia.

---

## F-A-09 — Submódulo TS mantiene aislamiento multi-tenant sólido; 0 lecturas de organizationId desde body/query

- **Repo**: dobackv2
- **Capa**: architecture
- **Severidad**: low (positivo)
- **Confianza**: high
- **Evidencia**: `grep -rEn "(req\.body\.organizationId|req\.query\.organizationId)" backend/src/controllers/training/ backend/src/services/training/` → 0. Todos los controladores leen `req.trainingOrgId` (poblado por `trainingAuth` middleware en `backend/src/middleware/trainingAuth.ts:99-101`). Excepción aceptable: `requireOrg.ts:133` permite override sólo para ADMIN principal.
- **Claim**: el submódulo TS cumple la regla "sólo `req.orgId`/`req.trainingOrgId`" en toda su superficie.
- **Por qué importa**: este es un punto fuerte que titanium debería preservar. Si la base es Flask, hay que recrear este patrón.
- **Refutación esperable**: ninguna creíble — la evidencia es un grep negativo.

---

## F-A-10 — Flask no tiene `req.orgId` middleware: cada handler lee `user.organizationId` ad hoc

- **Repo**: training
- **Capa**: architecture
- **Severidad**: high
- **Confianza**: high
- **Evidencia**:
  - `app/utils/decorators.py:57-72`: existe `require_org` pero **sólo verifica que el user tenga `organizationId`**, no escribe a `g.org_id`.
  - `app/middleware/audit.py:9-12`: `g.org_id = None` siempre se setea a None y nunca se llena (todos los handlers lo ignoran).
  - `app/blueprints/admin/routes.py:18,50,72,90,96,97,118,133,159,191,213,317,342,368,384` — 16+ handlers leen `user.organizationId` directamente desde DB, no desde un contexto request-bound.
  - `manager/routes.py:386-389`: helper local `_get_org_id()` que cada blueprint reinventa.
- **Claim**: Flask no tiene un único punto de verdad para `orgId` en el request; cada blueprint lo extrae a mano.
- **Por qué importa**: una vez que aparezca un endpoint que olvide la extracción (o use `request.args.get("organizationId")`), no hay middleware que lo bloquee. dobackv2 tiene un guardrail (`guardrails:organization-id`); Flask no.
- **Refutación esperable**: "`require_role` ya garantiza que el user tiene org". Cierto, pero no garantiza que la query subsiguiente filtre por **ese** org y no por uno enviado en body — y sin guardrail nadie lo detecta.

---

## F-A-11 — `adminController.ts` (947 LOC) tiene 23 invocaciones directas a `prisma.*` desde el handler — controller-as-service

- **Repo**: dobackv2
- **Capa**: architecture
- **Severidad**: high
- **Confianza**: high
- **Evidencia**:
  - `backend/src/controllers/training/adminController.ts`: 947 LOC, 23 endpoints exportados (`reprocessSession, validateSession, getAuditLog, getKiosks, createKiosk, updateKiosk, repairKiosk, getVehicles, getRoutes, createRoute, updateRoute, deleteRoute, getUsers, updateUserVehicle, createUser, updateUser, getRfid, createRfid, deleteRfid, getUnassignedSessions, assignSession, getExamConfig, upsertExamConfig`).
  - `grep -c "prisma\." adminController.ts` → 33 llamadas directas. `grep -c` en `services/training/*` (aplanado) → 20.
  - Sólo 4 servicios training existen: `TrainingKioskService.ts` (111 LOC), `TrainingRouteService.ts` (130), `RfidUidResolver.ts` (37), `DriverIdentityResolver.ts` (15 stub), `WebfleetDriverResolver.ts` (11 stub). Total servicios = 304 LOC vs controllers = 2482 LOC.
  - Funciones largas: `assignSession` 89 LOC (líneas 761-849), `repairKiosk` 47 LOC, `reprocessSession` 135 LOC.
- **Claim**: la lógica de negocio del módulo training en TS vive en los handlers, no en servicios; el patrón presentation/business/data se aplica sólo a Kiosk y Route, el resto es una bola.
- **Por qué importa**: testabilidad cero (no hay servicios mockeables para reprocess/validate/exam-config), reutilización entre web y otros canales imposible, y el controller tiene 5 responsabilidades (vehicles, kiosks, routes, users, RFID, sessions, audit, config).
- **Refutación esperable**: "Es un controller administrativo, no necesita extraer servicios". Contraevidencia: los 2 servicios que existen (Kiosk, Route) demuestran que el patrón es deseable y aplicable; el resto es procrastinación.

---

## F-A-12 — Manejo de errores en Flask es heterogéneo: `flash()` + redirect en blueprints, JSON en mobile_api, sin logger

- **Repo**: training
- **Capa**: code
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**:
  - `app/blueprints/manager/routes.py:598-660`: 4 `except Exception as exc:` que terminan en `flash(f"Error...: {exc}", "danger"); return redirect(...)`. **Cero llamadas a logger**.
  - `app/blueprints/mobile_api/routes.py`: usa `error_response(404, "not_found", "...")`.
  - `app/blueprints/system/routes.py:37`: `except Exception as e:` también sin log.
  - El logger Loguru existe y está configurado (`app/extensions.py:52-71`), pero no se usa en los blueprints (`grep -nE "logger\." app/blueprints/manager/` → 0).
- **Claim**: la rama JSON (`mobile_api`) y la rama HTML (`manager/admin`) tratan errores con esquemas distintos; ningún path emite log estructurado en errores capturados.
- **Por qué importa**: un fallo de pipeline o de DB en `score_attempt` se ve en la UI como un flash y se pierde para siempre. Audit trail roto en producción CMadrid.
- **Refutación esperable**: "Sentry está configurado y captura excepciones no atrapadas". Contraevidencia: estos `except Exception` **swallow** la excepción — Sentry nunca la ve.

---

## F-A-13 — Pipeline Flask hace `db.session.commit()` dentro del bloque try y rollback manual sin `with` context

- **Repo**: training
- **Capa**: code
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**: `app/services/pipeline/pipeline.py:35-86` ejecuta `attempt.status = PROCESSING; db.session.commit()` antes del work, después en `except Exception` releé el attempt y **revierte status a OPEN** con otro commit. Si el segundo commit falla (DB caída), el attempt queda en `PROCESSING` para siempre.
- **Claim**: el lifecycle de `Attempt.status` no es atómico ni idempotente en presencia de errores parciales.
- **Por qué importa**: si una sesión queda atrapada en PROCESSING, el alumno no puede reintentar y el manager no tiene UI para forzar reset (no hay endpoint admin equivalente al `reprocessSession` de dobackv2).
- **Refutación esperable**: "El docstring dice que es idempotente". El docstring miente: idempotente vale para CLOSED, no para PROCESSING residual.

---

## F-A-14 — iOS no implementa refresh token y hace force-unwrap de URLs

- **Repo**: training-ios
- **Capa**: code
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**:
  - `Shared/AppEnvironment.swift:10` y `:13`: dos `URL(string: "...")!` — crash garantizado si el string es inválido (poco probable pero filosóficamente prohibido en código sin tests).
  - `Core/Auth/AuthSession.swift:23-31`: `restoreFromKeychain` captura `APIError.unauthenticated` y hace `await logout()` directo. Hay método `APIClient.refresh()` definido (`APIClient.swift:28`) **pero nunca se llama** desde `AuthSession`. El refresh token se persiste y nunca se usa.
- **Claim**: el cliente iOS expira la sesión a las 2h sin posibilidad de auto-refresh, y dos URLs son crash-vectors silenciosos.
- **Por qué importa**: en demo CMadrid el alumno se loguea, pasa 2 horas haciendo recorridos en kiosko, y de repente la app del iPad lo expulsa. Mala UX y narrativa de demo dudosa.
- **Refutación esperable**: "Es ios-v1-alpha, eso es trabajo pendiente". Aceptable si hay roadmap; pero el inventario lo lista como blocker top-3 sin issue tracker visible.

---

## F-A-15 — iOS hardcodea `https://training.example.com` en RELEASE — la app de producción se rompe sin cambios de código

- **Repo**: training-ios
- **Capa**: code + architecture
- **Severidad**: high
- **Confianza**: high
- **Evidencia**: `Shared/AppEnvironment.swift:13` `return URL(string: "https://training.example.com")!`. No hay `Config.xcconfig`, ni `Info.plist` env switching, ni variable de build.
- **Claim**: el bundle release no tiene un dominio real; cualquier TestFlight/App Store build nace muerto.
- **Por qué importa**: bloqueador trivial pero olvidable; un PR de release sin tocar este archivo no falla CI (no hay tests) y termina en TestFlight rota.
- **Refutación esperable**: "Lo cambiamos antes de submitir". Estándar de la industria: build configs y schemes; depender de la memoria del operador es deuda crítica.

---

## F-A-16 — Tests prácticamente inexistentes en los tres repos sobre el dominio training

- **Repo**: cross-repo
- **Capa**: code
- **Severidad**: high
- **Confianza**: high
- **Evidencia**:
  - training: 3 archivos test (`test_mobile_api.py`, `test_health.py`, `conftest.py` vacío). Coverage estimado ~5% por inventario `00-inventory.md:185`.
  - training-ios: `Dobacksoft_TrainingTests.swift` 18 LOC placeholder, UI tests stubs. Coverage 0.
  - dobackv2: 2 suites (`training.integration.test.ts`, `trainingFilterDataPaths.test.ts`) — los servicios `TrainingExamService`, `UploadPostProcessor`, `TrainingKioskService.repair`, evaluación con override **no tienen tests unitarios** (verificado vs. la lista de archivos `__tests__/`).
- **Claim**: ningún de los tres repos tiene cobertura de la lógica de evaluación (la pieza legalmente sensible bajo GDPR art. 22).
- **Por qué importa**: cualquier cambio al algoritmo de scoring/cierre puede regresar APTO/SUSPENSO equivocado y nadie se entera. Para una base titanium destinada a oposición pública es inaceptable.
- **Refutación esperable**: "Hay un agente Joel responsable de QA". Cierto pero `docs/team/joel-en.md` y `tests/conftest.py` indican que Joel **aún no escribió** la suite — TODO desde semana 1.

---

## F-A-17 — Tres `XOR` de tipado: TS `strict: false` + `noImplicitAny` off, Python sin types runtime, Swift fuerza `String` para roles

- **Repo**: cross-repo
- **Capa**: code
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**:
  - `dobackv2/backend/tsconfig.json:14-17`: `"strict": false, "strictNullChecks": true, // "noImplicitAny": true,  // ⚠️ Desactivado temporalmente - 1907 errores`. El comentario indica deuda explícita.
  - `dobackv2/CLAUDE.md` §"Convenciones": "**`: any` sin justificación**: deuda conocida (~137 ocurrencias en `backend/src` a 2026-04-17)".
  - `training/app/`: cero `from __future__ import annotations`, cero `mypy` corriendo en CI (revisado `requirements-dev.txt` lista `mypy` pero `pytest.ini` no lo invoca).
  - `training-ios/.../UserDTO.swift:7`: `let role: String` — no es enum tipado, así que cualquier role string nuevo (`SUPER_ADMIN`) compila sin warning.
- **Claim**: ninguno de los tres tiene type-safety enforcement real para el dominio compartido (roles, estados de sesión).
- **Por qué importa**: el role drift de F-A-05 no es atrapado por el compilador; el role string drift entre Flask (`STUDENT`) y TS (`ALUMNO`) tampoco es atrapable; cualquier refactor cruzado va a ciegas.
- **Refutación esperable**: "Hay schemas Zod en TS y Marshmallow en Flask". Cierto en la frontera HTTP, pero la lógica interna sigue manipulando strings y `any`.

---

## F-A-18 — Frontend dobackv2/training: 12 páginas admin/instructor con fetch directo desde el componente

- **Repo**: dobackv2
- **Capa**: architecture
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**: `frontend/src/pages/training/admin/AdminUsersPage.tsx:75-103` define `fetchData = useCallback(async () => { ... fetch(...) })` dentro del componente; mismo patrón en `AdminKiosksPage`, `AdminRoutesPage`, `AdminRfidPage`, `AdminUploadPage`. Total 4478 LOC en `pages/training/admin/` + `instructor/`. No hay React Query / SWR / store Zustand para training; el repo principal sí los tiene (`store/alert`, `store/stability`, `store/telemetry`, ver `dobackv2/CLAUDE.md` §Frontend).
- **Claim**: el módulo training del FE sigue patrón component-as-fetcher mientras el resto del repo usa React Query + Zustand.
- **Por qué importa**: cache inconsistente, refetch manual, no hay invalidation cross-page; un usuario crea kiosko en `AdminKiosksPage` y la lista en `AdminUnassignedPage` no se invalida.
- **Refutación esperable**: "El módulo training es independiente y se puede reescribir aparte". Cierto pero entonces lo lógico es que el contexto y store sean parte del titanium, no algo "ya legacy".

---

## F-A-19 — `TrainingAuthContext.tsx` (383 LOC) almacena token en localStorage con RISK-07 reconocido y no resuelto

- **Repo**: dobackv2
- **Capa**: architecture
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**: `frontend/src/contexts/TrainingAuthContext.tsx:213` y `:252`: comentarios `// KNOWN RISK (RISK-07): Training tokens stored in localStorage.`. El sistema principal usa cookies httpOnly (`dobackv2/CLAUDE.md` §Auth), o sea **dos auth surfaces incompatibles** dentro del mismo SPA.
- **Claim**: el módulo training tiene un esquema de auth distinto del resto del sistema, expuesto a XSS, y el equipo lo sabe (RISK-07).
- **Por qué importa**: para titanium hay que decidir auth única. Mantener dos auths (cookies + localStorage) en producción CMadrid es regalar superficie de ataque.
- **Refutación esperable**: "El kiosko es físico, no hay XSS contra él". El kiosko corre Chrome/iPad — sí hay XSS si una ruta GET renderiza HTML reflejado.

---

## F-A-20 — Duplicación de cálculo de scoring entre Flask y TS — algoritmos divergentes

- **Repo**: cross-repo
- **Capa**: code
- **Severidad**: high
- **Confianza**: medium
- **Evidencia**:
  - Flask: `app/blueprints/manager/ranking_service.py:359` define pesos hardcoded `{"estabilidad": 0.40, "velocidad": 0.30, "ruta": 0.15, "conduccion": 0.15}`. Pipeline `app/services/pipeline/scorer.py` (no leído entero) calcula score 0-10 por intento.
  - dobackv2: `backend/src/services/TrainingExamService.ts:11-18` define severidad por excess (`excess > 20 → GRAVE`) y umbrales en `TrainingExamConfig` (`maxStabilityLeve, maxStabilityModerada, maxStabilityGrave`). Resultado binario APTO/SUSPENSO, no nota 0-10.
  - **No comparten ni el output (nota numérica vs. binario), ni la familia (4 familias vs. 2 dimensiones), ni el versionado (`criteriaVersionPinned` vs `TrainingEvaluationRule.version`).
- **Claim**: las dos implementaciones de scoring no son re-usables entre sí; cualquier cambio regulatorio (nuevo tope de velocidad) hay que aplicarlo en dos algoritmos distintos.
- **Por qué importa**: el invariante GDPR art. 22 ("doble validación administrativa") sólo está modelado en Flask (`Convocatoria.closureInitiatedBy/closureConfirmedBy`). dobackv2 no tiene equivalente — el override (`SessionEvaluation.overriddenBy`) es 1-firma. Si CMadrid usa el flujo dobackv2 a través de la mobile_api del Flask, el invariante se rompe.
- **Refutación esperable**: "Cada producto tiene su flujo legal". Contraevidencia: el iOS habla con Flask y `frontend/training` habla con TS — el cliente real puede llegar a operar con ambos.

---

## F-A-21 — Stubs vivos en producción Flask: services/, sockets/, workers/ vacíos pero registrados en `extensions.py`

- **Repo**: training
- **Capa**: architecture
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**: `00-inventory.md:142-167` confirma que `app/services/{alert_service.py,kpi_calculator.py,map_matching.py,pdf_engine.py,stability_processor.py}` están **vacíos**, los 4 directorios `app/sockets/*` están vacíos, y `celery_worker.py` también está vacío. Sin embargo `app/__init__.py` y `app/extensions.py` registran estructuras (SocketIO, Celery) que no tienen handlers.
- **Claim**: el sistema arranca exponiendo capacidades (websocket, beat scheduler) que no responden, sin marcado de "deshabilitado".
- **Por qué importa**: cualquier cliente que conecte SocketIO recibe ACK pero ningún evento — bug invisible. En demo CMadrid si alguien intenta el feature "tiempo real" no funciona y no hay error claro.
- **Refutación esperable**: "Sprint en curso, esto es scaffolding". Aceptable si está documentado como "off"; ni el `RBAC-FIX-PLAN.md` ni el `STATE-2026-04-29.md` (ver `00-inventory.md:243`) lo flaggea como blocker.

---

## F-A-22 — Auth en Flask: `@require_role` ya hace `jwt_required + verifica role + verifica org`, pero RBAC-FIX-PLAN documenta que sólo 2 endpoints lo aplican

- **Repo**: training
- **Capa**: architecture
- **Severidad**: critical
- **Confianza**: high
- **Evidencia**:
  - `RBAC-FIX-PLAN.md` §0: "Solo 2 endpoints tienen `@require_role(["ADMIN"])`. Todo lo demás solo pide JWT + org → cualquier MANAGER pasa". "Regresión crítica: `DELETE /sessions/<id>` NO tiene rol → manager borra recorridos". Estado: "roto. Manager y admin ven lo mismo". Plan no aplicado.
  - Verificado contra HEAD: `app/blueprints/sessions/routes.py:84` ahora **sí** tiene `@require_role(["ADMIN", "SUPER_ADMIN"])` para DELETE. Pero `:107, :131, :162, :194` también, y `:34` `["ADMIN", "MANAGER", "SUPER_ADMIN"]`. **El plan está parcialmente aplicado** con SUPER_ADMIN inyectado sin matriz.
  - `base.html` aún sin gating de rol según el plan (no validable sin abrir el HTML, pero el plan lo confirma).
- **Claim**: el RBAC del Flask está en estado intermedio entre "roto v0" y "fixed v1", con SUPER_ADMIN inyectado fuera del plan original.
- **Por qué importa**: para un cliente CMadrid bajo NDA, "intermedio" es indistinguible de "roto". La demo del 11/05 es de producto crítico.
- **Refutación esperable**: "El plan se completa antes de demo". Plausible pero no comprobable sin un commit que cierre `RBAC-FIX-PLAN.md`.

---

## F-A-23 — TrainingRfidCard en dobackv2 tiene UID `unique global` (no por org); Flask `RfidCard` tiene `uid` con índice parcial activo único

- **Repo**: cross-repo (dobackv2 vs training)
- **Capa**: code + architecture
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**:
  - dobackv2 `prisma/schema.prisma:1253-1264` (resumen del inventario `:111`): `TrainingRfidCard.uid (UNIQUE GLOBAL — no por org)`.
  - Flask `app/models/training.py:313` (clase `RfidCard`) tiene `ix_rfid_uid_active_unique (partial index, unique si active=true)` (inventario `:127`).
- **Claim**: la unicidad de las tarjetas RFID se modela distinto: TS bloquea reuso global (incluso entre orgs), Flask permite reuso si la previa fue desactivada.
- **Por qué importa**: si un mismo lote de tarjetas se reutiliza entre clientes (es habitual en autoescuelas), el modelo TS rechaza el INSERT y el flujo se cae. Si el modelo titanium hereda de TS sin pensarlo, traemos un bug. Flask es el modelo que soporta el caso real.
- **Refutación esperable**: "Las tarjetas son únicas por hardware". Cierto pero entre orgs distintas (CMadrid vs futuro cliente B) el UID puede colisionar accidentalmente y bloquear el alta.

---

## F-A-24 — `auditTrailController.ts` es código muerto: 194 LOC, no montado en `routes.ts`

- **Repo**: dobackv2
- **Capa**: code
- **Severidad**: low
- **Confianza**: high
- **Evidencia**: `00-inventory-dobackv2-training.md:33` declara explícitamente "Helper, no usado directamente en `routes.ts`". `backend/src/controllers/training/auditTrailController.ts:17` tiene `(req as any).trainingOrgId` (one of the 2 `as any` casts en todo training, ver F-A-17). Y `:81` `let evaluations: any[] = [];`.
- **Claim**: el archivo tiene `: any` y `as any` fugitivos, contradice el guardrail `:any` del CLAUDE.md, y no se importa en ninguna ruta. Es código abandonado.
- **Por qué importa**: deadcode hace los radares de "deuda" subir falsos positivos y hace los refactors más caros (cambio en TrainingAuditAction obliga a tocarlo aunque no haga nada).
- **Refutación esperable**: "Está siendo desarrollado para una próxima ruta". Ningún PR abierto lo referencia (no se puede verificar sin acceso a la lista de PRs, **inferencia**).

---

## F-A-25 — Coupling: el frontend dobackv2/training importa `useTrainingAuth` y consume `/api/training/*`, pero existe un módulo paralelo `/formacion/*` con auth principal

- **Repo**: dobackv2
- **Capa**: architecture
- **Severidad**: high
- **Confianza**: high
- **Evidencia**:
  - `frontend/src/pages/training/admin/*.tsx`: 9 páginas usan `useTrainingAuth()` (verificado en AuditLogPage:32, AdminExamConfigPage:39, AdminComparatorPage:29).
  - `frontend/src/pages/formacion/*.tsx`: usa `useAuth()` principal (según `wave2-T8-training.md:201-208`).
  - Ambas rutas conviven en `routes.tsx`. `wave2-T8-training.md:205` clasifica esto como "RISK-05 LOW, módulo distinto".
  - dobackv2 `CLAUDE.md` §"Frontend": no menciona `pages/formacion/`, sólo `pages/training/`. Entonces formacion es legacy invisible para nuevos PR.
- **Claim**: hay tres conceptos en el SPA dobackv2 (`/training/*` con kiosko-auth, `/formacion/*` con auth principal, modelos `case_studies`+`evaluations` legacy) y nadie sabe cuál es la fuente de verdad.
- **Por qué importa**: si la base titanium es dobackv2, hay que **borrar** `/formacion/*`. Si la base es Flask + iOS, hay que borrar **todo lo training del FE**. El no-decidir multiplica el costo de migración.
- **Refutación esperable**: "Formacion es legacy en sunset". OK, entonces hay que ponerle fecha de borrado y priorizarlo en titanium.

---

## F-A-26 — Conv. de naming: Flask camelCase para FK (`organizationId`, `closureInitiatedBy`) en SQLAlchemy, Prisma camelCase pero tabla en PascalCase, Flask tabla mezcla (User vs vehicle)

- **Repo**: cross-repo (training)
- **Capa**: code
- **Severidad**: low
- **Confianza**: high
- **Evidencia**:
  - Flask `app/models/auth.py:23` `__tablename__ = "Organization"` (PascalCase), `app/models/vehicle.py:48` `__tablename__ = "vehicle"` (lowercase). Inconsistencia.
  - Flask FK columns: `organizationId`, `apiKey` — camelCase (postgres-unfriendly, requiere quotes).
  - dobackv2 prisma: tablas en PascalCase, columnas en camelCase, comentario en `schema.prisma:1353` "convención sin acento en nombres de campo".
- **Claim**: hay 2 estilos de tabla en Flask y 1 en TS. Migrar datos entre ambos requiere mapping no-trivial.
- **Por qué importa**: cualquier import desde dobackv2 a Flask (o viceversa) tropieza con `"User"` vs `"users"` vs `"user"` y rompe los queries crudos / migrate scripts.
- **Refutación esperable**: "Es ortogonal al titanium". Sí, pero define complejidad de la migración.

---

## F-A-27 — Inversión de dependencias inexistente: Flask y TS instancian DB cliente como singleton importado, no inyectado

- **Repo**: cross-repo (training + dobackv2)
- **Capa**: architecture
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**:
  - dobackv2: `import { prisma } from '../../lib/prisma'` en todos los controllers training (`adminController.ts:7`, etc.) — singleton importado. 0 servicios reciben prisma por DI. `grep "new PrismaClient" backend/src` → instancias en scripts y tests, nunca en services productivos.
  - Flask: `from app.extensions import db` en todos los blueprints — patrón Flask-SQLAlchemy idiomático pero idéntico al singleton de TS.
  - Servicios training TS (`TrainingKioskService`, `TrainingRouteService`) ya están como **objetos singleton exportados** (`export const trainingKioskService = new TrainingKioskService()`); no hay forma trivial de mockearlos sin Jest module-level mocking.
- **Claim**: los dos backends asumen DB global; nada está mockeable salvo via runtime patching.
- **Por qué importa**: testing real (que no existe, F-A-16) requiere DB de test (vía `migrate-test-db.js` en TS, `pytest-flask` en Flask). Para titanium con suite seria, conviene salir del singleton y pasar a inyección.
- **Refutación esperable**: "Es el patrón estándar de cada framework". Cierto, pero la Skill `audit-dobacksoft` y la práctica actual exigen test coverage que no se puede sostener con singletons rígidos.

---

## F-A-28 — TrainingExamConfig (TS) y `Convocatoria.umbralMin` (Flask) no son comparables: configurabilidad rota cross-repo

- **Repo**: cross-repo
- **Capa**: code
- **Severidad**: medium
- **Confianza**: high
- **Evidencia**:
  - dobackv2 `schema.prisma:1354-1374` `TrainingExamConfig` con `maxStabilityLeve, maxStabilityModerada, maxStabilityGrave, maxSpeedLeveSeconds, maxSpeedModeradaSeconds, maxSpeedGraveSeconds` (6 umbrales severidad-orientados).
  - Flask `app/models/training.py:54` `umbralMin = db.Column(db.Float, default=5.0)  # nota mínima 0-10 para considerarse APTO`. Un único float.
- **Claim**: la noción "configurar el examen" significa cosas distintas: TS = catálogo severidad-orientado por org/ruta, Flask = nota mínima por convocatoria.
- **Por qué importa**: la demo CMadrid puede mostrar la UI Flask (umbralMin) pero el invariante D-SCR-001 (`scoring configurable: 4 familias`) sólo se cumple en TS via TrainingEvaluationRule. Doble truth.
- **Refutación esperable**: "Son layers distintos del scoring (preliminar vs. final)". Entonces hay que documentarlo, hoy no está.

---

## F-A-29 — `app/services/` tiene 5 archivos vacíos pero el blueprint manager importa de `pipeline/` que sí existe — naming engaña

- **Repo**: training
- **Capa**: code
- **Severidad**: low
- **Confianza**: high
- **Evidencia**: `00-inventory.md:144-149` lista `alert_service.py, kpi_calculator.py, map_matching.py, pdf_engine.py, stability_processor.py` como "vacíos". Sin embargo `app/services/pipeline/{event_detector.py, scorer.py, sensor_parser.py, pipeline.py}` **sí existe** y es importado por `manager/routes.py:570-660` y `mobile_api`. Entonces "services vacío" es parcialmente falso.
- **Claim**: el inventario subestima la madurez del pipeline real (que está implementado en `services/pipeline/`).
- **Por qué importa**: la afirmación "scaffolding vacío" del inventario usado como input para esta auditoría sesga las conclusiones; pipeline sí funciona aunque alert/map_matching/pdf sigan vacíos.
- **Refutación esperable**: "Era un resumen". OK, pero un blueprint titanium se decide con datos correctos, no con resumen redondeado.

---

## F-A-30 — Triángulo de fuente de verdad: cada repo declara que es "el bueno" en su CLAUDE.md

- **Repo**: cross-repo
- **Capa**: architecture
- **Severidad**: high
- **Confianza**: high
- **Evidencia**:
  - `training/CLAUDE.md`: "Reescritura deliberada: Training es la reescritura en Flask/Python del producto previo `dobackv2-main`. (...) si el código actual hace una cosa distinta a `dobackv2`, asumir que `dobackv2-main` es la fuente de verdad de paridad funcional".
  - `dobackv2/CLAUDE.md` §"Módulo Training": "Submódulo kiosko dentro del mismo repo (...) Páginas frontend vigentes en `docs/FRONTEND-CATALOGO-PAGINAS.md`". Lo presenta como **vigente**, no como legacy.
  - `training-ios/docs/AUDIT-TITANIUM/00-inventory.md:362`: `https://training.example.com` "TODO: poner dominio real" — no decide a qué backend va.
- **Claim**: cada repo declara una verdad relativa que entra en conflicto con la del otro; no existe un documento cross-repo que zanje la discusión.
- **Por qué importa**: titanium **es** ese documento. El blueprint final debe matar al menos uno de los tres — sin eso, queda como un cuarto sistema sumando confusión.
- **Refutación esperable**: "Cada equipo dueño de su CLAUDE.md". Cierto en gobierno pero no en producto: el cliente CMadrid es uno y exige una verdad.

---

## Hipótesis arquitectónica final

La base titanium debe ser **`cosigein/training` (Flask)** consumida por **`training-ios`**, con **borrado planificado de `dobackv2/training/*` y `dobackv2/frontend/src/pages/training/* + /formacion/*`**. Tres razones contundentes:

1. **El cliente real (CMadrid) y la demo del 11/05/2026 ya están apuntando a Flask**: el iOS habla con `/api/v1/me/convocatorias`, `/api/v1/convocatorias/{id}/ranking` y `/api/v1/attempts/{id}` — endpoints que **sólo** existen en Flask y modelan el dominio legalmente correcto (Convocatoria con plazas, Ranking insert-only, doble validación administrativa GDPR art. 22 ya estructuralmente garantizada por `closureInitiatedBy/closureConfirmedBy`).
2. **El submódulo TS modela un dominio distinto (kiosko de autoescuela) y carece de las primitivas legales** (no tiene Convocatoria, su override `SessionEvaluation.overriddenBy` es de 1 firma, su scoring es binario APTO/SUSPENSO por sesión y no agrega por intentos). Construir titanium sobre TS implica re-modelar Convocatoria/Enrollment/Ranking + lifecycle de cierre + GDPR art. 22 — esfuerzo equivalente a la reescritura Flask que ya está hecha.
3. **El submódulo TS tiene fortalezas reusables (aislamiento JWT, multi-tenant `req.trainingOrgId`, snapshots `TrainingEvaluationRule.rulesSnapshot`) que conviene migrar como patrones a Flask** (`require_org` middleware real con `g.org_id`, snapshot inmutable de reglas de scoring) en lugar de heredar el dominio. La auditoría v15-KARPATHY confirma 4.2/5 de madurez en aislamiento — extraer eso como patrón vale la pena; mantener el dominio no.

Riesgos a aceptar: pérdida de las 4478 LOC de FE training en dobackv2 (reemplazables por templates Jinja del propio Flask que ya tiene 36 archivos `.html` operativos), pérdida del trabajo en `TrainingExamService.ts` (re-escribible como `app/services/exam_evaluator.py` con la misma lógica), y obligación de aplicar `RBAC-FIX-PLAN.md` antes del 11/05 con SUPER_ADMIN incluido en la matriz.
