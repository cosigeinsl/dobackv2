# Training Titanium v0 — Blueprint

> Base canónica del producto Training tras el juicio de survivors. Decisión arquitectónica tomada (Flask 3 + iOS); este documento es el plan de obra, no el debate. Fecha: 2026-05-01. Revisión: pre-demo CMadrid 11/05.

---

## 0. Premisas

- **Base canónica:** `cosigein/training` (Flask 3 + Python 3.12 + SQLAlchemy 2 + PostgreSQL 17 + Redis 7). El submódulo `dobackv2/training/*` y `dobackv2/frontend/src/pages/{training,formacion}/*` quedan deprecados con corte 30/06/2026, archivado 31/07/2026.
- **Cliente:** `cosigein/training-ios` (Swift 5 + SwiftUI, iPhone/iPad/Watch). Web Jinja sigue para panel operador (kiosko + manager + admin); no se replica funcionalidad operativa en móvil.
- **Trasplantes obligatorios desde dobackv2/TS** (no negociables, justifican que Flask sea base sin perder GDPR art. 22): (a) `EvaluationRule` versionada + `EvaluationResult.rulesSnapshot/inputSnapshot` inmutables; (b) middleware `g.org_id` poblado server-side desde JWT; (c) Marshmallow/Pydantic schemas obligatorios en POST/PUT (no sólo serialización de salida).
- **Fixes Flask propios pre-demo** (no negociables): RBAC matriz canónica de 4 roles (SUPER_ADMIN/ADMIN/MANAGER/STUDENT), Dockerfile productivo gunicorn-eventlet con healthcheck, eliminación del kiosko mock + `register_user` con role abierto.
- **Lo que NO va en v0:** refactor pages/manager a Vue/React, FleetMind RAG, IA scoring, app Android, Mac Catalyst, visionOS, OAuth corporativo, multi-region. Ver §13.

---

## 1. Dominio

Training v0 abarca dos sub-dominios disjuntos pero co-residentes en la misma BD multi-tenant. Ambos viven en Flask. La separación es lógica (módulos), no física (instancias).

### 1.1 Sub-dominio "Oposición competitiva" (KEEP-FLASK)
Corresponde al producto CMadrid: oposición pública con cierre legal. Ya implementado en Flask, se mantiene tal cual con fixes RBAC/Dockerfile/kiosko.

### 1.2 Sub-dominio "Evaluación versionada" (TRANSPLANT-TS)
Corresponde al motor APTO/SUSPENSO por sesión individual con override trazable y snapshot inmutable de reglas. Vive sólo en TS hoy; se trasplanta a Flask como tablas Alembic dedicadas. Es el invariante GDPR art. 22 estructural que Flask "promete" con strings y no entrega.

### 1.3 Cardinalidades

| Entidad | Padre(s) | Cardinalidad | Notas |
|---|---|---|---|
| Organization | — | root | apiKey unique |
| User | Organization | N:1 | role enum 4-valor; default STUDENT |
| Convocatoria | Organization | N:1 | uq nombre/org |
| Enrollment | Convocatoria + User | N:1 + N:1 | uq 1/student/convocatoria |
| Attempt | Session + User + Convocatoria? | N:1 | nullable convocatoria (fuera de oposición) |
| Ranking | Convocatoria + Attempt | N:1 + 1:1 | insert-only |
| AttemptEvent | Attempt | N:1 | severity/confidence (verificar B F-B-13) |
| AuditRequest | Convocatoria | N:1 | reversa 24h |
| GdprDataExport | User | N:1 | art. 20 |
| GdprForgetRequest | User | N:1 | art. 17 |
| RfidCard | User | N:1 | unique uid parcial (only-active) |
| TrainingAuditLog | Organization + User | N:1 | insert-only |
| EvaluationRule | Organization (+ Route?) | N:1 | versionado, inmutable |
| EvaluationResult | Attempt | 1:1 | inmutable; override = nuevo INSERT |
| EvaluationOverride | EvaluationResult + User | N:1 | razón ≥10 chars |

---

## 2. Modelo de datos canónico

Todas las tablas multi-tenant llevan `organization_id NOT NULL FK Organization ON DELETE RESTRICT` salvo indicación contraria. PK = `id` cuid2 string 24 chars (mantiene estilo Flask actual). Timestamps `created_at`, `updated_at` UTC con `server_default=func.now()`.

### 2.1 Organization (KEEP-FLASK)
| Campo | Tipo | Constraint | Índice |
|---|---|---|---|
| id | str(24) | PK | — |
| name | str(255) | NOT NULL | — |
| api_key | str(64) | NOT NULL UNIQUE | uq_org_apikey |
| settings | jsonb | DEFAULT '{}' | — |
| created_at/updated_at | timestamptz | NOT NULL | — |

### 2.2 OrganizationConfig (KEEP-FLASK)
1:1 con Organization. Cascade DELETE.

### 2.3 User (KEEP-FLASK con cambio enum + default)
| Campo | Tipo | Constraint | Índice |
|---|---|---|---|
| id | str(24) | PK | — |
| organization_id | str(24) | FK NOT NULL | ix_user_org |
| email | str(255) | NOT NULL UNIQUE | uq_user_email_global |
| password_hash | str(255) | NOT NULL | — |
| role | enum(SUPER_ADMIN, ADMIN, MANAGER, STUDENT) | NOT NULL, **sin default** (forzar elección) | ix_user_role |
| name | str(255) | NOT NULL | — |
| student_profile_id | str(24) | FK StudentProfile NULLABLE | ix_user_student |
| active | bool | DEFAULT true | — |
| last_login_at | timestamptz | NULL | — |

Cambios: eliminar OPERATOR/VIEWER del enum (TR-12). Eliminar default VIEWER (TR-S-3 conexo). `register_user(role=...)` lee SOLO de payload validado por schema admin-only.

### 2.4 Convocatoria (KEEP-FLASK)
Mantener tal cual. `closure_initiated_by`, `closure_confirmed_by` FK User nullables. `final_ranking_snapshot` JSONB. uq compuesta (organization_id, name).

### 2.5 Enrollment (KEEP-FLASK)
uq compuesta (convocatoria_id, student_id). onDelete RESTRICT.

### 2.6 Session (KEEP-FLASK)
Recorridos. organizationId, vehicleId, sessionId. Mantener.

### 2.7 Attempt (KEEP-FLASK con limpieza)
| Campo | Tipo | Notas |
|---|---|---|
| id, organization_id, attempt_id | — | PK + multi-tenant |
| session_id | FK Session | RESTRICT |
| student_id | FK User | **ON DELETE RESTRICT** (no SET NULL: rompía Ranking insert-only — TR-S-2) |
| uploader_id | FK User | RESTRICT |
| convocatoria_id | FK Convocatoria NULLABLE | — |
| score | numeric(6,2) | — |
| criteria_version_pinned | str(40) | DEPRECATED — reemplazar por FK a EvaluationRule.id |
| evaluation_result_id | FK EvaluationResult NULLABLE | NUEVO — cuando aplique evaluación versionada |

Limpieza: eliminar 14 columnas legacy fleet (TR-S-2). Migración con backup y plan de rollback.

### 2.8 Ranking (KEEP-FLASK)
Insert-only. ix (convocatoria_id, snapshot_at). FK CASCADE desde Convocatoria. Mantener trigger `BEFORE UPDATE/DELETE RAISE EXCEPTION`.

### 2.9 AttemptEvent (KEEP-FLASK)
Verificar inversión severity/confidence con iOS antes de portar (TR-S-5) — `[VERIFICAR-PRE-IMPL]`.

### 2.10 TrainingAuditLog (KEEP-FLASK)
Insert-only. ix action+ts, resource. Cubrir todos los TrainingAuditAction.

### 2.11 RfidCard (KEEP-FLASK)
Unique parcial (uid) WHERE active = true. Permite re-emisión post-revoke (caso CMadrid). Q-5 resuelto.

### 2.12 GdprDataExport, GdprForgetRequest, AuditRequest (KEEP-FLASK)
Mantener. Cubrir con tests.

### 2.13 EvaluationRule (TRANSPLANT-TS, NUEVO en Flask)
| Campo | Tipo | Constraint |
|---|---|---|
| id | str(24) | PK |
| organization_id | FK NOT NULL | RESTRICT |
| route_id | FK Route NULLABLE | NULLABLE = config global org |
| version | int | NOT NULL |
| effective_date | timestamptz | NOT NULL |
| expiry_date | timestamptz | NULLABLE |
| deprecated | bool | DEFAULT false |
| max_stability_leve | int | NOT NULL |
| max_stability_moderada | int | NOT NULL |
| max_stability_grave | int | NOT NULL |
| max_speed_leve_seconds | int | NOT NULL |
| max_speed_moderada_seconds | int | NOT NULL |
| max_speed_grave_seconds | int | NOT NULL |
| created_by | FK User | NOT NULL |
| created_at | timestamptz | NOT NULL |

uq (organization_id, route_id, version). **Inmutable**: cualquier cambio = nuevo INSERT con version+1, nunca UPDATE de campos de regla. Trigger DB que rechaza UPDATE de campos numéricos.

### 2.14 EvaluationResult (TRANSPLANT-TS, NUEVO en Flask)
| Campo | Tipo | Constraint |
|---|---|---|
| id | str(24) | PK |
| organization_id | FK NOT NULL | RESTRICT |
| attempt_id | FK Attempt | NOT NULL |
| evaluated_at | timestamptz | NOT NULL |
| rule_id | FK EvaluationRule | NOT NULL |
| rules_snapshot | jsonb | **NOT NULL CHECK (rules_snapshot != '{}'::jsonb)** |
| input_snapshot | jsonb | **NOT NULL CHECK (input_snapshot != '{}'::jsonb)** |
| result | enum(APTO, SUSPENSO, PENDING) | NOT NULL |
| result_detail | jsonb | DEFAULT '{}' |
| evaluated_by | enum(AUTOMATIC, MANUAL_OVERRIDE, BACKFILL) | NOT NULL |
| supersedes_id | FK EvaluationResult NULLABLE | self |

ix (attempt_id, evaluated_at DESC). El "vigente" = `WHERE supersedes_id IS NULL OR id NOT IN (SELECT supersedes_id ...)`. Inmutable a UPDATE: trigger DB.

### 2.15 EvaluationOverride (NUEVO)
| Campo | Tipo |
|---|---|
| id, organization_id | PK + multi-tenant |
| evaluation_result_id | FK NOT NULL (= el nuevo, no el reemplazado) |
| overridden_by | FK User NOT NULL |
| reason | str(500) NOT NULL CHECK (length(reason) >= 10) |
| created_at | timestamptz NOT NULL |

### 2.16 UploadIngestion (NUEVO, formaliza scaffolding actual)
| Campo | Tipo |
|---|---|
| id, organization_id | PK + multi-tenant |
| sha256 | str(64) NOT NULL |
| filename | str(255) |
| size_bytes | bigint |
| mime_detected | str(64) |
| status | enum(RECEIVED, NORMALIZED, SCORED, PERSISTED, FAILED) |
| retries | int DEFAULT 0 |
| last_error | text NULL |

uq (organization_id, sha256) — idempotencia.

### 2.17 Migraciones Alembic NUEVAS

1. `001_baseline_from_create_all` — baseline Alembic generado a partir del estado actual de `db.create_all()`. Congela `setup_db.py` a sólo dev seed (Q-6).
2. `002_user_role_enum_4values` — drop OPERATOR/VIEWER, agregar SUPER_ADMIN, default removido. Data migration: VIEWER→STUDENT, OPERATOR→MANAGER (verificar count cero antes).
3. `003_attempt_clean_legacy_fleet_cols` — drop 14 columnas fleet legacy. Backup previo en `attempt_legacy_backup_20260515`.
4. `004_attempt_student_id_restrict` — change ON DELETE de SET NULL a RESTRICT.
5. `005_evaluation_rule_table` — crear tabla + trigger de inmutabilidad.
6. `006_evaluation_result_table` — crear tabla + CHECK no-empty + trigger.
7. `007_evaluation_override_table` — crear tabla + CHECK reason length.
8. `008_attempt_evaluation_result_fk` — Attempt.evaluation_result_id + Attempt.criteria_version_pinned drop.
9. `009_upload_ingestion_table` — formaliza idempotencia upload.
10. `010_audit_log_actions_extend` — agrega EVALUATION_CREATED, EVALUATION_OVERRIDDEN, RULE_VERSIONED al enum TrainingAuditAction.
11. `011_rfid_uid_partial_unique` — confirmar índice parcial (existe; verificar) `[VERIFICAR-PRE-IMPL]`.
12. `012_user_password_hash_argon2` — cambiar default de hashing a Argon2id (TR-S-16); compat de verify mantiene pbkdf2/scrypt para usuarios existentes hasta primer login.

---

## 3. Contratos API `/api/v1/*`

Todas las respuestas mutantes con error envelope unificado (§3.4). Todas las requests POST/PUT con schema Marshmallow/Pydantic obligatorio. JWT_TOKEN_LOCATION = ["cookies","headers"] (mantiene compat web + iOS).

### 3.1 PUBLIC (sin auth)

| Método | Path | Req schema | Resp codes | Estado |
|---|---|---|---|---|
| GET | `/api/v1/health` | — | 200 | PORTADO |
| POST | `/api/v1/auth/login` | LoginSchema {email, password} | 200/401/422/429 | PARCHEADO (rate-limit) |
| POST | `/api/v1/auth/refresh` | RefreshSchema {refresh_token?} (cookies o body) | 200/401 | PARCHEADO (rotación + denylist) |
| POST | `/api/v1/auth/logout` | — | 204 | NUEVO (server-side denylist, TR-S-10) |
| POST | `/api/v1/auth/password-reset/request` | EmailSchema | 202 | NUEVO |
| POST | `/api/v1/auth/password-reset/confirm` | TokenPasswordSchema | 200/422 | NUEVO |

**Eliminado:** `POST /auth/register` con role-from-body. La creación de usuarios va por `/api/v1/admin/users` con auth ADMIN.

### 3.2 ALUMNO / STUDENT (JWT, role=STUDENT)

| Método | Path | Req schema | Resp codes | Estado |
|---|---|---|---|---|
| GET | `/api/v1/me` | — | 200 | PORTADO |
| GET | `/api/v1/me/convocatorias` | — | 200 | PORTADO |
| GET | `/api/v1/me/convocatorias/{id}/standing` | — | 200/404 | PORTADO |
| GET | `/api/v1/me/attempts` | ?limit&cursor | 200 | NUEVO |
| GET | `/api/v1/me/attempts/{id}` | — | 200/403/404 | PORTADO (gate cross-org) |
| GET | `/api/v1/me/attempts/{id}/evaluation` | — | 200/404 | NUEVO |
| POST | `/api/v1/me/gdpr/export` | — | 202 | PORTADO |
| POST | `/api/v1/me/gdpr/forget` | ConfirmSchema | 202 | PORTADO |

### 3.3 INSTRUCTOR / MANAGER (JWT, role∈{MANAGER, ADMIN, SUPER_ADMIN})

| Método | Path | Req schema | Resp codes | Estado |
|---|---|---|---|---|
| GET | `/api/v1/convocatorias` | ?status | 200 | PORTADO |
| GET | `/api/v1/convocatorias/{id}` | — | 200/404 | PORTADO |
| GET | `/api/v1/convocatorias/{id}/ranking` | ?at_snapshot | 200 | PORTADO |
| GET | `/api/v1/sessions` | ?student&from&to | 200 | PORTADO |
| GET | `/api/v1/sessions/{id}` | — | 200/404 | PORTADO |
| GET | `/api/v1/sessions/{id}/events` | — | 200 | PORTADO |
| GET | `/api/v1/sessions/{id}/gps-track` | — | 200 | PORTADO |
| GET | `/api/v1/students` | ?q&active | 200 | PORTADO |
| GET | `/api/v1/students/{id}` | — | 200/404 | PORTADO |
| GET | `/api/v1/attempts/{id}` | — | 200 | PORTADO |
| POST | `/api/v1/attempts/{id}/evaluation` | EvaluateAttemptSchema {force_reevaluate?} | 200/422 | NUEVO |
| POST | `/api/v1/attempts/{id}/evaluation/override` | OverrideSchema {result, reason min=10 max=500} | 200/422 | NUEVO |
| POST | `/api/v1/sessions/{id}/invalidate` | InvalidateSchema {reason} | 200 | PORTADO |
| GET | `/api/v1/audit-log` | ?action&from&to&actor | 200 | PORTADO |

### 3.4 ADMIN (JWT, role∈{ADMIN, SUPER_ADMIN})

| Método | Path | Req schema | Resp codes | Estado |
|---|---|---|---|---|
| POST | `/api/v1/admin/users` | CreateUserSchema | 201/422 | PARCHEADO (era /auth/register abierto) |
| PUT | `/api/v1/admin/users/{id}` | UpdateUserSchema | 200/422 | PORTADO |
| DELETE | `/api/v1/admin/users/{id}` | — | 204 | PORTADO |
| POST | `/api/v1/admin/convocatorias` | CreateConvocatoriaSchema | 201 | PORTADO |
| PUT | `/api/v1/admin/convocatorias/{id}` | UpdateConvocatoriaSchema | 200 | PORTADO |
| POST | `/api/v1/admin/convocatorias/{id}/closure/initiate` | — | 200 | PORTADO |
| POST | `/api/v1/admin/convocatorias/{id}/closure/confirm` | — | 200 | PORTADO (doble admin) |
| POST | `/api/v1/admin/convocatorias/{id}/closure/revert` | RevertSchema {reason} | 200 | PORTADO (24h) |
| POST | `/api/v1/admin/uploads` | multipart + sha256 idempotency-key | 201/409 (dup) | PARCHEADO |
| GET | `/api/v1/admin/uploads/{id}` | — | 200 | PORTADO |
| POST | `/api/v1/admin/uploads/{id}/reprocess` | — | 202 | NUEVO |
| GET | `/api/v1/admin/evaluation-rules` | ?route_id | 200 | NUEVO |
| POST | `/api/v1/admin/evaluation-rules` | CreateRuleSchema | 201 | NUEVO |
| GET | `/api/v1/admin/evaluation-rules/{id}` | — | 200 | NUEVO |
| POST | `/api/v1/admin/rfid` | AssignRfidSchema | 201 | PORTADO |
| DELETE | `/api/v1/admin/rfid/{id}` | — | 204 (revoke) | PORTADO |
| GET | `/api/v1/admin/audit-requests` | — | 200 | PORTADO |
| POST | `/api/v1/admin/audit-requests/{id}/resolve` | ResolveSchema | 200 | PORTADO |

### 3.5 SUPER_ADMIN (JWT, role=SUPER_ADMIN)

| Método | Path | Req schema | Resp codes | Estado |
|---|---|---|---|---|
| GET | `/api/v1/super/organizations` | — | 200 | NUEVO |
| POST | `/api/v1/super/organizations` | CreateOrgSchema | 201 | NUEVO |
| GET | `/api/v1/super/metrics` | — | 200 | NUEVO |

### 3.6 ELIMINADOS

- `POST /auth/register` (role-from-body) — reemplazado por `/admin/users`.
- `GET /kiosko/*` (Flask kiosko mock con datos hardcodeados de Carlos Rodríguez et al.) — eliminados; el kiosko real va detrás de `@require_role([OPERATOR_KIOSK])` o se elimina entero hasta Fase 2.
- `POST /api/training/auth/dev-login` — hard-disabled fuera de DEBUG (sólo en TS submodule, deprecado).

### 3.7 Error envelope unificado

```json
{
  "error": {
    "code": "VALIDATION_FAILED",
    "message": "El campo 'reason' debe tener al menos 10 caracteres.",
    "details": {
      "field": "reason",
      "min_length": 10,
      "received": 4
    },
    "trace_id": "01H8M3..."
  }
}
```

`code` es enum estable (snake-upper). HTTP status acompaña (400/401/403/404/409/422/429/500). `trace_id` correla con Loguru/Sentry. iOS `APIErrorBody` ya tolera la shape (Inv. iOS §3 APIError.swift).

---

## 4. Auth + RBAC

### 4.1 Matriz de roles 4×N

Permisos (R=read, W=write, X=execute action). Cross-org: nunca, ni para SUPER_ADMIN sin pasar por `/super/*`.

| Recurso | SUPER_ADMIN | ADMIN | MANAGER | STUDENT |
|---|---|---|---|---|
| /super/* | RWX | — | — | — |
| /admin/users | RWX (any org) | RWX (own org) | — | — |
| /admin/convocatorias | RWX | RWX | R | — |
| /admin/closure | X | X (1 de 2) | — | — |
| /admin/uploads | RW | RW | — | — |
| /admin/evaluation-rules | RW | RW | R | — |
| /admin/rfid | RW | RW | — | — |
| /admin/audit-requests | RWX | RWX | R | — |
| /convocatorias | R | R | R | — |
| /convocatorias/{id}/ranking | R | R | R | — (sólo /me/standing) |
| /sessions, /sessions/{id} | R | R | R | — |
| /students, /students/{id} | R | R | R (own org) | — |
| /attempts/{id} | R | R | R | R (own only) |
| /attempts/{id}/evaluation | RX | RX | RX | R (own only) |
| /attempts/{id}/evaluation/override | X | X | X | — |
| /me/* | — (usa propio token) | — | — | RW (self) |
| /audit-log | R | R | R | — |
| /auth/logout | X (self) | X | X | X |

### 4.2 JWT

- **Access token:** 30 min TTL, claims `{sub, org_id, role, jti, iat, exp}`. Firmado HS256 (secret rotable por KID — TR-S-13 deferred a Fase 2).
- **Refresh token:** 7 días TTL, claims `{sub, jti, iat, exp, type:"refresh"}`. **Rotación obligatoria**: cada `/auth/refresh` invalida el jti previo y emite uno nuevo. Reuso detectado = revocar familia entera + audit log + alertar.
- **Denylist Redis:** clave `jwt:denylist:{jti}`, TTL = TTL del token. `/auth/logout` añade jti del access + invalida familia refresh. `before_request` consulta denylist para todo `@jwt_required`.
- **Familia refresh:** clave `jwt:refresh:family:{user_id}` SET de jtis vivos. Reset al login fresco.

### 4.3 Middleware `g.org_id` (TRANSPLANT-TS)

```python
# app/middleware/org.py
@app.before_request
def populate_org_context():
    if not _needs_auth(request.endpoint): return
    verify_jwt_in_request()
    claims = get_jwt()
    g.org_id = claims["org_id"]
    g.user_id = claims["sub"]
    g.role = claims["role"]

# Uso prohibido en handlers: request.json.get("organization_id") fuera de /super/*
# Guardrail CI: ruff custom rule + grep en pre-commit.
```

Violación (lectura de organization_id de body/query): log estructurado nivel ERROR + métrica Prometheus `tenancy_violation_total`. Ver §11 KPI.

### 4.4 Dev-login

`/api/v1/auth/dev-login` (si llega a existir) y cualquier shortcut de bypass: hard-disabled fuera de `FLASK_ENV in {development, testing}`. Comprobación al cargar el blueprint, no al servir el request:

```python
if app.config["ENV"] not in {"development","testing"}:
    # No registrar el endpoint en absoluto.
    pass
else:
    bp.add_url_rule("/auth/dev-login", view_func=dev_login)
```

### 4.5 Política Keychain iOS

- `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` (no `AfterFirstUnlock`, no sincronizado iCloud — TR-8b).
- `kSecAttrSynchronizable = false` explícito.
- Biometría LAContext requerida para acceder a `refresh_token` post-restoreFromKeychain — fail-closed: si biometría falla 2 veces, logout local.
- TokenStore.swift: agregar atributo `kSecAttrAccessControl` con `SecAccessControlCreateWithFlags(... .userPresence ...)`.
- Cablear `APIClient.refresh()` desde interceptor 401 en `AuthSession` (TR-8a): un solo retry, si refresh devuelve 401 → logout duro.

---

## 5. Reglas de evaluación

### 5.1 Schema EvaluationRule (versionado, inmutable)

Visto en §2.13. Reglas:

- `version` monotónica creciente por `(organization_id, route_id)`.
- INSERT crea nueva versión; UPDATE de campos numéricos rechazado por trigger `evaluation_rule_immutable_check`.
- `deprecated=true` permite UPDATE sólo de ese campo (soft-delete para no romper FK).
- `effective_date` no puede solapar otra versión activa misma `(org, route)` salvo que la previa tenga `expiry_date` poblado.

### 5.2 Schema EvaluationResult (snapshot inmutable)

Visto en §2.14. Reglas:

- `rules_snapshot` = JSON literal con TODOS los thresholds vigentes al momento (copia, no FK soft).
- `input_snapshot` = JSON literal con datos de entrada deterministas (eventos contados, segundos por familia).
- CHECK constraints DB: `rules_snapshot != '{}'` y `input_snapshot != '{}'` — rechaza el bug F-D-04 al nivel de schema.
- Trigger `evaluation_result_immutable_check`: rechaza UPDATE de cualquier campo distinto a `supersedes_id`.

### 5.3 Pseudocódigo flujo `evaluate_session`

```python
def evaluate_session(session_id: str, *, force: bool = False) -> EvaluationResult:
    with db.session.begin():  # transacción única, atómica
        attempt = Attempt.query.filter_by(session_id=session_id, organization_id=g.org_id).one()
        if attempt.evaluation_result_id and not force:
            return EvaluationResult.query.get(attempt.evaluation_result_id)
        rule = EvaluationRule.active_for(org_id=g.org_id, route_id=attempt.route_id, at=utcnow())
        if rule is None:
            raise NoActiveRuleError(org_id=g.org_id, route_id=attempt.route_id)
        # 1. Snapshot vivo de la regla (copia literal, no FK)
        rules_snapshot = rule.to_snapshot_dict()  # {version, max_stab_*, max_speed_*}
        # 2. Snapshot vivo de los inputs (cuenta de eventos por severidad, segundos por familia)
        input_snapshot = compute_input_signals(attempt)
        # 3. Decisión determinista
        result = decide_apto_suspenso(rules_snapshot, input_snapshot)
        # 4. Persistencia atómica con CHECK no-empty
        previous = EvaluationResult.query.filter_by(attempt_id=attempt.id).order_by(EvaluationResult.evaluated_at.desc()).first()
        new_eval = EvaluationResult(
            organization_id=g.org_id,
            attempt_id=attempt.id,
            evaluated_at=utcnow(),
            rule_id=rule.id,
            rules_snapshot=rules_snapshot,
            input_snapshot=input_snapshot,
            result=result.outcome,
            result_detail=result.detail,
            evaluated_by=EvaluationSource.AUTOMATIC,
            supersedes_id=previous.id if previous else None,
        )
        db.session.add(new_eval)
        db.session.flush()
        attempt.evaluation_result_id = new_eval.id
        TrainingAuditLog.log(action="EVALUATION_CREATED", resource=new_eval.id, actor=g.user_id)
        return new_eval
```

### 5.4 Override manual

Cierra la regresión silenciosa de TR-4 (bug F-D-04 del survivors: el override TS dejaba `rules_snapshot:{}, input_snapshot:{}, rules_version:0`):

```python
def override_evaluation(attempt_id: str, *, new_result: EvaluationResultEnum, reason: str) -> EvaluationResult:
    if len(reason) < 10:
        raise ValidationError("reason min length 10")
    with db.session.begin():
        current = _current_evaluation_for(attempt_id)
        if current is None:
            raise NoEvaluationToOverride()
        # COPIA snapshots vivos (no vacíos)
        new_eval = EvaluationResult(
            organization_id=g.org_id,
            attempt_id=current.attempt_id,
            evaluated_at=utcnow(),
            rule_id=current.rule_id,
            rules_snapshot=current.rules_snapshot,   # << preservado, no {}
            input_snapshot=current.input_snapshot,   # << preservado, no {}
            result=new_result,
            result_detail={"manual_override": True, "previous_id": current.id},
            evaluated_by=EvaluationSource.MANUAL_OVERRIDE,
            supersedes_id=current.id,
        )
        db.session.add(new_eval)
        db.session.flush()
        db.session.add(EvaluationOverride(
            organization_id=g.org_id,
            evaluation_result_id=new_eval.id,
            overridden_by=g.user_id,
            reason=reason,
        ))
        TrainingAuditLog.log(action="EVALUATION_OVERRIDDEN", resource=new_eval.id, actor=g.user_id, metadata={"reason": reason, "previous": current.id})
        return new_eval
```

Tests obligatorios: §10.

---

## 6. Ingesta + procesamiento del kiosko

### 6.1 Validación de upload

| Check | Política |
|---|---|
| Magic bytes | Whitelist {csv, txt, bin}. python-magic verifica vs claim del header `Content-Type`. Mismatch → 415. |
| Tamaño | max 50 MB por archivo (configurable por org). Streamed, no full-load en RAM. |
| sha256 | Calculado server-side en streaming. Idempotency: si `(org, sha256)` ya existe en `UploadIngestion`, devolver 409 con `Location: /uploads/{existing_id}`. |
| Mime detected | Persistido en `UploadIngestion.mime_detected`. |
| Filename sanitize | `secure_filename` + length max 255. |

### 6.2 Pipeline

```
ingest (sync) → enqueue Celery → normalize (worker:interactive) → score (worker:interactive) → persist (atomic) → evaluate_session() → ranking_snapshot (worker:reprocess, batch)
```

- **ingest**: HTTP handler valida + persiste en S3/MinIO + INSERT `UploadIngestion(status=RECEIVED)` + emite evento Celery.
- **normalize**: parsea CSV/TXT/BIN a `AttemptEvent` rows. Status → NORMALIZED.
- **score**: corre `app/services/pipeline/scorer.py` (que ya existe parcialmente). Status → SCORED.
- **persist**: INSERT Attempt + AttemptEvent + Session si nueva. Status → PERSISTED.
- **evaluate_session**: corre §5.3 en transacción separada.

### 6.3 Workers Celery

| Cola | Concurrency | Uso | Prefetch |
|---|---|---|---|
| `interactive` | 4 | upload-driven (ingest→persist) | 1 |
| `reprocess` | 2 | manual `/uploads/{id}/reprocess` + ranking_worker batch | 4 |
| `gdpr` | 1 | export/forget (lento, audit-sensible) | 1 |

**APScheduler in-process eliminado** (TR-S-23). Beat: `celery_worker.py beat -l info` con schedule en `app/workers/beat_schedule.py`. Tareas programadas: `daily_ranking_snapshot` (00:05 UTC), `gdpr_export_cleanup` (semanal).

### 6.4 Política de reintentos

- Exponencial: 30s, 2min, 8min.
- Max attempts = 3.
- Tras 3 fallos: `UploadIngestion.status=FAILED`, `last_error` poblado, evento Sentry, audit log `UPLOAD_FAILED`.
- Reintento manual disponible vía `POST /admin/uploads/{id}/reprocess` (rebobina a status=RECEIVED, retries=0).

---

## 7. Frontend

**Decisión:** Jinja Flask SSR se mantiene como **único panel operador** (kiosko + manager + admin + super_admin). iOS = única superficie alumno. No se reescribe a Vue/React en v0.

### 7.1 Eliminaciones obligatorias

- `dobackv2/frontend/src/pages/training/*` (30 páginas) — eliminadas físicamente al 30/06/2026.
- `dobackv2/frontend/src/pages/formacion/*` — eliminadas al mismo plazo.
- `dobackv2/frontend/src/contexts/TrainingAuthContext.tsx` — eliminado.
- `frontend/src/config/api.ts::TRAINING_ENDPOINTS` — eliminado.
- Flask `app/blueprints/kiosko/routes.py` mock data hardcoded (`CONVOCATORIAS = [...]`, `CANDIDATOS = [...]`, ~280 LOC) — eliminado.

### 7.2 Sidebar con visibilidad por rol

`base.html` actualmente sin gating (TR-12 / RBAC roto). Fix:

```jinja
{% set role = current_user.role.value if current_user.is_authenticated else None %}
<nav class="sidebar">
  {% if role == "STUDENT" %}
    {# ningún ítem; STUDENT no entra al panel web, va por iOS #}
  {% endif %}
  {% if role in ["MANAGER","ADMIN","SUPER_ADMIN"] %}
    <a href="{{ url_for('manager.dashboard') }}">Panel</a>
    <a href="{{ url_for('manager.ranking') }}">Ranking</a>
    <a href="{{ url_for('sessions.list') }}">Sesiones</a>
    <a href="{{ url_for('students.list') }}">Alumnos</a>
  {% endif %}
  {% if role in ["ADMIN","SUPER_ADMIN"] %}
    <a href="{{ url_for('admin.users') }}">Usuarios</a>
    <a href="{{ url_for('admin.convocatorias') }}">Convocatorias</a>
    <a href="{{ url_for('admin.evaluation_rules') }}">Reglas</a>
    <a href="{{ url_for('admin.uploads') }}">Uploads</a>
  {% endif %}
  {% if role == "SUPER_ADMIN" %}
    <a href="{{ url_for('super.organizations') }}">Organizaciones</a>
  {% endif %}
</nav>
```

Cierra el bug de "Manager ve admin items" (RBAC-FIX-PLAN). Test Playwright obligatorio (§10).

### 7.3 Templates a sobrevivir

36 archivos `.html` actuales: mantener `base.html`, `auth/`, `manager/`, `admin/`, `errors/`, `macros/`. Eliminar `kiosko/` mock; `alumno_portal/` se evalúa: si STUDENT no entra al web, los templates de alumno se eliminan (8-10 templates) — ahorra superficie.

---

## 8. Infra + deploy

### 8.1 Dockerfile productivo (NUEVO)

```dockerfile
# /Dockerfile (training repo)
FROM python:3.12-slim AS builder
WORKDIR /build
COPY requirements.txt .
RUN pip install --user --no-cache-dir -r requirements.txt

FROM python:3.12-slim
RUN groupadd -r app && useradd -r -g app -u 1001 app
RUN apt-get update && apt-get install -y --no-install-recommends \
    libpq5 libgeos-c1v5 libpangoft2-1.0-0 curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=builder /root/.local /home/app/.local
COPY --chown=app:app . .
USER app
ENV PATH=/home/app/.local/bin:$PATH \
    PYTHONUNBUFFERED=1 \
    FLASK_ENV=production
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://localhost:8000/api/v1/health || exit 1
CMD ["gunicorn", "--worker-class", "eventlet", "-w", "4", "-b", "0.0.0.0:8000", \
     "--access-logfile", "-", "--error-logfile", "-", \
     "--max-requests", "1000", "--max-requests-jitter", "100", \
     "wsgi:app"]
```

### 8.2 docker-compose.prod.yml (NUEVO)

```yaml
services:
  app: { image: training:${VERSION}, depends_on: [db, redis], env_file: .env.prod, restart: unless-stopped }
  celery_worker: { image: training:${VERSION}, command: celery -A celery_worker worker -Q interactive,reprocess,gdpr -l info, depends_on: [redis, db] }
  celery_beat: { image: training:${VERSION}, command: celery -A celery_worker beat -l info, depends_on: [redis] }
  db: { image: postgis/postgis:17-3.5, volumes: [pgdata:/var/lib/postgresql/data] }
  redis: { image: redis:7-alpine, command: redis-server --appendonly yes }
  nginx: { image: nginx:1.27-alpine, depends_on: [app], ports: ["443:443","80:80"] }
volumes: { pgdata: {} }
```

### 8.3 Observabilidad

- **Logs:** Loguru con sink JSON estructurado a stdout. Campos: `ts, level, msg, trace_id, org_id, user_id, route, status`.
- **Sentry:** DSN obligatorio en `.env.prod` (TR-S-14). `before_send` redacta `password`, `refresh_token`, `email` (PII).
- **Prometheus:** `prometheus-flask-exporter` ya en stack. Endpoint `/metrics` gateado por IP allowlist Nginx. Métricas custom: `auth_login_total{result}`, `tenancy_violation_total`, `evaluation_created_total`, `upload_processed_total{status}`.

### 8.4 CI/CD

GitHub Actions `.github/workflows/ci.yml`:
- Job `test`: pytest --cov, fail si coverage < target §10.
- Job `lint`: ruff + black --check + mypy `app/`.
- Job `security`: bandit `app/`, pip-audit, npm audit (en repo dobackv2 deprecado, solo informativo).
- Job `migrations`: `flask db upgrade` contra DB temporal + `flask db check` (no drift).
- Job `docker`: build + push solo en tag `v*.*.*`.
- **Branch protection** `main`: 1 review obligatoria + 2 si toca `migrations/`, `app/middleware/`, `app/utils/decorators.py`, `Dockerfile`, `.github/workflows/`. Squash merge. CI verde no opcional.

---

## 9. Estrategia de migración (kill-switch)

Hoy = 2026-05-01. Demo CMadrid = 2026-05-11.

| Periodo | Hito | Owner | Criterio salida |
|---|---|---|---|
| **Sem 1: 05-12 May** | Demo CMadrid 11/05 con scope reducido comunicado por Antonio. Pre-demo: RBAC matriz 4 roles aplicada, Dockerfile productivo en uso, kiosko mock eliminado, `register_user` cerrado. | Antonio + equipo Flask | Demo ejecutada sin caída de Flask dev server; sin "Carlos Rodríguez" mock visible. |
| **Sem 2: 13-19 May** | Migraciones Alembic 001-004 (baseline + role enum + attempt cleanup). Dual-test contra BD prod copy. | Jesús | `flask db upgrade` reproducible; tests verdes. |
| **Sem 3: 20-26 May** | Migraciones 005-008 (EvaluationRule + EvaluationResult + EvaluationOverride + Attempt FK). Schemas Marshmallow en todos los POST/PUT. | Jesús + reviewer Antonio | Todos los handlers aceptan body sólo via schema; `g.org_id` middleware en producción. |
| **Sem 4: 27-31 May** | Migraciones 009-012. Refresh rotation + denylist Redis. iOS: cablear refresh + Keychain ThisDeviceOnly + Config.xcconfig. | Antonio (iOS) + Jesús | Tests §10 pasan; iOS RELEASE build apunta a dominio real. |
| **Mes 2: Junio** | Dual-write opcional: cualquier `dobackv2/training` API que aún se use redirige 301 a `/api/v1/*`. Monitor de divergencia (Prometheus). Comparador de outputs. | Antonio + DevOps | Tráfico residual a `dobackv2/training/*` < 1%. |
| **2026-06-30 — corte** | `dobackv2/training/*` queda 410 Gone. `frontend/src/pages/{training,formacion}/*` eliminadas físicamente del repo. README actualizado. | Lead técnico | PR de cierre mergeado. |
| **2026-07-31 — archivo** | Tag `dobackv2-training-frozen-v0` en dobackv2. Branch `archive/training-ts-frozen` protegida read-only. Nuevo desarrollo prohibido. | Antonio | Tag publicado. |

Kill-switch técnico: feature flag `TRAINING_TS_LEGACY_ENABLED=false` ya en `.env.prod`; flip a `false` el 30/06.

---

## 10. Tests obligatorios

### 10.1 Coverage targets

- **Flask blueprints**: ≥ 70% en `auth`, `sessions`, `events`, `convocatorias`, `manager`, `admin/users`, `admin/uploads`, `admin/evaluation_rules`. Resto ≥ 50%.
- **Flask services + middleware**: ≥ 80% (`app/middleware/`, `app/utils/decorators.py`, `app/services/pipeline/`, `evaluate_session`).
- **iOS**: ≥ 50% en `Core/API` y `Core/Auth`. Features ≥ 30% (ViewModels mockeables).
- **E2E Playwright**: opcional sobre Jinja, 1 happy-path por rol (4 escenarios). Owner: Joel.

### 10.2 Tests críticos (mínimo)

1. **auth_login_happy** — login válido devuelve access+refresh, ambos firmados, `org_id` presente en claims.
2. **auth_login_rate_limited** — 6° intento mismo email → 429.
3. **rbac_negative_manager_cannot_delete_session** — MANAGER `DELETE /sessions/{id}` → 403.
4. **rbac_negative_student_cannot_list_users** — STUDENT `GET /admin/users` → 403.
5. **rbac_super_admin_only_for_super_routes** — ADMIN `GET /super/organizations` → 403.
6. **cross_org_isolation** — User org-A intenta `GET /sessions/{id de org-B}` → 404 (no 403; no leakea existencia).
7. **evaluation_creates_with_snapshots** — `POST /attempts/{id}/evaluation` → DB `rules_snapshot != {}` y `input_snapshot != {}`.
8. **evaluation_check_constraint_blocks_empty_snapshot** — INSERT directo en DB con snapshot vacío → integrity error.
9. **evaluation_override_preserves_snapshots** — override sobre eval con snapshots no vacíos → nuevo row con MISMOS snapshots, `evaluated_by=MANUAL_OVERRIDE`.
10. **evaluation_override_rejects_short_reason** — reason < 10 chars → 422.
11. **refresh_rotation_invalidates_previous** — usar refresh, recibir nuevo, intentar reusar el viejo → 401 + familia entera revocada.
12. **logout_adds_to_denylist** — logout, intentar usar access token → 401.
13. **multi_tenant_index_present** — `EXPLAIN` de `SELECT * FROM session WHERE organization_id=...` usa `ix_session_organization_id`.
14. **upload_idempotent_sha256** — POST mismo archivo dos veces → 201 + 409 con `Location` al primero.
15. **upload_invalid_magic_bytes_rejected** — subir `.exe` con header CSV → 415.
16. **ranking_snapshot_daily** — Celery beat dispara `daily_ranking_snapshot`; insert-only (UPDATE/DELETE → trigger raise).
17. **gdpr_forget_anonymizes_user** — `POST /me/gdpr/forget` → User anonymizado, Attempt.student_id preservado (RESTRICT, no SET NULL).
18. **iOS auth_session_refresh_on_401** — APIClient 401 → `AuthSession` llama refresh, reintenta una vez, éxito.
19. **iOS keychain_this_device_only** — TokenStore guarda con `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`, no syncronizable.
20. **playwright_sidebar_role_visibility** — login MANAGER → no ve "Usuarios"; login ADMIN → sí ve.

---

## 11. Métricas de éxito ("titanio")

8 KPIs binarios o numéricos. Criterio firme:

| KPI | Criterio | Medición |
|---|---|---|
| **K1 — Survivors críticos cerrados** | 0 hallazgos CRITICAL/HIGH abiertos del archivo `03-survivors.md` al cierre v0. | Tabla en PR de cierre referenciando ID a ID. |
| **K2 — Snapshot inmutable poblado** | 100% de `EvaluationResult` rows en producción tienen `rules_snapshot != '{}'` y `input_snapshot != '{}'`. | Query SQL semanal + alerta Prometheus. |
| **K3 — Tokens válidos post-logout** | 0 tokens válidos tras logout (verificado por test 12). | CI pipeline + audit Redis denylist size > 0 en prod. |
| **K4 — Latencia auth** | p95 `/api/v1/auth/login` < 200 ms (sin rate-limit hit). | Prometheus histogram, ventana 7d. |
| **K5 — Coverage** | Flask ≥ targets §10.1; iOS ≥ 50% Core. | Codecov reportes en PRs. |
| **K6 — Tenancy violations** | 0 lecturas de `organization_id` desde body/query fuera de `/super/*`. Métrica `tenancy_violation_total == 0`. | Guardrail CI (ruff custom + grep) + métrica runtime. |
| **K7 — Dockerfile productivo en uso** | Producción NO corre `python wsgi.py`. `ps aux` muestra `gunicorn --worker-class eventlet`. | Healthcheck + grep en runbook prod. |
| **K8 — Bus factor ≥ 2** | ≥ 2 contributors con commits en `main` en ventana de 30 días. | `git shortlog -sn --since=30d` en CI nightly. |

---

## 12. Riesgos del plan + mitigación

| ID | Riesgo | Probabilidad | Impacto | Mitigación |
|---|---|---|---|---|
| R-1 | **Bus factor 1 (Antonio)**: Antonio único contributor iOS + único viajero a CMadrid 11/05. Si cae, demo + transplantes iOS se detienen. | Media | Alto | Pair-program iOS con Jesús sem 1-2 (Config.xcconfig + refresh interceptor); documentar runbook iOS en `docs/team/runbook-ios.md`. |
| R-2 | **Trasplante de snapshot rompe contrato iOS**: agregar `evaluation_result_id` y endpoints `/me/attempts/{id}/evaluation` puede confundir DTOs iOS. | Baja | Medio | iOS no consume evaluation hoy (verificado vs Inv. iOS §9). Agregar como campo opcional en `AttemptDetailDTO`; tests de decoding tolerantes. |
| R-3 | **Migraciones Alembic rotas**: 1 sola migración hoy; el baseline desde `db.create_all()` puede generar drift al primer apply prod. | Media | Alto | Generar baseline en staging contra dump real de prod; correr `flask db check` en CI; PR review obligatoria 2 firmas en `migrations/`. |
| R-4 | **Demo 11/05 con scope reducido = friction CMadrid**: si Antonio comunica reducción tarde, riesgo comercial. | Media | Alto | Comunicación escrita firmada por Antonio antes del 07/05; backup plan = demo de carcasa con datos seed reales (no mock). |
| R-5 | **Drift entre Flask prod y trasplante en dev (Mes 2)**: durante dual-write puede haber divergencia de outputs entre `/api/training/*` (TS) y `/api/v1/*` (Flask). | Media | Medio | Comparador automatizado en CI nightly; métrica Prometheus `dual_write_divergence_total`; freeze de cambios en TS desde 31/05. |
| R-6 | **Argon2id rollout (migración 012)**: rehash al primer login puede fallar para 2-step verify. | Baja | Bajo | Verify acepta {pbkdf2, scrypt, argon2}; rehash transparente en `auth/login` post-verify; rollback = no rehash, mantener algoritmo previo. |
| R-7 | **Trigger DB de inmutabilidad bloquea hotfix legítimo**: si CMadrid pide corregir un threshold por error de tipeo, el trigger rechaza UPDATE. | Baja | Medio | Procedimiento operativo: nuevo INSERT con version+1 y `deprecated=true` en versión previa. Documentado en `docs/OPERATIONS.md`. |
| R-8 | **Refresh rotation rompe sesiones móviles en transición**: usuarios con app vieja sin interceptor 401 → logout forzado al primer expiry. | Alta | Bajo | Comunicar release notes iOS; bump min version + force-update; window de gracia 14 días con TTL access extendido a 60 min. |

---

## 13. Fuera de alcance v0

- Refactor del panel manager/admin a Vue/React (sigue Jinja SSR).
- FleetMind RAG / IA scoring sobre Training (cero IA en v0; deferred indefinido).
- App Android (decisión D-IOS-001: Apple-only).
- Mac Catalyst, visionOS, Apple Watch features avanzadas (sólo lectura básica de standing en Watch — Fase 2).
- OAuth corporativo (Google/Azure AD) — sólo email+password en v0.
- Multi-region / read replicas.
- WebSocket en tiempo real (`app/sockets/*` queda scaffolding hasta Fase 2).
- TomTom / Valhalla map-matching para Training (no aplica al dominio competitivo CMadrid).
- Kiosko hardware real con tap RFID (existe stub `/kiosko/`, queda detrás de auth o se elimina).
- Rotación de secretos JWT con KID (TR-S-13 deferred).
- Backup strategy formal documentada (TR-S-12) — operativa pero sin runbook firmado en v0.
- Frontend dobackv2 manager para Training (eliminado, no migrado).

---

*Blueprint Titanium v0 · 2026-05-01 · Base: Flask 3 + iOS Swift · Trasplantes TS: 3 piezas · Migraciones Alembic nuevas: 12 · Endpoints `/api/v1/*`: 39 · Roles: 4 · KPIs: 8 · Riesgos: 8 · Corte legacy: 30/06/2026 · Archivo: 31/07/2026.*
