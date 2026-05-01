# 01b — Eje DATA + INTEGRACIÓN — Cluster B (training-titanium)

> Auditoría adversarial titanium · 2026-05-01 · auditor cluster B
> Fuentes: `/home/user/training` (Flask), `/home/user/training-ios` (Swift), `/home/user/dobackv2` (TS/Prisma)
> Insumos: 3 inventarios `00-inventory*.md` + `wave2-T8-training.md` (schema onDelete)
>
> Convención de severidad: **CRITICAL** (rompe demo / GDPR / pérdida de datos) · **HIGH** (drift que romperá una iteración cercana) · **MEDIUM** (deuda fría) · **LOW** (cosmético).
> Confianza: alta (verificado en código), media (deducido de docs), baja (hipótesis).
> Refutación esperable: lo que un dueño técnico podría argumentar para invalidar el hallazgo.

---

## Contexto en una frase

Hay **tres** representaciones del dominio "training" sobre el papel:

1. **Flask `training/`** — modelos `Convocatoria, Enrollment, Ranking, Attempt, AttemptEvent, RfidCard, TrainingAuditLog, AuditRequest, GdprDataExport, GdprForgetRequest`. Vive el dominio "oposición competitiva CMadrid".
2. **dobackv2 Prisma `Training*` + `SessionEvaluation` + `TrainingEvaluationRule`** — kiosko + RFID + evaluación versionada por sesión individual. **No tiene Convocatoria, Enrollment ni Ranking.** Vive el dominio "kiosko de práctica con reglas versionadas".
3. **iOS `Dobacksoft Training`** — DTOs `Convocatoria, Standing, Ranking, Attempt`. Apunta a `/api/v1/*`, que existe **únicamente en Flask** (`mobile_api` blueprint, prefix `/api/v1`).

Esa observación de tres dominios en discusión es la que ordena los hallazgos.

---

## Hallazgos

### F-B-01 — iOS apunta exclusivamente al backend Flask, no a dobackv2

- **Repo**: cross-repo
- **Capa**: integration
- **Severidad**: CRITICAL · **Confianza**: alta
- **Evidencia**: `Dobacksoft Training/Core/API/APIClient.swift:16-61` define los 10 endpoints con prefix `/api/v1`. Flask registra `mobile_api_bp` con `url_prefix="/api/v1"` (`app/blueprints/mobile_api/__init__.py:3`). dobackv2 expone `/api/training/*` (`backend/src/routes/training.ts`, 47 endpoints) — **ningún path con `/api/v1` matchea**. El `AppEnvironment.baseURL` (DEBUG) apunta a `http://localhost:5000`, puerto de Flask; dobackv2 dev corre en `9998` (CLAUDE.md raíz).
- **Claim**: el cliente iOS oficial CMadrid consume Flask, no el submódulo training de dobackv2. Las dos APIs sirven dominios diferentes (oposición vs kiosko).
- **Por qué importa**: cualquier roadmap que asuma "iOS habla con dobackv2" es falso. Mover la lógica de convocatoria/ranking a dobackv2 requiere reescribir la API y el cliente.
- **Refutación esperable**: "el iOS está en alpha, todavía no decidimos backend". Verificable: el `clientVersion = "ios-v1-alpha"` y Antonio confirma D-IOS-001 — el repo iOS es el cliente CMadrid de producción.

### F-B-02 — Migraciones Alembic NO existen para 90 % del modelo Flask training

- **Repo**: training
- **Capa**: data
- **Severidad**: CRITICAL · **Confianza**: alta
- **Evidencia**: una sola migración `migrations/versions/591f975d7c95_add_audit_request_gdpr_models.py` (99 líneas) crea **únicamente** `GdprDataExport, GdprForgetRequest, AuditRequest`. Pero los modelos Python definen además `Organization, OrganizationConfig, User, UserConfig, Driver, Vehicle, Fleet, Convocatoria, Enrollment, Ranking, AttemptEvent, TrainingAuditLog, RfidCard, Attempt, GpsMeasurement, CanMeasurement, StabilityMeasurement, RotativoMeasurement, DataQualityMetrics, Evidence, AttemptUploadLog, AuditLog, DeliverableVehicle, DailyReview, Incident, WeeklyReport, OperationalKey, MaintenanceRecord, MaintenanceSchedule, RealtimePosition, VehicleConfiguration` — todos sin migración explícita. La FK `AuditRequest.originalAttemptId → Attempt.id` en la migración asume que `Attempt` ya existe en BBDD pero ninguna migración lo crea.
- **Claim**: la migración inicial está rota; un `flask db upgrade` desde DB vacía falla con `relation "Attempt" does not exist`. El stack está siendo bootstrappeado vía `setup_db.py` (`db.create_all()`), que **no convive** con Alembic.
- **Por qué importa**: imposible aplicar parches en ambientes que persistan datos. Cualquier rollback / hotfix borra todo. CI no puede correr `flask db upgrade` desde cero.
- **Refutación esperable**: "es sprint, los modelos los crea `setup_db.py` en dev". Aún así, demo CMadrid 11/05 va a producción con datos persistentes — sin migraciones no hay path de evolución.

### F-B-03 — Drift Flask vs Prisma: el modelo de datos no es el mismo dominio

- **Repo**: cross-repo (training vs dobackv2)
- **Capa**: data
- **Severidad**: CRITICAL · **Confianza**: alta
- **Evidencia**:
  - Flask: `Convocatoria, Enrollment, Ranking, AttemptEvent, AuditRequest` (6 modelos centrales del dominio competitivo).
  - Prisma: `TrainingUser, TrainingKiosk, TrainingRoute, TrainingExamConfig, TrainingEvaluationRule, SessionEvaluation, TrainingSession, TrainingRfidCard, TrainingAuditLog, TrainingUploadLog`.
  - Intersección semántica real: `User↔TrainingUser`, `RfidCard↔TrainingRfidCard`, `AuditLog↔TrainingAuditLog`, `Vehicle↔Vehicle`. **No hay** `Convocatoria/Enrollment/Ranking` en Prisma; **no hay** `TrainingExamConfig/SessionEvaluation/TrainingEvaluationRule/TrainingKiosk/TrainingRoute` en Flask.
- **Claim**: las dos bases de datos representan productos distintos con vocabulario solapado. La duplicación es solo de nombres; la lógica está particionada.
- **Por qué importa**: la "migración Flask → TS" mencionada en CLAUDE.md training como "reescritura" es **falsa**: dobackv2 nunca tuvo convocatorias/ranking. Cuando se promueva a "punto de verdad" un repo, hay que decidir cuál dominio se mantiene.
- **Refutación esperable**: "son dos productos distintos, training ≠ training". Exacto — el problema es que ambos repos tienen un módulo llamado "training" y un agente de IA puede cruzarlos.

### F-B-04 — Prisma tiene auditabilidad versionada (rulesSnapshot/inputSnapshot) que Flask no tiene

- **Repo**: dobackv2 (titanio); training (gap)
- **Capa**: data
- **Severidad**: HIGH · **Confianza**: alta
- **Evidencia**: `prisma/schema.prisma:2488-2512` define `SessionEvaluation` con `rulesSnapshot Json` (inmutable), `inputSnapshot Json`, `rulesVersion Int`, `evaluatedBy EvaluationSource {AUTOMATIC, MANUAL_OVERRIDE, BACKFILL}`, `overriddenBy/overrideReason`. Plus `TrainingEvaluationRule` (líneas 2529-2557) versiona reglas con `version, effectiveDate, expiryDate, deprecated`. En Flask, `Attempt` solo tiene `criteriaVersionPinned/normalizerVersionPinned/detectorVersionPinned` (3 strings) y `scoreBreakdown JSONB`; **no hay snapshot inmutable de las reglas que se aplicaron** ni override con razón en BBDD.
- **Claim**: el lado dobackv2 ya tiene la pieza de titanio que GDPR art. 22 exige (trazabilidad de qué reglas se aplicaron en cada evaluación). Flask "promete" el versionado pero no lo materializa: las versiones son strings, no apuntan a un registro persistido.
- **Por qué importa**: si CMadrid pide reverificar un APTO/SUSPENSO de hace 6 meses, en Flask solo se puede probar "pasaron criteriaVersion=v1.2" pero no se puede recuperar las thresholds exactas de v1.2 si fueron mutadas. En dobackv2 sí.
- **Refutación esperable**: "en Flask la convocatoria pinea criteriaVersion al abrir y la ventana de modificación es 24h". Cierto pero no resiste auditoría legal — los strings son mutables si nadie los persiste.

### F-B-05 — `RfidCard.uid` único parcial (Flask) vs único global (Prisma)

- **Repo**: cross-repo
- **Capa**: data
- **Severidad**: HIGH · **Confianza**: alta
- **Evidencia**: Flask `app/models/training.py:336-341` declara índice **parcial** `ix_rfid_uid_active_unique` con `WHERE active = true AND revokedAt IS NULL` — permite múltiples filas históricas con mismo UID, una sola activa. Prisma `prisma/schema.prisma:1255` `uid String @unique` — **único global, sin condición**.
- **Claim**: el mismo UID nunca puede reasignarse en dobackv2 (fila vieja queda activa); en Flask sí, vía revocación. El kiosko dobackv2 falla con `P2002 Unique constraint failed` al rehacer el ciclo "asignar → revocar → reasignar".
- **Por qué importa**: incidente operativo del minuto 0 si CMadrid pierde una tarjeta y la reemplaza con otra que reusó el chip.
- **Refutación esperable**: "TrainingRfidCard usa `onDelete: Cascade` desde TrainingUser, así que al borrar el alumno se libera". No: la operación no es borrar el alumno, es revocar la tarjeta, y eso no toca el FK.

### F-B-06 — `kioskCode`/`code` org-scoped en Prisma; en Flask el concepto no existe en BBDD

- **Repo**: cross-repo
- **Capa**: data
- **Severidad**: HIGH · **Confianza**: alta
- **Evidencia**: Prisma `TrainingKiosk @@unique([organizationId, kioskCode])` (línea 1306), `TrainingRoute @@unique([organizationId, code])` (línea 1286). En Flask, `Attempt.kioskCode` es `db.Column(db.String)` libre (`session.py:48`), sin tabla `Kiosk` ni unique-key. Las rutas Flask viven como `Convocatoria.routePrincipal db.String` y `Enrollment.routeId db.String` — strings sueltos, sin tabla `Route` ni unique.
- **Claim**: Flask trata kiosko y ruta como strings opacos; no puede reasignar un código a otro físico ni mostrar lista de rutas administrables. Toda la admin de routes/kiosks vive sólo en dobackv2.
- **Por qué importa**: si en demo CMadrid el iOS pretende mostrar "ruta X", no puede listarlas — el endpoint Flask no las tiene.
- **Refutación esperable**: "Flask no necesita Kiosk porque el flujo del alumno arranca en web `/kiosko/`". Cierto para el kiosko, pero `Convocatoria.routePrincipal` debería ser FK, no string.

### F-B-07 — `Attempt.studentId` con `onDelete: SET NULL` rompe `Ranking.studentId`

- **Repo**: training
- **Capa**: data
- **Severidad**: HIGH · **Confianza**: alta
- **Evidencia**: `app/models/session.py:46` `studentId = ForeignKey("User.id", ondelete="SET NULL")`. `app/models/training.py:218` `Ranking.studentId = ForeignKey("User.id", ondelete="SET NULL")`. `Attempt.id` es FK desde `Ranking.attemptId` con `SET NULL`.
- **Claim**: borrar un User pone `studentId=NULL` en todos sus Attempts y Rankings. El ranking PROVISIONAL queda con filas sin candidato — viola el principio de inmutabilidad insert-only de `Ranking`.
- **Por qué importa**: la GDPR art. 17 (forget) ejecutada incorrectamente desnaturaliza rankings históricos. Debería resolverse vía `GdprForgetRequest` con anonimización (no DELETE).
- **Refutación esperable**: "User no se borra, se invalida con `GdprForgetRequest`". OK, pero la FK no impide el DELETE — la garantía solo es procedural.

### F-B-08 — Cascadas Prisma sin huérfanos verificadas — pero `Restrict` puede romper flujos operativos

- **Repo**: dobackv2
- **Capa**: data
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: `wave2-T8-training.md:140-167` confirma 24 mappings `onDelete` Prisma↔SQL OK. Pero varios son `Restrict`: `TrainingSession.student/route/organization`, `TrainingUploadLog.session/organization/uploader`, `TrainingEvaluationRule.organization/createdByUser`. Esto significa que **borrar un Vehicle no propaga a TrainingKiosk** (es Cascade ahí, OK) **pero borrar una Organization con TrainingEvaluationRule asociada bloquea** (`Restrict`).
- **Claim**: el offboarding de una org en dobackv2 falla mientras existan reglas versionadas — eso es la decisión correcta de auditoría, pero no hay endpoint que lo gestione (no existe "soft-delete org" en API).
- **Por qué importa**: si nunca se prueba el path "deshabilitar org", el descubrimiento es en producción.
- **Refutación esperable**: "no se borran orgs". Cierto, pero conviene un test que explicite la garantía.

### F-B-09 — Flask `Attempt` mezcla dominio competitivo con telemetría legacy en mismo modelo

- **Repo**: training
- **Capa**: data
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: `app/models/session.py:33-117`. `Attempt` (alias `Session`) tiene `convocatoriaId, enrollmentId, studentId, kioskCode, attemptNumber, scoreBreakdown` (training) **y** `weatherConditions, matcheddistance, matchedduration, matchedgeometry, matchedconfidence, processingversion, conductorId` (legacy fleet). Comentario del archivo: *"el archivo se mantiene como `session.py` por inercia"*.
- **Claim**: 14 columnas de Attempt corresponden a fleet legacy y no se usan en el dominio Training, pero ocupan tabla y forzaron el FK a `conductores`.
- **Por qué importa**: deuda. El esquema de Attempt no encaja con el dominio que enuncia el PAPER-MAESTRO; complica auditoría.
- **Refutación esperable**: "es sprint, no se va a hacer ahora". Razonable; queda registrado como deuda.

### F-B-10 — `User` Flask tiene `managedConvocatorias JSONB` en lugar de tabla relacional

- **Repo**: training
- **Capa**: data
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: `app/models/auth.py:76` `managedConvocatorias = db.Column(JSONB, default=[])` con IDs serializados. La query de listado en `mobile_api/services.py:66-77` usa `Convocatoria.id.in_(user.managedConvocatorias or [])` sin garantía de integridad referencial.
- **Claim**: si una `Convocatoria` se borra, los IDs muertos quedan en `managedConvocatorias` indefinidamente. Y la asignación no aparece en la auditoría (no hay tabla intermedia con `createdAt/createdBy`).
- **Por qué importa**: invariante GDPR / RBAC: ¿quién hizo manager a quién y cuándo? No queda registrado.
- **Refutación esperable**: "lo loguea TrainingAuditLog con action=USER_ROLE_CHANGED". Verificable; sería suficiente si ese audit log fuese consistente.

### F-B-11 — `User.studentProfileId` es String suelto sin FK

- **Repo**: training
- **Capa**: data
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: `app/models/auth.py:77` `studentProfileId = db.Column(db.String, nullable=True)` — **sin `db.ForeignKey`**. iOS lo expone en `UserDTO.studentProfileId` (`UserDTO.swift:9`). Prisma no tiene `studentProfileId` en `User`.
- **Claim**: campo huérfano: no se sabe a qué tabla apunta. Probablemente debería ser FK a `Enrollment` o eliminado. iOS lo decodifica pero no lo usa significativamente.
- **Por qué importa**: cualquier consumidor que confíe en ese ID tendrá inconsistencias silenciosas.

### F-B-12 — Multi-tenancy: Flask `OperationalKey`, `RealtimePosition`, `VehicleConfiguration` sin `organizationId`

- **Repo**: training
- **Capa**: data
- **Severidad**: HIGH · **Confianza**: alta
- **Evidencia**: `app/models/auth.py:110-129` `OperationalKey` no tiene `organizationId` (queda inferido vía `sessionId` String suelto). `app/models/vehicle.py:149-162` `RealtimePosition` también carece. `VehicleConfiguration` línea 85-109 idem. Misma falta en `app/models/audit.py` `AuditLog`: `organizationId` es nullable con `SET NULL`. Prisma sí filtra todo por org.
- **Claim**: queries que crucen estas tablas pueden filtrar entre orgs si no se hace el JOIN explícito. RealtimePosition es especialmente crítico: si llegan posiciones GPS y filtra por vehicleId solamente, otra org puede leerlo si comparte vehicleId duplicado (improbable, pero el sistema debería defender en BBDD, no en consulta).
- **Por qué importa**: aislamiento multi-tenant a nivel BBDD es la primera línea de defensa GDPR; ahora depende de la disciplina del developer.
- **Refutación esperable**: "vehicleId ya scopea por org porque cada Vehicle tiene FK a Org". Correcto en el camino feliz; insuficiente para auditar.

### F-B-13 — `AttemptEvent.severity` y `confidence` están **invertidos** entre iOS y backend

- **Repo**: cross-repo (training-ios + training)
- **Capa**: contracts
- **Severidad**: HIGH · **Confianza**: alta
- **Evidencia**:
  - Flask `app/models/training.py:172-174` declara `severity = Enum(EventSeverity {LOW, MEDIUM, HIGH, CRITICAL})` (string) y `confidence = Float` (0..1).
  - iOS `Core/Models/AttemptDetailDTO.swift:22-24` declara `severity: Double?  // backend devuelve 0..1` y `confidence: String? // "HIGH" / "LOW"`.
- **Claim**: los tipos están invertidos. Si el backend cambia (sigue su modelo), iOS falla decoding del JSON. Hoy probablemente "funciona" porque el backend devuelve el dict de `manager.ranking_service.get_intento_detail` que cuela los valores en formato distinto, pero la documentación interna miente.
- **Por qué importa**: cualquier cliente nuevo (Android, web embebido, integración) va a leer el DTO swift como referencia y se va a romper.
- **Refutación esperable**: "el helper `remap_attempt` en mobile_api/services.py mapea cualquier shape". Verificable: `routes.py:188` simplemente reusa `ev.get("severidad")`/`ev.get("confidence")` del manager service, no normaliza tipos.

### F-B-14 — DTOs iOS ultra-tolerantes: 8 campos opcionales en `AttemptDetailDTO`

- **Repo**: training-ios
- **Capa**: contracts
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: `AttemptDetailDTO.swift:32-41` — `id?, candidate?, route?, score?, dataQuality?, convocatoriaId?` todos opcionales. Backend Marshmallow devuelve `id` como `dump_only` no opcional (`schemas.py:74`).
- **Claim**: cliente acepta respuestas sin `id`, lo cual nunca debería pasar. Encubre bugs del backend.
- **Por qué importa**: si Flask devuelve `null` por error, iOS no lo detecta y muestra estado vacío.
- **Refutación esperable**: "estamos en alpha, vale tolerar". OK pero conviene hacer asserts de no-null tras decode.

### F-B-15 — Refresh token implementado pero nunca invocado por iOS

- **Repo**: training-ios
- **Capa**: integration
- **Severidad**: HIGH · **Confianza**: alta
- **Evidencia**: `APIClient.swift:27-29` define `refresh(refreshToken:)`. `AuthSession.swift:21-32` solo llama `me(accessToken:)`; en error 401 hace `logout()` directo sin intentar refresh. Token Flask expira a 1h (`mobile_api/routes.py:78` `expires_in: 3600`).
- **Claim**: cualquier sesión iOS dura ≤1h en uso; el alumno pierde sesión silenciosamente. La pieza está construida pero no cableada.
- **Por qué importa**: UX de pánico durante demo. Es una pieza de 30 min reescribir como interceptor 401.
- **Refutación esperable**: "se hace en el sprint siguiente". Aceptable, pero el inventory iOS ya lo flagea como riesgo top-3.

### F-B-16 — Versionado de API: ni Flask ni dobackv2 tienen `/api/v2`; iOS está atado a `v1` literal

- **Repo**: cross-repo
- **Capa**: integration
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: Flask blueprint con prefix fijo `/api/v1` (`mobile_api/__init__.py:3`). dobackv2 sin versionado (`/api/training/...`). iOS hardcodea `/api/v1/...` en cada call. No existe endpoint `/api/v1/health` que devuelva versión semántica del contrato.
- **Claim**: cuando Flask cambie un payload (caso F-B-13 corregido), no hay forma de coexistir versiones. iOS tiene que hacer release en paralelo.
- **Por qué importa**: cliente de oposición pública con acta legal — un cambio breaking en el JSON puede invalidar resultados durante el período de revisión.

### F-B-17 — Endpoint `/api/v1/auth/refresh` entiende cookies pero iOS manda Bearer

- **Repo**: training
- **Capa**: integration
- **Severidad**: HIGH · **Confianza**: media
- **Evidencia**: Flask config global (`CLAUDE.md` training §Auth) declara `JWT_TOKEN_LOCATION = ["cookies"]` con CSRF protect. El handler `refresh()` usa `@jwt_required(refresh=True)` con default behaviour. iOS manda `Authorization: Bearer <refresh>` (`APIClient.swift:28`). La política Flask es solo cookies — el header Bearer se ignora salvo configuración explícita por blueprint.
- **Claim**: si se intentara cablear el refresh desde iOS, fallaría con 401 porque el token va por header pero Flask lo busca en cookies. Síntoma: refresh nunca probado.
- **Por qué importa**: el plan de F-B-15 (cablear refresh) requiere también arreglar la configuración del blueprint para aceptar `["headers", "cookies"]` sólo en `/api/v1/*`.
- **Refutación esperable**: "el blueprint mobile_api ya tiene override de location". Verificable en `app/__init__.py` o `app/extensions.py` — no se vio en este recorrido.

### F-B-18 — Tres formatos de error response distintos entre repos

- **Repo**: cross-repo
- **Capa**: contracts
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**:
  - Flask `mobile_api/errors.py:7-15` → `{error: "<key>", message: "<es>", details?: any, retryAfter?: int}`.
  - dobackv2 `controllers/training/authController.ts:47,58,72,100,...` → `{error: "<message-string-es>"}` (sin key).
  - iOS `APIError.swift` espera `{error?, message?, details?, reason?}` (4 keys posibles, todos opcionales).
- **Claim**: solo Flask cumple lo que iOS quiere. dobackv2 le manda el mensaje en `error` (no en `message`), así que iOS muestra el código en lugar del texto.
- **Por qué importa**: si en algún momento iOS habla con dobackv2 (caso de migración), todos los errores quedan opacos.
- **Refutación esperable**: "no van a hablar". Confirmado por F-B-01.

### F-B-19 — JSON sin schema: `metadata`, `geometry`, `inputSnapshot`, `rulesSnapshot`, `resultDetail`, `scoreBreakdown`, `dataQuality`, `payload`, `auditLog`, `delta`

- **Repo**: cross-repo
- **Capa**: data
- **Severidad**: HIGH · **Confianza**: alta
- **Evidencia**: campos JSONB/Json sin Zod ni Marshmallow ni JSON Schema:
  - Prisma: `TrainingAuditLog.metadata`, `TrainingRoute.geometry`, `SessionEvaluation.{rulesSnapshot, inputSnapshot, resultDetail}`.
  - Flask: `Attempt.{scoreBreakdown, dataQuality, weatherConditions, auditLog}`, `AttemptEvent.payload`, `TrainingAuditLog.delta`, `Convocatoria.{pesosPorFamilia, finalRankingSnapshot}`, `Organization*.{notificationSettings, stabilityThresholds, ...}`.
- **Claim**: ~13 campos JSON críticos sin contrato. Imposible auditar qué fue persistido en `rulesSnapshot` 6 meses después si su shape cambia entre versiones.
- **Por qué importa**: el principio "snapshot inmutable" de SessionEvaluation se rompe si nadie certifica el schema del JSON en el momento de la escritura.
- **Refutación esperable**: "Zod es runtime, no preserva semántica histórica". Cierto; la fix correcta es persistir un `schemaVersion` junto al snapshot.

### F-B-20 — `TrainingExamConfig.trainingRouteId nullable` y queries asumen not-null en algunos paths

- **Repo**: dobackv2
- **Capa**: data
- **Severidad**: MEDIUM · **Confianza**: media
- **Evidencia**: `prisma/schema.prisma:1357` `trainingRouteId String?` con unique `[organizationId, trainingRouteId]`. Convención: `null` = config global de la org (línea 1352 comentario). El controller `adminController.ts` filtra por org pero no siempre verifica si la ruta existe — un PUT sin `trainingRouteId` puede impactar la config global por error.
- **Claim**: la representación "null = global" depende de disciplina; un INSERT sin trainingRouteId duplicado falla con `P2002` por el unique parcial, pero tests no demuestran cobertura.
- **Por qué importa**: cambiar la config global de la org sin querer afecta todas las rutas que no tienen override.

### F-B-21 — Snapshot de override en SessionEvaluation: trazabilidad existe en tabla pero no en endpoint

- **Repo**: dobackv2
- **Capa**: data + integration
- **Severidad**: MEDIUM · **Confianza**: media
- **Evidencia**: `SessionEvaluation.{overriddenBy, overrideReason, evaluatedBy: MANUAL_OVERRIDE}` está bien modelado. Endpoint `POST /api/training/instructor/sessions/:id/evaluation-override` (instructorController) escribe el override **pero no genera nuevo snapshot** — modifica la fila existente, según la mecánica habitual de Prisma Update. Sin verificación de invariante "una nueva fila por cada decisión".
- **Claim**: si dos instructores hacen override sucesivo, solo se conserva el último. La trazabilidad de "quién dijo qué cuándo" se pierde.
- **Por qué importa**: GDPR art. 22 doble-validación: si el sistema no puede mostrar la cadena de decisiones, falla la auditabilidad.
- **Refutación esperable**: "TrainingAuditLog conserva el delta". Aceptable si la tabla `audit_log` se considera fuente de verdad; pero entonces `SessionEvaluation` deja de ser inmutable.

### F-B-22 — `TrainingAuditLog.organizationId nullable` rompe partición multi-tenant

- **Repo**: dobackv2
- **Capa**: data
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: `prisma/schema.prisma:1319` `organizationId String?` con `Cascade` para no-null, pero el campo se permite null. El audit log de acciones que ocurren antes de tener org (login fallido sin user) genera filas sin org.
- **Claim**: queries que hagan `where: {organizationId: req.orgId}` excluyen acciones huérfanas. Eso puede ser deseable, pero también oculta logins fallidos sospechosos a la auditoría de la org afectada.
- **Por qué importa**: ataques de credencial stuffing no aparecen en el dashboard de la org víctima.

### F-B-23 — `RotativoMeasurement.state` es String suelto sin enum

- **Repo**: training (y Prisma replica)
- **Capa**: data
- **Severidad**: LOW · **Confianza**: alta
- **Evidencia**: `app/models/session.py:216` `state = db.Column(db.String, nullable=False)` sin Enum. Mismo en Prisma `RotativoMeasurement` (línea 1084+).
- **Claim**: ningún constraint impide valores arbitrarios. El detector pone `"ON"|"OFF"` por convención pero un bug puede meter `"true"`.

### F-B-24 — Uploads duplicados: dobackv2 acepta upload, Flask también, pero distintos formatos

- **Repo**: cross-repo
- **Capa**: integration
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: dobackv2 `POST /api/training/admin/upload` (uploadController.ts, 315 LOC) procesa CSV/TXT/BIN GPS/ESTABILIDAD/ROTATIVO. Flask `/uploads/` blueprint (55 líneas, ADMIN-only). iOS NO hace upload (es read-only). Web kiosko de dobackv2 sí. Ambos backends mantienen tabla de upload logs (Flask `AttemptUploadLog`, dobackv2 `TrainingUploadLog` con `@@unique([sessionId, fileHash])`).
- **Claim**: hay dos puntos de ingesta paralelos con dedupe en dobackv2 (sessionId+fileHash) **ausente** en Flask. Subir el mismo archivo dos veces a Flask genera dos `AttemptUploadLog` con eventos duplicados.
- **Por qué importa**: integridad del dato. Si el cron Flask reprocesa, los samples se cuentan doble.

### F-B-25 — Eventos asíncronos: dobackv2 tiene WS+BullMQ, Flask declara Celery+SocketIO sin handlers; iOS no escucha nada

- **Repo**: cross-repo
- **Capa**: integration
- **Severidad**: LOW · **Confianza**: alta
- **Evidencia**: dobackv2 (CLAUDE.md raíz) corre 3 WS servers + BullMQ. Flask `app/sockets/` está vacío (inventory training §5). iOS no instancia URLSessionWebSocketTask ni Combine timer — todo es pull.
- **Claim**: no hay real-time desde el iOS. Cualquier flag "actualización en vivo del ranking" es UX sin soporte; el alumno tiene que pull-refresh.
- **Por qué importa**: bajo en demo; alto si se promete "ranking en vivo" en propuesta CMadrid.

### F-B-26 — Flask define `User.role` con 6 valores; Prisma define `TrainingRole` con 3; iOS asume 4

- **Repo**: cross-repo
- **Capa**: contracts
- **Severidad**: MEDIUM · **Confianza**: alta
- **Evidencia**: Flask `UserRole {SUPER_ADMIN, ADMIN, MANAGER, STUDENT, OPERATOR, VIEWER}` (auth.py:9-15). Prisma `TrainingRole {ALUMNO, INSTRUCTOR, ADMIN_TRAINING}` (línea 2372). iOS `UserDTO.swift:11-12` chequea `STUDENT` (`isStudent`) y `["ADMIN", "SUPER_ADMIN", "MANAGER"]` (`isAdminLike`).
- **Claim**: iOS no contempla `OPERATOR` ni `VIEWER` (los considera "no admin, no student"). Si el backend devuelve `VIEWER`, iOS lo trata como "ni una cosa ni la otra" y la UI queda sin tabs visibles.
- **Por qué importa**: aunque CLAUDE.md training dice que solo usan ADMIN/MANAGER/STUDENT, el modelo permite los demás.

### F-B-27 — Flask `Driver` (tabla `conductores`) sin paridad en Prisma `conductores`

- **Repo**: cross-repo
- **Capa**: data
- **Severidad**: LOW · **Confianza**: alta
- **Evidencia**: Flask `auth.py:131` `Driver` con campos `dni, license_type, license_number, license_expiry`. Prisma también tiene `model conductores` (línea 2111) — pero los campos no coinciden columna a columna (Prisma tiene timestamps `createdAt/updatedAt` con default `now()`; Flask los nombra `created_at/updated_at` snake_case).
- **Claim**: si se quiere convergir, hay que renombrar columnas (rompe queries existentes).

---

## Drift schema Flask vs Prisma

| Concepto | Flask (modelo) | Tipo / clave | Prisma (modelo) | Tipo / clave | Divergencia |
|---|---|---|---|---|---|
| **User** | `User` | `email @unique`, `role Enum(6 values)`, `organizationId String? FK Restrict` | `User` | `email @unique`, `role UserRole(6)`, `organizationId String?` | OK base — Flask agrega `managedConvocatorias JSONB`, `studentProfileId String sin FK`. Prisma no los tiene. |
| **Org** | `Organization` | `apiKey @unique`, `formacionHabilitada Boolean` | `Organization` | igual + `apiKeyHash`, `apiKeyPrefix` | Flask carece de `apiKeyHash/apiKeyPrefix` para rotación. |
| **Vehicle** | `Vehicle` | `licensePlate @unique`, `identifier @unique`, `type Enum(10)` | `Vehicle` | igual + `parkId` | Flask sin `parkId`; Prisma sin `Fleet`. |
| **Session/Attempt** | `Attempt` (alias `Session`) | `convocatoriaId, enrollmentId, studentId` + 14 columnas legacy fleet | `Session` | sin `convocatoriaId/enrollment/student` (training-related); `trainingStatus, trainingRouteId, trainingStudentId, trainingInvalidatedById, sessionId` para `TrainingSession` | **Conceptos paralelos pero ortogonales**. Flask hace mezcla, Prisma factoriza en `TrainingSession`. |
| **TrainingSession** | — (no existe) | — | `TrainingSession` | `sessionId @unique`, `status TrainingSessionStatus(5)`, `identityMethod TrainingIdentityMethod`, índices `(org, student)`, `(org, route)`, `(org, status)` | Solo Prisma. |
| **Route** | `Convocatoria.routePrincipal String suelto` | sin tabla | `TrainingRoute` | `@@unique([organizationId, code])`, geometry JSON, kmzFileKey, vehicleId | Solo Prisma; Flask trata como string. |
| **Kiosk** | — (Attempt.kioskCode String) | — | `TrainingKiosk` | `@@unique([organizationId, kioskCode])`, vehicleId Cascade | Solo Prisma. |
| **RfidCard** | `RfidCard` | `uid String` + índice parcial `WHERE active=true AND revokedAt IS NULL` | `TrainingRfidCard` | `uid String @unique` (global) | **Drift de constraint**: Flask permite reasignación tras revocar; Prisma no. |
| **AuditLog** | `TrainingAuditLog` + `AuditLog` legacy | 20 acciones enum | `TrainingAuditLog` | enum `TrainingAuditAction` distinta | Enums no coinciden. |
| **Convocatoria** | `Convocatoria` | unique `(name, organizationId)`, status enum 5 valores | — | — | Solo Flask. |
| **Enrollment** | `Enrollment` | unique `(convocatoriaId, studentId)` | — | — | Solo Flask. |
| **Ranking** | `Ranking` | insert-only, snapshot diario | — | — | Solo Flask. |
| **AttemptEvent** | `AttemptEvent` | severity Enum, confidence Float | — | — | Solo Flask (cliente más cercano: `SessionEvaluation.resultDetail` JSON). |
| **SessionEvaluation** | — | — | `SessionEvaluation` | `rulesSnapshot Json`, `inputSnapshot Json`, `rulesVersion Int`, `evaluatedBy enum(3)` | **Solo Prisma — pieza de titanio**. |
| **TrainingEvaluationRule** | — | — | `TrainingEvaluationRule` | versión persistida, `version, effectiveDate, expiryDate` | Solo Prisma. |
| **TrainingExamConfig** | — | — | `TrainingExamConfig` | unique `(org, routeId)` con `routeId nullable = global` | Solo Prisma (Flask serializa thresholds en `Convocatoria.pesosPorFamilia` JSONB). |
| **AuditRequest** | `AuditRequest` | reason ≥30 chars, status enum 5 | — | — | Solo Flask. |
| **GdprDataExport / GdprForgetRequest** | sí | tablas con status enums | — | — | Solo Flask. |
| **Organization-key indexing** | parcial | `User`, `Convocatoria`, `Enrollment`, `Ranking`, `RfidCard`, `Attempt`, `AttemptEvent` SÍ; `OperationalKey`, `RealtimePosition`, `VehicleConfiguration`, `AuditLog (legacy)` NO | TrainingUser, TrainingRoute, TrainingKiosk, etc. | todos org-scoped + índices `(org, ...)` | Prisma más estricto. |
| **Migraciones** | 1 (solo GDPR + AuditRequest) | rota | 47 totales, 15 training-específicas | series cronológicas | Drift extremo. |

**Conclusión del drift**: Prisma es **superset** del lado kiosko/evaluación versionada; Flask es **superset** del lado oposición competitiva. La intersección es: `User, Organization, Vehicle, RfidCard (uid), TrainingAuditLog (concepto), Session/Attempt (parcial)`.

---

## Punto de verdad recomendado para datos

El dominio "oposición competitiva" (`Convocatoria → Enrollment → Attempt → Ranking → Acta`) vive **únicamente en Flask** y es el que el iOS consume y CMadrid contrata. El dominio "kiosko + evaluación versionada" (`TrainingSession → SessionEvaluation con rulesSnapshot inmutable`) vive **únicamente en dobackv2** y aporta la pieza de titanio para auditabilidad GDPR art. 22 que Flask no tiene. La recomendación operativa es: **mantener Flask como fuente de verdad del dominio competitivo a corto plazo (sprint demo 11/05)** y **portar `SessionEvaluation` + `TrainingEvaluationRule` desde Prisma al modelo Flask** como migración Alembic dedicada antes del cierre de la primera convocatoria real, porque cerrar un acta sin snapshot inmutable de las reglas aplicadas es un riesgo legal mayor que cualquier deuda técnica. El iOS no debe migrarse a `/api/training/*` mientras siga el roadmap CMadrid; si en Fase 2 se decide unificar, el primer paso es generar `/api/v2` en Flask con el shape que dobackv2 ya tiene.

---

*Auditado: 2026-05-01 · auditor cluster B · 27 hallazgos*
