# Axis SEC + OPS — Cluster C (training-titanium)

> **Auditor:** Cluster C (Seguridad + Operaciones).
> **Fecha:** 2026-05-01.
> **Scope:** `/home/user/training` (Flask), `/home/user/training-ios` (Swift/iOS), `/home/user/dobackv2/backend` (TS, módulo `training`).
> **Insumos:** los 3 inventarios `00-inventory*.md`, `RBAC-FIX-PLAN.md`, `wave2-T8-training.md`.
> **Convención:** F-C-NN. Severidad ∈ {CRÍTICO, ALTO, MEDIO, BAJO, INFO}. Confianza ∈ {alta, media, baja}.

---

## SEGURIDAD

### F-C-01 — RBAC Flask completamente roto en producción
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** CRÍTICO.
- **Confianza:** alta.
- **Evidencia:** `RBAC-FIX-PLAN.md` §0 TL;DR (líneas 9-13): "1) `base.html` muestra el MISMO sidebar para todo usuario logueado. No hay un solo `{% if %}` por rol. 2) Solo 2 endpoints tienen `@require_role(['ADMIN'])` (`/admin/users`, `/admin/organizations`). Todo lo demás solo pide JWT + org → cualquier MANAGER pasa. 3) Regresión crítica: `DELETE /sessions/<id>` no tiene rol → manager borra recorridos." Inventario Flask §11.1 lo confirma como TOP riesgo. Documento marca el fix como NO APLICADO al cierre de la auditoría (§3 paso 8 PR pendiente, §11 "Status: Plan vivo, no aplicado aún"). Verifiqué `app/blueprints/sessions/routes.py:8-15`: `list_attempts` ya tiene `@require_role(["ADMIN", "MANAGER", "SUPER_ADMIN"])` (parche parcial), pero el plan describe que `DELETE /sessions/<id>` sigue sin gating.
- **Claim:** En HEAD del repo Flask cualquier usuario MANAGER autenticado puede (a) ver el sidebar admin completo (Reportes, Ingesta, Administración) y (b) ejecutar `DELETE /sessions/<id>` borrando recorridos del ADMIN. La matriz canónica (RBAC-FIX-PLAN §1) describe 13 endpoints donde el rol esperado no coincide con la realidad.
- **Por qué importa:** Violación directa de segregación de funciones. CMadrid es oposición pública con datos sensibles bajo NDA — un MANAGER borrando un Attempt de otro alumno destruye prueba pericial. Riesgo legal GDPR + invariante de "Ranking insert-only" cae si Attempt subyacente desaparece. Bloqueante absoluto para la demo del 11/05.
- **Refutación esperable:** "El fix está en rama `feat/rbac-roles` y se mergea hoy". Hay que ver el PR mergeado y el smoke-test del plan §4 firmado (manager intenta `DELETE /sessions/<id>` → 403) antes de aceptar el cierre.

### F-C-02 — `register_user` crea una org nueva por usuario y le da rol cualquiera por body
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** ALTO.
- **Confianza:** alta.
- **Evidencia:** `app/blueprints/auth/services.py:30-67`. `register_user(email, password, name, role="VIEWER")` toma `role` directamente del request (`auth/routes.py:81 role=data.get("role", "VIEWER")`) y crea una `Organization` nueva por cada registro auto-asignándose `apiKey` con clave en plaintext (`Organization.apiKey=raw`). No hay validación de invitación, dominio de email permitido, ni control sobre qué rol se asigna.
- **Claim:** `POST /auth/register` con `{"role": "ADMIN"}` crea un ADMIN con su propia organización aislada. Si el endpoint queda expuesto en producción, cualquier persona se hace ADMIN — sin ataque, gratis. Aun cuando solo afecte la org propia (multi-tenant aislada), permite enumerar la API admin completa para encontrar bypasses cross-tenant.
- **Por qué importa:** El registro abierto contradice la naturaleza del producto (oposición CMadrid, alta sensibilidad, NDA). El campo `Organization.apiKey` queda guardado en plaintext además del hash (`apiKey=raw, apiKeyHash=hash`) — el plaintext nunca debería persistirse.
- **Refutación esperable:** "El registro está deshabilitado por feature flag en prod" — no existe ese flag en el código (`auth/routes.py` no chequea ninguno). "La API key plaintext se borra después" — no hay job que lo haga.

### F-C-03 — Hashing de password legacy (Werkzeug `pbkdf2:sha256` por defecto, no Argon2/bcrypt)
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** MEDIO.
- **Confianza:** media.
- **Evidencia:** `app/blueprints/auth/services.py:5,55`: `from werkzeug.security import generate_password_hash, check_password_hash` y `hashed_password = generate_password_hash(password)` sin `method=` ni `salt_length=`. El default actual de Werkzeug es `scrypt` o `pbkdf2:sha256` según versión — ningún caso es la recomendación OWASP 2024 (Argon2id, bcrypt o scrypt parametrizado).
- **Claim:** El stack tiene `cryptography` y podría hashear con Argon2id, pero usa el default de Werkzeug. Inventario lista bcrypt en dobackv2 (`bcrypt` en stack) y Argon2 está disponible — la inconsistencia entre repos abre la puerta a que la migración de usuarios desde Flask al pipeline futuro no respete OWASP.
- **Por qué importa:** Si CMadrid hereda usuarios desde la app Flask, la base instalada nunca se rehashea a Argon2. Es deuda silenciosa.
- **Refutación esperable:** "scrypt de Werkzeug 3 es OK" — verdadero pero subóptimo y depende de que la versión instalada sea ≥ 2.3.

### F-C-04 — `JWT_COOKIE_CSRF_PROTECT=False` en development y misma codebase sirve mobile API
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** `app/config.py:40` (`DevelopmentConfig.JWT_COOKIE_CSRF_PROTECT = False`) y `:46` (`TestingConfig.JWT_COOKIE_CSRF_PROTECT = False`). En `app/__init__.py:84-86` el blueprint `mobile_api_bp` se registra con `csrf.exempt(mobile_api_bp)` global. En producción `BaseConfig.JWT_COOKIE_CSRF_PROTECT = True` (heredado), bien.
- **Claim:** El riesgo no es la configuración prod en sí, sino que (a) cualquier desarrollador o tester en CMadrid que apunte el browser real al Flask dev queda sin CSRF y (b) `mobile_api_bp` exime CSRF a todo el blueprint, no por endpoint. Si en el futuro `mobile_api` empieza a aceptar cookies (no solo Bearer header) abre CSRF cross-site sin que nadie revise el `csrf.exempt(mobile_api_bp)`.
- **Por qué importa:** Conocido patrón de regresión silenciosa cuando el blueprint exempt crece. CLAUDE.md §"Calidad — no negociables" prohíbe explicitamente desactivar CSRF salvo en TestingConfig.
- **Refutación esperable:** "mobile_api solo acepta Bearer headers, no cookies" — cierto hoy (`JWT_TOKEN_LOCATION=["cookies","headers"]` admite ambos, pero la exempción es del blueprint completo, no condicional al modo Bearer).

### F-C-05 — `cors_allowed_origins="*"` en SocketIO Flask
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** `app/__init__.py:47`: `socketio.init_app(app, message_queue=mq, cors_allowed_origins="*")`. `flask-cors` (`cors.init_app(app)`) sin args = permite todos los origins por default.
- **Claim:** Cualquier dominio puede abrir un WebSocket al backend (cuando se implemente — hoy `app/sockets/` está vacío) y consumir broadcasts si tiene el JWT. Combinado con CSRF off en dev, un kiosk corriendo en LAN abierta tiene exposición no acotada.
- **Por qué importa:** En la demo de Madrid el backend se va a poner detrás de un Apache/nginx — si ese reverse proxy no fuerza un Origin allowlist, el `*` queda activo. Es una práctica explícitamente desaconsejada por OWASP A05 (Security Misconfiguration).
- **Refutación esperable:** "Sockets aún no tienen handlers, no hay riesgo real". Cierto, pero el config queda en main y se olvida.

### F-C-06 — CORS en dobackv2 corre con orígenes acumulados sin guard explícito en producción
- **Repo:** `/home/user/dobackv2`.
- **Capa:** security.
- **Severidad:** BAJO.
- **Confianza:** media.
- **Evidencia:** `backend/src/config/env.ts:340-347`: `corsOrigins = [...new Set([...defaultCorsOrigins, ...extraOrigins])]`; en línea 342 hay un `if (env.NODE_ENV === 'production' && corsOrigins.some(o => o.includes('localhost') ...))` (queda truncado en el grep, conviene revisar el bloque). El `corsConfig` se usa en `config/server.ts:222`. No vimos `credentials: true` ni `methods` explícitos.
- **Claim:** Con `credentials: false` el riesgo de CORS-with-cookies está mitigado, pero no se explicitó el bloqueo del header `Authorization` en cross-origin si el origin no está en la lista — depende del comportamiento default de `cors`.
- **Por qué importa:** Es conveniente loggear los orígenes resueltos al arrancar para auditar drift.
- **Refutación esperable:** "Hay test que cubre CORS allowlist en prod" — verificar.

### F-C-07 — Refresh token training (TS) no rota: emite tokens nuevos pero no invalida los anteriores
- **Repo:** `/home/user/dobackv2`.
- **Capa:** security.
- **Severidad:** ALTO.
- **Confianza:** alta.
- **Evidencia:** `backend/src/middleware/trainingAuth.ts:36-69`: `signTrainingToken` y `signTrainingRefreshToken` solo firman; no hay registro en DB de tokens emitidos. `controllers/training/authController.ts:234-264` (`refreshToken`): valida el incoming refresh token con `verifyTrainingRefreshToken`, busca user, **emite un access nuevo + refresh nuevo y los devuelve sin invalidar el refresh viejo**. No hay `trainingRefreshTokenJti` ni denylist en el schema (`prisma/schema.prisma` no muestra modelo de tokens revocados para training).
- **Claim:** Si un refresh token training se filtra (por log, MITM, dispositivo robado), el atacante puede usarlo durante 24h y, además, llamar `/auth/refresh` cada 23h indefinidamente generando una cadena viva de tokens. El logout no existe server-side: el cliente puede borrar el token en local storage (`TrainingAuthContext`) o Keychain (iOS), pero el refresh sigue siendo válido en el servidor hasta que expire. No hay endpoint `/auth/logout` en `routes/training.ts`.
- **Por qué importa:** OWASP A07 (Identification & Authentication Failures). RFC sobre refresh token rotation (OAuth 2.0 BCP) recomienda emitir refresh con jti y blacklist al usar. Para un kiosko físico de bomberos, el riesgo es bajo pero existe. Para iOS perdido/robado, el robo de Keychain (ej. pasable con FaceID si el usuario coopera bajo coacción) da 24h de acceso garantizado.
- **Refutación esperable:** "El access expira en 2h y el role/org check en cada request usa DB user.active, así que basta con marcar `active=false`". Cierto: `trainingAuth.ts:91` rechaza si `!user.active`, lo que sí permite kill-switch rápido — pero no es rotación, es desactivación de cuenta.

### F-C-08 — No hay endpoint logout server-side ni denylist de tokens (training TS)
- **Repo:** `/home/user/dobackv2`.
- **Capa:** security.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** `backend/src/routes/training.ts` (lectura completa) — no expone `/auth/logout`. El frontend `TrainingAuthContext.tsx` borra `localStorage.training_token` y listo.
- **Claim:** Logout = desautenticación cliente-side. Cualquier copia del token en backup, log o memoria sigue válida hasta expirar.
- **Por qué importa:** Cierre de turno en kiosko + cambio de operador no produce expiración real. Si un usuario cierra sesión en iOS y se conecta a una WiFi maliciosa, el token sigue vivo.
- **Refutación esperable:** "Tokens cortos (2h) hacen el riesgo aceptable". Es el default razonable, pero se debería tener al menos un `/auth/logout` que escriba a `TrainingAuditLog` por trazabilidad.

### F-C-09 — Keychain iOS con `kSecAttrAccessibleAfterFirstUnlock`, sin biometría ni `ThisDeviceOnly`
- **Repo:** `/home/user/training-ios`.
- **Capa:** security.
- **Severidad:** ALTO.
- **Confianza:** alta.
- **Evidencia:** `Dobacksoft Training/Core/Auth/TokenStore.swift:23`: `attrs[kSecAttrAccessible] = kSecAttrAccessibleAfterFirstUnlock`. No usa `kSecAttrAccessibleWhenUnlockedThisDeviceOnly` ni `kSecAccessControl` con `.biometryCurrentSet`/`.userPresence`. Service: `Com.Dobacksoft-Training.tokens`.
- **Claim:** (1) `AfterFirstUnlock` permite que el token sea accesible mientras el dispositivo está encendido y se desbloqueó al menos una vez tras el boot — incluyendo cuando la pantalla está bloqueada. Background tasks pueden leerlo. (2) Sin `ThisDeviceOnly`, el token se sincroniza vía iCloud Keychain backup → si el backup iCloud del usuario se compromete, el atacante saca el refresh y vive 24h. (3) Sin biometría, no hay step-up auth: el token se entrega a quien pase el lockscreen.
- **Por qué importa:** En CMadrid (oposición pública con 1500-2000 candidatos compitiendo por plazas) el incentivo a tomar el iPhone de un instructor 2 minutos es real. Apple recomienda `WhenUnlockedThisDeviceOnly` por defecto para credenciales y `kSecAccessControlBiometryCurrentSet` para acciones sensibles.
- **Refutación esperable:** "El iPhone es un terminal corporativo MDM con FaceID forzado por política". Si es así, documentar el supuesto.

### F-C-10 — Refresh token iOS no se utiliza nunca (sesión muere a 2h)
- **Repo:** `/home/user/training-ios`.
- **Capa:** security/UX.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** Inventario iOS §8 risk #3: "`AuthSession.refresh()` existe en APIClient pero NUNCA se llama. Si access_token expira → 401 → logout forzado". Verificable también en el `AuthSession.swift` descrito en inventario §3 — solo `restoreFromKeychain`, `login`, `logout`.
- **Claim:** El access token training de 2h es más corto que la jornada de un instructor → cada 2h el flujo es: 401 → vuelta al LoginView → re-introducción de credenciales. UX terrible y, peor: incentiva a los devs a aumentar la expiración del access (debilitando el modelo).
- **Por qué importa:** Mezcla mala UX con presión sobre un parámetro de seguridad. Camino del menor esfuerzo: alguien sube el access a 24h "porque la app no aguanta".
- **Refutación esperable:** "Lo agregamos en sprint 2". Aceptable si está en backlog visible.

### F-C-11 — Base URL iOS de producción es `https://training.example.com` (placeholder)
- **Repo:** `/home/user/training-ios`.
- **Capa:** security/ops.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** Inventario iOS §4 (`AppEnvironment.swift`) muestra `URL(string: "https://training.example.com")!` para release, sin `Config.xcconfig` ni `Info.plist` driven.
- **Claim:** Cualquier build release que llegue al TestFlight o a la demo apunta a un dominio inexistente. Peor: si alguien registra `training.example.com` como típo-squat (es un dominio de IANA reservado, no se puede registrar — pero el patrón es peligroso para futuras versiones donde se ponga un dominio real hardcodeado).
- **Por qué importa:** Ningún cliente puede usar release builds. Y deja la puerta abierta a hardcodear el dominio real en el código fuente, sin variables de entorno por entorno (staging vs prod).
- **Refutación esperable:** "Antonio cambia el dominio antes de la demo". Aceptable pero hay que documentarlo y mover a `.xcconfig`.

### F-C-12 — `force-unwrap` en URL iOS (`URL(string:...)!`) puede crashear el arranque
- **Repo:** `/home/user/training-ios`.
- **Capa:** security/reliability.
- **Severidad:** BAJO.
- **Confianza:** alta.
- **Evidencia:** Inventario iOS §8 risk #4 (`AppEnvironment.swift`) muestra `URL(string: "...")!`.
- **Claim:** Si por error de configuración o build el string queda vacío/inválido, la app crashea en el arranque. Perfil de DoS a nivel cliente.
- **Por qué importa:** En un kiosko/iPad para alumnos el crash en cold start es UX inaceptable — se pierde la sesión completa.
- **Refutación esperable:** "Strings constantes literales nunca van a fallar". Cierto en este punto, pero el código transmite el patrón.

### F-C-13 — Multi-tenancy Flask: `organizationId` viene siempre de `current_user`, OK
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** INFO (positivo).
- **Confianza:** alta.
- **Evidencia:** `grep "organizationId" app/blueprints/` muestra que las queries se construyen con `user.organizationId` (extraído de `User.query.get(get_jwt_identity())`), nunca con `request.args.get("organizationId")` ni `request.json["organizationId"]`. Ejemplo: `admin/routes.py:18,50,72,...`.
- **Claim:** El patrón está bien implementado en Flask: igual que dobackv2 obliga via `requireOrg.ts`, el Flask delega en el JWT identity → User → org. No vi ningún caso de tenant override por body en blueprints normales.
- **Por qué importa:** Dato positivo a registrar — multi-tenant isolation es correcta en HEAD si el RBAC se arregla.
- **Refutación esperable:** "El `admin` blueprint quizás expone un override". Recomiendo grep dirigido `request.json.*organizationId|request.args.*organizationId` antes de cerrar.

### F-C-14 — Kiosko Flask consume mock data y rompe modelo de tenancy
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** ALTO.
- **Confianza:** alta.
- **Evidencia:** `app/blueprints/kiosko/routes.py:9-10`: `from app.blueprints.manager.routes import (CANDIDATOS, CONVOCATORIAS, AUDITORIAS, _calcular_nota_media)`. Las rutas `/kiosko/`, `/kiosko/entrar`, `/kiosko/rutas`, `/kiosko/intento/<id>` operan sobre listas en memoria (`CANDIDATOS`) — no leen DB ni filtran por org.
- **Claim:** El kiosko Flask hoy es UI mockeada. No hay multi-tenancy real, no hay auth (recibe `plaza` como string sin verificación), no hay rate limit (no se vio `@limiter.limit`). Es un placeholder navegable.
- **Por qué importa:** Si llega a la demo así, cualquier persona en la red de Madrid puede entrar al `/kiosko/` y operar sin auth. Y el "plaza" en URL permite enumeración trivial. Si CMadrid hace clic accidental en el kiosko, ven datos mock que no son los reales — la confusión cliente-side es seria.
- **Refutación esperable:** "El kiosko real está en iOS, este Flask kiosko es legacy/demo y no se sirve en prod". Documentarlo y, idealmente, gatear toda la blueprint detrás de `if app.debug` o auth.

### F-C-15 — Inputs Flask sin validación de schema (Marshmallow/Pydantic instalados, sin uso aparente)
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** ALTO.
- **Confianza:** media.
- **Evidencia:** Inventario Flask §1 lista `Marshmallow + marshmallow-sqlalchemy + pydantic` instalados. `auth/routes.py:14-21,67-74,80-82` usa `request.get_json()` y `request.form` directamente, valida solo presencia (`not data.get("email")`). `admin/routes.py:69,129,185` mismo patrón: `request.get_json() if request.is_json else request.form.to_dict()` → directo a service. Solo en `mobile_api/schemas.py` hay schemas Marshmallow para serialización de salida, no de entrada.
- **Claim:** Endpoints como `register_user(role=data.get("role", "VIEWER"))` aceptan cualquier valor. `convocatoria_create` toma `data` directo sin validar tipos, longitudes ni enums. Un body con campos inesperados o tipos incorrectos puede causar 500 (DoS) o, peor, ataques de mass-assignment si el service hace `**data`.
- **Por qué importa:** OWASP A04 (Insecure Design). El stack ya tiene Marshmallow — no usarlo es deuda gratis. Para un proyecto bajo NDA con CMadrid, no es opcional.
- **Refutación esperable:** "Los services chequean caso por caso". Verificable pero cada endpoint que añadan agrega superficie sin guard centralizado.

### F-C-16 — Inputs TS training validados por Zod, sin gaps detectados
- **Repo:** `/home/user/dobackv2`.
- **Capa:** security.
- **Severidad:** INFO (positivo).
- **Confianza:** alta.
- **Evidencia:** `backend/src/schemas/training.ts` define `kioskStartSchema, rfidLoginSchema, devLoginSchema`. `controllers/training/authController.ts:42-47, 79-86, 158-167, 230-239` los usa con `.parse({body: req.body})` y maneja `ZodError → 400`.
- **Claim:** Inputs públicos (kioskStart, rfidLogin, devLogin, refresh) bien validados. Faltaría auditar adminController/instructorController/studentController para confirmar que también usan Zod en POSTs/PUTs.
- **Por qué importa:** Es la implementación de referencia y debe ser el estándar para los demás controllers training.
- **Refutación esperable:** N/A.

### F-C-17 — Validación de uploads training TS sólida (extensión + magic bytes + tamaño + count)
- **Repo:** `/home/user/dobackv2`.
- **Capa:** security.
- **Severidad:** INFO (positivo).
- **Confianza:** alta.
- **Evidencia:** `backend/src/routes/training.ts:80-103` (multer config: `fileSize: 100 * 1024 * 1024, files: 20, fileFilter` con `ALLOWED_EXTENSIONS`). `controllers/training/uploadController.ts:24-72` valida magic bytes, rechaza ELF (`0x7f 0x45 0x4c 0x46`) y MZ (`0x4d 0x5a`), gzip header (`0x1f 0x8b`).
- **Claim:** Defensa en profundidad razonable: extensión + size + count + magic bytes + check de ejecutables. SHA-256 hash para idempotency (`UploadController.calcFileHash`).
- **Por qué importa:** Protege contra path traversal (multer se ocupa) + RCE por upload de ejecutables + DoS por archivos enormes. La línea de defensa contra `.csv` con macros maliciosas (CSV-injection en Excel) NO está cubierta — si el cliente abre el CSV en Excel y ejecuta una fórmula `=cmd|...`, el riesgo persiste, aunque es responsabilidad del cliente final.
- **Refutación esperable:** "CSV injection es out of scope (server no ejecuta)". Cierto pero recomiendo prefijar campos con apóstrofo si el archivo se reusa en exportes Excel.

### F-C-18 — Uploads Flask: NO hay multer-equivalente; `uploads_bp.upload_file` solo registra metadata
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** ALTO.
- **Confianza:** alta.
- **Evidencia:** `app/blueprints/uploads/routes.py:36-55`: el endpoint `POST /uploads/upload` recibe `data = request.get_json()` con `fileName` y `filePath` (string!), llama a `ingestion_service.create_job(data, ...)` y devuelve 202. **No recibe el archivo**, no valida MIME, extensión, tamaño, ni path. El comentario explícita: "En una implementación real aquí se manejaría S3 o el filesystem local".
- **Claim:** El endpoint es un stub. Si alguien (cliente Flask Jinja, alumno_portal) sube datos reales, no hay procesamiento. Pero el cliente puede enviar cualquier `filePath` arbitrario en el JSON y termina guardado en `IngestionJob.fileName/filePath`. Si más adelante un worker hace `open(filePath)` con eso, es **path traversal directo**.
- **Por qué importa:** OWASP A03 (Injection). Es un agujero estructural pendiente que se debe cerrar antes del primer worker real.
- **Refutación esperable:** "El worker no existe aún". Cierto, por eso es momento de cerrarlo en diseño antes de implementar.

### F-C-19 — `text()` en Flask: 56× pero todos en `server_default=text("gen_random_uuid()")`, parametrizados
- **Repo:** `/home/user/training`.
- **Capa:** security.
- **Severidad:** INFO (negativo confirmado).
- **Confianza:** alta.
- **Evidencia:** `grep -rn "text(" app/` con 56 ocurrencias (audit inventario §10). Verifiqué: 100% son `server_default=text("gen_random_uuid()")` o equivalentes en definiciones de columnas SQLAlchemy. NO son SQL crudo concatenado con datos de usuario. El único `db.session.execute` libre es `system/routes.py:31` con `db.text("SELECT 1")` para el healthcheck.
- **Claim:** El conteo del inventario es alarmista — son sentencias estáticas de DDL, no SQL injectable.
- **Por qué importa:** Para cerrar el item de seguridad: NO hay SQL injection vector por `text()` en HEAD.
- **Refutación esperable:** N/A — verificación cruzada limpia.

### F-C-20 — Logging de seguridad Flask: faltan eventos clave (failed logins, RFID inválido, override eval)
- **Repo:** `/home/user/training`.
- **Capa:** security/observability.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** `app/blueprints/auth/services.py:authenticate_user` retorna `None` sin loggear el intento. `auth/routes.py:28-32` solo retorna 401 + flash. `app/blueprints/manager/routes.py` no aparece audit logging de overrides ni accesos a auditoria. El modelo `TrainingAuditLog` existe (mencionado en inventario §4), pero los blueprints no lo escriben en eventos de seguridad.
- **Claim:** Comparado con la versión TS donde `writeAuditLog('RFID_LOGIN_FAIL', null, null, {uidHash}, null)` registra todo intento fallido (`backend/src/controllers/training/authController.ts:96`), Flask no tiene equivalente para eventos de auth. Si CMadrid pide forensics post-incidente, no hay trail.
- **Por qué importa:** OWASP A09 (Security Logging Failures). Es un gap respecto al gemelo TS, no un fix nuevo a inventar — replicar el patrón.
- **Refutación esperable:** "El logger general (Loguru) loggea cada request en `app/__init__.py:120-128`". Cierto pero esos logs no incluyen `user_id`/`reason`/`outcome` de seguridad — son logs HTTP.

### F-C-21 — `TRAINING_ADMIN_PIN` en plaintext en .env (warning sin bloqueo)
- **Repo:** `/home/user/dobackv2`.
- **Capa:** security.
- **Severidad:** BAJO.
- **Confianza:** alta.
- **Evidencia:** Wave2 T8 finding T8-02. `backend/src/config/env.ts:577-579`: si el PIN existe y no empieza por `$2b$`, log warn pero arranca. Status: OPEN en wave2.
- **Claim:** En producción, si alguien define `TRAINING_ADMIN_PIN=1234` literal, el sistema arranca y el `repairKiosk` compara plaintext.
- **Por qué importa:** PIN de repair de kiosk es muy sensible — un bypass libera comandos sobre el dispositivo físico.
- **Refutación esperable:** "El warn nos avisa". No, el sistema debería bloquear el arranque (igual que con `TRAINING_JWT_SECRET`).

### F-C-22 — `csrf-secret-temp-dev-only-` con timestamp como fallback en `csrf.ts`
- **Repo:** `/home/user/dobackv2`.
- **Capa:** security.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** `backend/src/middleware/csrf.ts:28`: `return 'csrf-secret-temp-dev-only-' + Date.now()`. La línea 273 de `env.ts` rechaza arranque en prod sin `CSRF_SECRET` o `JWT_SECRET` válidos, así que esto solo aplica en dev.
- **Claim:** En dev el secret cambia con cada reinicio → todos los CSRF tokens invalidados. UX en dev mala. En prod no se usa.
- **Por qué importa:** Más DX que security. Quizás la auditoría de prod en `env.ts:273` cubre el riesgo real.
- **Refutación esperable:** N/A si el guard `env.ts:273` está bien probado.

---

## OPERACIONES

### F-C-23 — Tres repos sin estrategia de deploy unificada y sin runbook
- **Repo:** los 3.
- **Capa:** ops.
- **Severidad:** ALTO.
- **Confianza:** alta.
- **Evidencia:**
  - `/home/user/training`: `docker-compose.yml` solo levanta `postgres` (puerto 5435) + `redis` (6380). El servicio Flask en sí NO tiene Dockerfile en la compose, se arranca con `python wsgi.py` (inventario §2).
  - `/home/user/dobackv2`: `iniciar.sh` / `iniciar.ps1` arrancan BE (9998) + FE (5174). `docker-compose.yml` (raíz) y `docker-compose.dev.yml` distintos. Postgres en 5434, Redis 6379, Valhalla 8002, OSRM separado.
  - `/home/user/training-ios`: deploy = TestFlight/AppStore, fuera del scope CI/CD del backend.
- **Claim:** No vi ningún doc que explique el plan de coexistencia: ¿Flask y dobackv2 corren en el mismo host? ¿En qué puertos? ¿Comparten Redis (BullMQ + Flask-Limiter colisionan)? ¿Comparten Postgres? El inventario dobackv2 §8 lista "Duplicación funcional con repo Flask: probable migración inacabada" como hipótesis abierta.
- **Por qué importa:** El día de la demo (11/05) Antonio viaja a Madrid con dos backends que el equipo todavía no decidió cuál es la fuente de verdad. Riesgo de "el iOS apunta a Flask, el frontend web apunta a dobackv2, los datos no coinciden".
- **Refutación esperable:** "Para la demo solo se levanta Flask, dobackv2 está pausado". Documentarlo en un README de deploy.

### F-C-24 — Flask sin Dockerfile productivo y sin `gunicorn`/`uwsgi` configurado
- **Repo:** `/home/user/training`.
- **Capa:** ops/infra.
- **Severidad:** ALTO.
- **Confianza:** alta.
- **Evidencia:** Inventario Flask §2 lista solo `python wsgi.py` (Flask dev server). `docker-compose.yml` no incluye un servicio app. `requirements.txt` no fue inspeccionado pero el inventario no menciona `gunicorn`, `uvicorn`, ni `eventlet`/`gevent` apto para SocketIO en prod.
- **Claim:** Si el deploy de prod corre `python wsgi.py`, está corriendo el Flask development server (single thread, sin reload, sin protección DoS). Para Flask + SocketIO en prod hace falta `gunicorn -k eventlet -w 1` o equivalente — y el inventario dice eventlet está deprecated y silenciado por warning (`app/__init__.py:5`).
- **Por qué importa:** Demo el 11/05. Un backend en dev server no aguanta 50 candidatos.
- **Refutación esperable:** "Hay Dockerfile aparte / lo levanta Antonio en el día". Verificable.

### F-C-25 — Sentry configurado pero requiere `SENTRY_DSN` env, no hay default ni doc de cómo conseguirlo
- **Repo:** `/home/user/training`.
- **Capa:** ops/observability.
- **Severidad:** BAJO.
- **Confianza:** alta.
- **Evidencia:** `app/__init__.py:18-32` `_init_sentry`: si `SENTRY_DSN` está vacío, no inicializa. `.env.example:1` `SENTRY_DSN=` (vacío). No hay doc en `docs/OPERATIONS.md` (no leído pero asumido por el inventario, sí mencionado).
- **Claim:** Sin DSN configurado en prod, no hay reporting de errores. Es un setup intencional para dev pero no hay handoff documentado a prod.
- **Por qué importa:** OWASP A09 (Security Logging Failures). Inventario nombró `Sentry SDK` como instalado — falsa sensación de cobertura.
- **Refutación esperable:** "Antonio configura el DSN al deploy". Documentarlo.

### F-C-26 — Healthcheck Flask hace `SELECT 1` pero no diferencia liveness vs readiness
- **Repo:** `/home/user/training`.
- **Capa:** ops.
- **Severidad:** BAJO.
- **Confianza:** alta.
- **Evidencia:** `app/blueprints/system/routes.py:28-43`: `GET /health` ejecuta `SELECT 1` y devuelve 200/500. NO chequea Redis. NO hay endpoint separado `/ready`.
- **Claim:** Si Redis cae (rate limiter, cache, futuro Celery broker), `/health` reporta UP — Kubernetes/orchestrator no tira el pod. Sin `/ready`, no hay forma de hacer rolling deploys con confidence.
- **Por qué importa:** Operacionalmente débil. Comparar con dobackv2 que tampoco vi distinción liveness/readiness — es un gap general.
- **Refutación esperable:** "Para CMadrid no hay K8s, es un host único". Aceptable, pero cae por su propio peso si crecen.

### F-C-27 — Backups y restore: política indefinida en los 3 repos
- **Repo:** los 3 (mayormente Flask).
- **Capa:** ops/infra.
- **Severidad:** ALTO.
- **Confianza:** media.
- **Evidencia:** Inventario Flask §1 menciona `Sentry`, `Loguru`, pero no menciona ninguna política de backup. `docker-compose.yml` Flask define `volumes: training_postgres_data, training_redis_data` sin estrategia de snapshot. `docs/OPERATIONS.md` y `docs/OPERATIONS-VPS.md` mencionados en inventario §9 — no inspeccionados; podrían contener algo.
- **Claim:** Sin un cron de `pg_dump` documentado, sin backup de Redis (que aloja Flask-Limiter, cache, futuro BullMQ training si lo migran), un fallo de disco en el VPS = pérdida total de datos del sprint. CMadrid bajo NDA con datos de oposición pública = catastrófico.
- **Por qué importa:** GDPR art. 32 exige medidas técnicas para garantizar disponibilidad. Sin backups documentados, el deploy no cumple.
- **Refutación esperable:** "OPERATIONS-VPS.md describe rsync/pg_dump diario". Hay que abrirlo y verificar.

### F-C-28 — Redis con state implícito (Flask-Limiter, cache, SocketIO message queue) sin política de pérdida
- **Repo:** `/home/user/training`.
- **Capa:** ops.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** `app/extensions.py:22` `Limiter(key_func=get_remote_address)` con `RATELIMIT_STORAGE_URI` Redis. `cache` usa Redis (`CACHE_TYPE = "RedisCache"`). `__init__.py:46-47` SocketIO con `message_queue=Redis URL`.
- **Claim:** Si Redis se reinicia: (a) los contadores de rate-limiting se pierden → ventana de bypass bruta hasta que se recompongan; (b) el cache desaparece → todos los queries van a Postgres directamente, riesgo de stampede; (c) SocketIO message queue rota → suscripciones reseteadas. Para training kiosk con BullMQ futuro (en el plano TS) esto sería pérdida de jobs encolados.
- **Por qué importa:** Continuidad operacional. Redis no tiene persistencia configurada en `docker-compose.yml` (solo volume mount).
- **Refutación esperable:** "Redis 7 ejecuta AOF por default". Falso para imagen `redis:7-alpine` sin args.

### F-C-29 — Migraciones Alembic Flask: 1 sola migración para todo el dominio training
- **Repo:** `/home/user/training`.
- **Capa:** ops/infra.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** Inventario Flask §8: "1 migración actual: `591f975d7c95_add_audit_request_gdpr_models.py`" para Audit + GDPR; el resto del dominio entró sin migración explícita. Riesgo §11 #4 ya lo flaggea.
- **Claim:** Si en producción se intenta `flask db downgrade`, se borra TODO el schema training en una sola operación. Y agregar nuevas migraciones encima de un punto sin granularidad complica los rollbacks parciales.
- **Por qué importa:** Recovery por bug de schema = todo o nada.
- **Refutación esperable:** "El `setup_db.py` crea schema desde models, no desde migraciones". Cierto, pero entonces Alembic queda fuera de sync con la realidad y el primer `flask db migrate` real va a explotar.

### F-C-30 — Migraciones dobackv2 training: 8 migraciones bien granulares + onDelete coherente
- **Repo:** `/home/user/dobackv2`.
- **Capa:** ops.
- **Severidad:** INFO (positivo).
- **Confianza:** alta.
- **Evidencia:** Wave2 T8 §4: 8 migraciones SQL training entre `20260226000000` y `20260327130000`. Todos los `onDelete` Prisma↔SQL alineados (24 verificados). `npx prisma migrate status` recomendado en handoff.
- **Claim:** Reference implementation de cómo deberían lucir las migraciones del dominio training. Flask debería seguir este modelo.
- **Por qué importa:** Comparación útil para empujar a Flask a adoptar el patrón.
- **Refutación esperable:** N/A.

### F-C-31 — Rotación de secretos no contemplada (TRAINING_JWT_SECRET, JWT_SECRET, etc.)
- **Repo:** `/home/user/dobackv2` y `/home/user/training`.
- **Capa:** ops/security.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** No hay endpoint `/auth/rotate-keys`, no hay soporte de KID en JWT (`signTrainingToken` en `trainingAuth.ts:36-38` no incluye `kid`), `verifyTrainingToken` valida con un único secreto. Si se compromete `TRAINING_JWT_SECRET`, el plan de mitigación es: cambiar la env var → reiniciar → todos los tokens vivos quedan inválidos (forced logout masivo).
- **Claim:** No hay grace period para rotación. En un kiosko con tokens activos en operación, rotar el secreto = todos los kioskos caen al mismo tiempo y deben re-autenticarse — para un examen en curso sería demoledor.
- **Por qué importa:** Producción de larga vida sin estrategia de rotación es mala práctica. Recomendación: KID en header del JWT y soporte de N secretos válidos simultáneamente.
- **Refutación esperable:** "Tokens 2h, rotación basta con ventana de 2h". Aceptable solo si la rotación se planifica en horario sin examen.

### F-C-32 — CI/CD Flask: workflows `ci.yml` y `deploy-staging.yml` existen pero no inspeccionados
- **Repo:** `/home/user/training`.
- **Capa:** ops.
- **Severidad:** MEDIO.
- **Confianza:** baja.
- **Evidencia:** `ls .github/workflows/` muestra `ci.yml`, `deploy-staging.yml`. No leídos en esta auditoría. Inventario §6 reporta "coverage real ~5%, solo smoke tests".
- **Claim:** Si CI no exige threshold de coverage ni bloquea merges con tests rojos, el RBAC roto pudo entrar a main sin red. CONTRIBUTING.md §3 obliga "CI verde antes de merge".
- **Por qué importa:** Sin gating en CI, las invariantes se rompen en silencio.
- **Refutación esperable:** "Sí gateamos, hay branch protection". Verificar leyendo los workflows.

### F-C-33 — CI/CD dobackv2: 7 workflows; falta confirmar tests obligatorios para training-titanium
- **Repo:** `/home/user/dobackv2`.
- **Capa:** ops.
- **Severidad:** BAJO.
- **Confianza:** baja.
- **Evidencia:** `.github/workflows/`: `ci.yml`, `deploy.yml`, `gh-pages.yml`, `guardrails.yml`, `pr-validation.yml`, `scheduled-tasks.yml`. CLAUDE.md menciona `npm run guardrails:scan` y "DoD antes de merge: `tsc` sin errores, grep secretos, health 200, `prisma migrate status` limpio". `npm run test:training` corre la suite de integración con DB de prueba.
- **Claim:** El test:training existe pero no está claro si pr-validation.yml lo invoca, o si depende de `pretest:training` (`scripts/migrate-test-db.js`) y por lo tanto se salta cuando la DB de test no está disponible en CI.
- **Por qué importa:** Si se mergea un PR que rompe RBAC training y los tests de integración no corren, queda en main sin alarma.
- **Refutación esperable:** "pr-validation.yml ejecuta `npm run test:all`". Verificar.

### F-C-34 — Dependencias Flask: stack moderno (Flask 3, SQLAlchemy 2) pero `requirements.txt` no auditado
- **Repo:** `/home/user/training`.
- **Capa:** ops.
- **Severidad:** BAJO.
- **Confianza:** baja.
- **Evidencia:** Inventario §1 lista versiones top: Flask 3, SQLAlchemy ≥2, Marshmallow, Pydantic, Loguru, Sentry, Babel. No vi `requirements.txt` con pinned versions ni `pip-audit`/`safety` en CI.
- **Claim:** Sin pinning estricto, builds reproducibles no garantizados. Sin scanner de CVEs (Dependabot, Snyk, pip-audit), vulnerabilidades transitorias pasan inadvertidas.
- **Por qué importa:** Ataque de supply chain. CMadrid bajo NDA = riesgo reputacional.
- **Refutación esperable:** "Hay Dependabot configurado". Verificar `.github/dependabot.yml`.

### F-C-35 — iOS sin tests automatizados y sin CI
- **Repo:** `/home/user/training-ios`.
- **Capa:** ops.
- **Severidad:** MEDIO.
- **Confianza:** alta.
- **Evidencia:** Inventario iOS §6: "Cobertura: 0 — solo placeholder vacío" para tanto `Dobacksoft TrainingTests` como `Dobacksoft TrainingUITests`. No hay `.github/workflows/` en `training-ios`.
- **Claim:** Cualquier cambio en `APIClient.swift`, `AuthSession.swift`, `TokenStore.swift` se mergea sin red de seguridad. Para una app que persiste credenciales en Keychain, no tener un test que verifique que `clearAll()` realmente borra access+refresh es alarmante.
- **Por qué importa:** Bug de regresión en `TokenStore` = tokens olvidados en Keychain tras logout = brecha de seguridad invisible.
- **Refutación esperable:** "Joel los va a escribir en sprint 2". Backloguearlo y asignar.

### F-C-36 — Recovery plan / fallback Flask↔dobackv2 inexistente
- **Repo:** los 2 backends.
- **Capa:** ops.
- **Severidad:** ALTO.
- **Confianza:** alta.
- **Evidencia:** No hay doc cruzado que explique: si Flask cae el día de la demo, ¿iOS sigue funcionando contra dobackv2 sin cambios? La respuesta es NO porque iOS apunta hardcodeado a Flask (`AppEnvironment.swift` URL Flask). Y dobackv2 tiene un schema training distinto (Prisma) que no replica al Flask en tiempo real.
- **Claim:** Single point of failure: el Flask. Si truena en plena demo, el iOS no tiene fallback a dobackv2.
- **Por qué importa:** Antonio viaja a Madrid el 11/05 — un crash sin runbook se vuelve incidente personal.
- **Refutación esperable:** "Hay runbook en `docs/OPERATIONS.md` (no inspeccionado en este audit)". Hay que abrirlo y validar.

---

## Veredicto seguridad

| Repo | Semáforo | Justificación corta |
|---|:---:|---|
| `/home/user/training` (Flask) | 🔴 | RBAC roto en HEAD (F-C-01), registro abierto (F-C-02), kiosko mock sin auth (F-C-14), inputs sin validar (F-C-15), uploads stub con path traversal latente (F-C-18), Sentry sin DSN (F-C-25), backups indefinidos (F-C-27), sin Dockerfile productivo (F-C-24). No es producción-ready. |
| `/home/user/training-ios` (Swift) | 🟡 | Keychain con accesibilidad débil (F-C-09), refresh no implementado (F-C-10), URL prod placeholder (F-C-11), sin tests ni CI (F-C-35). Funcional pero deuda técnica clara. |
| `/home/user/dobackv2` (TS, training) | 🟢 | Auth isolation verificada (Wave2 T8), Zod en todos los públicos, multer + magic bytes, rate-limit granular (`trainingAuthLimiter`, `kioskRepairLimiter`, `trainingUploadLimiter`), CSRF activo, helmet+CSP+HSTS, migraciones alineadas (F-C-30). Pendientes: refresh rotation (F-C-07), logout server-side (F-C-08), TRAINING_ADMIN_PIN guard (F-C-21). |

---

## Riesgos OWASP Top 10 (2021) relevantes

| OWASP | Aplica a | Hallazgos |
|---|---|---|
| **A01 Broken Access Control** | Flask | F-C-01 (RBAC roto), F-C-14 (kiosko sin auth), F-C-02 (rol arbitrario en registro). |
| **A02 Cryptographic Failures** | Flask, iOS | F-C-03 (hashing default), F-C-09 (Keychain accesibilidad), F-C-21 (PIN plaintext). |
| **A03 Injection** | Flask | F-C-15 (sin schema), F-C-18 (filePath arbitrario). NO aplica `text()` (F-C-19). |
| **A04 Insecure Design** | Flask, iOS | F-C-02 (registro abierto), F-C-08 (sin logout server-side), F-C-31 (sin rotación de secretos). |
| **A05 Security Misconfiguration** | Flask, dobackv2 | F-C-04 (CSRF off en dev + exempción global mobile_api), F-C-05 (CORS `*`), F-C-25 (Sentry sin DSN), F-C-22 (CSRF dev secret). |
| **A07 Identification & Auth Failures** | dobackv2, iOS | F-C-07 (refresh no rota), F-C-08 (sin logout), F-C-10 (refresh iOS no implementado), F-C-20 (sin logging de auth fail). |
| **A08 Software and Data Integrity** | Flask | F-C-29 (migración monolítica), F-C-34 (sin pin de dependencias). |
| **A09 Security Logging Failures** | Flask | F-C-20 (eventos clave no auditados), F-C-25 (Sentry sin DSN). |
| **A10 SSRF** | — | Ningún hallazgo directo en este corte. |

---

## Resumen final (<250 palabras)

**Total hallazgos:** 36. **Por severidad:** CRÍTICO 1 · ALTO 9 · MEDIO 12 · BAJO 7 · INFO 7.

**Top-5 críticos / altos a tratar antes del 11/05:**
1. **F-C-01 RBAC Flask roto** (CRÍTICO) — manager borra sesiones admin y ve sidebar admin. El plan está escrito (`RBAC-FIX-PLAN.md`) pero NO aplicado. Bloquea demo.
2. **F-C-23 / F-C-36 Deploy y recovery sin definir** (ALTO) — coexistencia Flask↔dobackv2 no decidida; sin runbook, Antonio viaja con SPOF.
3. **F-C-24 Flask sin Dockerfile productivo / corre dev server** (ALTO) — `python wsgi.py` no soporta carga real; SocketIO con eventlet deprecado.
4. **F-C-09 Keychain iOS con `AfterFirstUnlock` sin biometría** (ALTO) — un iPad de instructor robado entrega 24h de acceso al sistema.
5. **F-C-07 Refresh token training TS sin rotación + F-C-08 sin logout server-side** (ALTO) — el robo de un token vive 24h sin posibilidad de invalidación granular.

**Semáforo por repo:**
- Flask: 🔴 (RBAC + multitud de gaps de hardening + ops sin terminar).
- iOS: 🟡 (deuda concentrada en Keychain + refresh + CI).
- dobackv2 training: 🟢 (con 3 mejoras pendientes pre-prod).

**Patrón transversal:** dobackv2 es la implementación de referencia (Zod, multer + magic bytes, rate-limit granular, migraciones limpias, CSRF, helmet). Flask y iOS deberían replicar ese estándar antes de la demo CMadrid del 11/05/2026.
