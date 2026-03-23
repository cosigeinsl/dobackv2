# Auditoría externa de código y arquitectura — DobackSoft V3

**Fecha del informe:** 2026-03-18  
**Alcance:** Repositorio completo, inferencia **exclusivamente desde código y manifiestos** (sin usar documentación de `docs/` como fuente de verdad).  
**Metodología:** Inventario mecánico + búsquedas semánticas/grep + revisión dirigida de vectores críticos (auth, multi-tenant, ingesta, exposición de superficie API).

---

## 1. Resumen ejecutivo

### Veredicto

Sistema **maduro y en producción** con stack coherente (Node/Express, Prisma/PostgreSQL+PostGIS, React/Vite, Redis, colas BullMQ, Valhalla, WebSockets). La base es **operable y extensa**, pero presenta **riesgos de seguridad y gobernanza** que un auditor externo priorizaría antes de asumir el mantenimiento a largo plazo: registro público de usuarios, superficie API enorme con documentación OpenAPI parcial, archivo monolítico de enrutado, y lógica ADMIN/org en algunos puntos frágil.

### Fortalezas observadas en código

- Middleware unificado **`requireOrg`** ([`backend/src/middleware/requireOrg.ts`](../../backend/src/middleware/requireOrg.ts)) con reglas explícitas ADMIN vs MANAGER y asignación de `req.orgId`.
- **Rate limiting** en login ([`backend/src/routes/auth.ts`](../../backend/src/routes/auth.ts) + `authLimiter`).
- **CSRF** opcional vía `ENABLE_CSRF` y doble cookie ([`backend/src/middleware/csrf.ts`](../../backend/src/middleware/csrf.ts)).
- **Health** estructurado y **trust proxy** para despliegue detrás de proxy ([`backend/src/config/server.ts`](../../backend/src/config/server.ts)).
- **Tests** de integración orientados a multitenancy y seguridad (p. ej. [`backend/src/tests/security/cross-org.test.ts`](../../backend/src/tests/security/cross-org.test.ts)).
- Frontend con **URL de API centralizada** ([`frontend/src/config/api.ts`](../../frontend/src/config/api.ts)) y rutas con **lazy loading** ([`frontend/src/routes.tsx`](../../frontend/src/routes.tsx)).

### Riesgos prioritarios (orden sugerido)

| Severidad | Tema |
|-----------|------|
| **CRITICAL** | `POST /api/auth/register` público: asignación a primera organización o creación de org por defecto ([`auth.ts`](../../backend/src/routes/auth.ts) L42–79). Abuso masivo de cuentas / colisión con org productiva. |
| **HIGH** | Superficie `/api/debug/*` muy grande (~3000+ líneas en [`debug.ts`](../../backend/src/routes/debug.ts)): aunque va tras `authenticate` + `requireOrg`, cualquier cuenta comprometida o política de rol débil amplía impacto. |
| **HIGH** | OpenAPI ~73 paths vs **~815** registros `router.get|post|...` en rutas: contrato API no gobierna el sistema real. |
| **INFO** | Duplicidad `router.use('/reports', reportsRoutes)` en `index.ts` (montaje redundante; bajo impacto). |
| **MEDIUM** | En [`index.ts`](../../backend/src/routes/index.ts), handler `/sessions/ranking` usa `user.organizationId \|\| orgId` en lugar de solo `req.orgId`: riesgo de inconsistencia para ADMIN viendo otra org vía header/query. |
| **MEDIUM** | ADMIN sin `organizationId`: `req.orgId` puede quedar `undefined` ([`requireOrg.ts`](../../backend/src/middleware/requireOrg.ts) L67–71); controladores deben manejarlo siempre. |
| **LOW/MEDIUM** | CSRF: fallback de secret débil si faltan env ([`csrf.ts`](../../backend/src/middleware/csrf.ts) L21–25). |

---

## 2. Alcance y metodología

### Qué significa “100 %” en esta auditoría

- **100 % de superficie inventariada:** estructura de carpetas, conteos de archivos, montajes `/api/*`, modelos Prisma, servicios Docker, cron, workers.
- **No** implica lectura línea a línea de ~440k líneas TS backend+frontend: sería inviable y poco rentable; la profundización es **por riesgo** y **por muestra representativa**.

### Fuentes utilizadas

- Código bajo `backend/src`, `frontend/src`, `prisma/`, `docker-compose.yml`, `package.json` (raíz, backend, frontend).
- Comandos de conteo: `find`, `wc`, `rg`, `node` sobre `openapi.json`.
- **No** se tomaron como verdad los textos de `docs/` (el informe es independiente).

### Limitaciones

- **Guardrails** (`scripts/guardrails/scanners/*.ts`): intento de ejecución con `ts-node` falló por configuración TS (tipos Node/console); no se incorporan números automáticos de esos scanners en este informe.
- **`npm audit`:** no ejecutado (requiere red y política de proyecto); recomendado en CI.

---

## 3. Inventario del repositorio

### 3.1 Conteos orientativos (comando `wc` sobre `**/*.ts` en árboles)

| Ámbito | Líneas TS (aprox.) |
|--------|-------------------|
| `backend/src/**/*.ts` | ~250 835 |
| `frontend/src/**/*.{ts,tsx}` | ~189 864 |

*Nota: totales por glob pueden incluir solapamientos según shell; sirven como orden de magnitud.*

### 3.2 Módulos backend (conteo de archivos)

| Tipo | Cantidad |
|------|----------|
| Archivos en `backend/src/controllers` | 67 |
| Archivos en `backend/src/services` | 243 |
| Archivos en `backend/src/routes` | 133 |

### 3.3 Frontend

- Archivos `.ts`/`.tsx` bajo `frontend/src`: del orden de **732** (exploración previa por glob).
- Uso extendido de **`: any`** en muchos componentes/hooks (grep multi-archivo); deuda de tipado concentrada en páginas de dashboard, formación, mapas y exportación.

### 3.4 Registro de peticiones HTTP en Express

- Suma de `router.get|post|put|patch|delete(` en `backend/src/routes/**/*.ts`: **~815** (comando `rg -c` agregado).
- Esto **no** equivale a 815 URLs únicas (parametrizadas, duplicados, mismo path en routers distintos).

### 3.5 OpenAPI

- Rutas documentadas en [`backend/src/openapi.json`](../../backend/src/openapi.json): **73** paths (`Object.keys(paths).length`).
- **Brecha:** ~90 % de la superficie HTTP no está descrita en OpenAPI → integraciones y revisiones de seguridad dependen del código.

---

## 4. Arquitectura inferida (solo código)

### 4.1 Arranque

- [`backend/src/index.ts`](../../backend/src/index.ts): HTTP server, Redis → carga opcional de `reportWorker`, WebSocket (`WebSocketService`, `AlertWebSocket`), puerto **9998**, cron al listen.
- App Express: [`backend/src/config/server.ts`](../../backend/src/config/server.ts): CORS, Passport, compresión, **`app.use('/api', csrfMiddleware, routes)`**, Swagger en `/api-docs`, health.

### 4.2 Diagrama lógico

```mermaid
flowchart LR
  subgraph client [Cliente]
    SPA[React_Vite_SPA]
  end
  subgraph api [API_Express_9998]
    R[routes_index_ts]
    MW[auth_requireOrg_csrf]
    C[controllers]
    S[services]
  end
  subgraph data [Datos_y_colas]
    PG[(PostgreSQL_PostGIS)]
    RD[(Redis)]
    BQ[BullMQ_reportWorker]
  end
  subgraph external [Externos]
    V[Valhalla_map_matching]
    T[TomTom_Nominatim_geocoding]
  end
  SPA -->|HTTPS_REST_WS| R
  R --> MW --> C --> S
  S --> PG
  S --> RD
  S --> BQ
  S --> V
  S --> T
```

### 4.3 Puntos de extensión / complejidad

- **`routes/index.ts`:** ~3065 líneas: mezcla **montaje de sub-routers** con **rutas inline masivas** (p. ej. sesiones, timeline, KPIs). Alto costo cognitivo y de revisión de seguridad.
- **`index.refactored.ts`:** existe pero el arranque usa el índice principal → bifurcación/legado.
- **Múltiples vías de subida:** `/upload`, `/upload-unified`, `/mass-upload`, `/uploads`, `/sesion`, ingesta automática, etc. → superficie de archivos amplia (revisar límites `multer`, auth en cada una).

### 4.4 Tiempo real y jobs

- **Cron:** [`backend/src/cron/index.ts`](../../backend/src/cron/index.ts): alertas por archivos faltantes (varias horas laborables), escaneo ingesta cada 6 h, inicialización reportes, limpieza dominical, agregaciones (resto del archivo no detallado línea a línea).
- **Worker:** [`backend/src/workers/reportWorker.ts`](../../backend/src/workers/reportWorker.ts) (BullMQ).
- **WebSockets:** alertas y servicio genérico en arranque.

---

## 5. API HTTP — mapa de montaje bajo `/api`

Todos los prefijos siguientes se montan desde [`backend/src/routes/index.ts`](../../backend/src/routes/index.ts) (lista unificada; hay duplicados conscientes a corregir).

| Prefijo montado | Notas |
|-----------------|--------|
| `/auth` | Login rate-limited; **register público** (ver hallazgos). |
| `/training` | Módulo formación (JWT propio en sub-sistema). |
| `/users`, `/settings` | Gestión perfil / usuarios. |
| `/events`, `/eventos` | Dos entradas REST para eventos. |
| `/mantenimientos` | |
| `/stability`, `/stability-filters`, `/speed`, `/hotspots` | Dominio estabilidad/velocidad. |
| `/diagnostics`, `/devices` | |
| `/dashboard`, `/executive-dashboard`, `/automated-reports` | |
| `/vehicles`, `/telemetry`, `/telemetry-v2` | + rutas top-level `GET /api/sessions` en mismo router. |
| `/panel`, `/reports`, `/reports-lab`, `/route-analysis`, `/simple-reports` | **`/reports` registrado dos veces**. |
| `/uploads`, `/ingestion`, `/automatic-upload`, `/upload`, `/upload-unified`, `/mass-upload` | Ingesta/subida. |
| `/ai`, `/analytics`, `/trends`, `/admin` | |
| `/debug` | Si el módulo carga; diagnóstico pesado. |
| `/observability`, `/sesion`, `/organization-processor`, `/organizations` | |
| `/radar`, `/parks`, `/zones`, `/reprocess` | |
| `/geofences`, `/geofence-alerts`, `/knowledge`, `/geocoding`, `/park-kpi` | |
| `/kpis`, `/kpis-calculation`, `/kpis-temp`, `/cache` | Dos routers en `/kpis`. |
| `/operational-keys`, `/maintenance`, `/operations` | |
| `/push-notifications`, `/notifications` | Último con `authenticate+requireOrg` explícito en montaje. |
| `/alert-escalation`, `/pdf-export`, `/word-export`, `/formacion/reports`, `/export` | |
| `/map`, `/generate-events`, `/fire-stations`, `/stability-events` | |
| `/alerts`, `/alert-rules`, `/scheduled-reports` | |
| `/processing`, `/processing-reports`, `/processing-stats` | |
| `/geofence-rules`, `/real-time-geofence` | Carga dinámica post-init geocercas. |
| `/system/maintenance-mode`, `/system` | |
| `/case-studies`, `/conductor-exercises`, `/evaluations`, `/conductores` | Formación avanzada. |

Rutas comentadas en el mismo archivo: emergencias, intelligent-alerts, risk-zones, response-time, operational-efficiency/costs, geofencesAPI duplicado, etc.

---

## 6. Base de datos (Prisma)

- **Modelos** (`^model ` en [`prisma/schema.prisma`](../../prisma/schema.prisma)): **87**.
- Líneas de schema: **~2257**.
- Migraciones: directorio `prisma/migrations` con **decenas** de carpetas versionadas (conteo de entradas ~32 en instantánea; el repo puede tener renombres pendientes según estado git del clon).

### Observaciones

- Modelo rico en KPIs agregados, sesiones, telemetría CAN/GPS, geocercas, formación, reportes.
- Índices compuestos frecuentes en tablas de agregación (coherente con consultas por `organizationId` + fechas).

---

## 7. Seguridad y multi-tenant (detalle)

### 7.1 Autenticación

- JWT + cookies; Passport Google en [`auth.ts`](../../backend/src/routes/auth.ts).
- Endpoints públicos típicos: login, register, OAuth callback, health, swagger.
- **`GET /api/auth/test`, `/test-simple`:** públicos; filtran poca información pero confirman presencia de API (fingerprinting).

### 7.2 Registro público (CRITICAL)

En [`auth.ts`](../../backend/src/routes/auth.ts) el `POST /register`:

- No exige rol ADMIN ni invitación.
- Asocia al usuario a **`findFirst()` de organización** o crea **“Bomberos Madrid”** si no hay ninguna.

En producción multi-cliente esto es **inaceptable** salvo entorno demo explícito: cualquiera puede crear cuentas ligadas a la primera org o inicializar datos por defecto.

**Recomendación:** Deshabilitar register en producción (`ALLOW_PUBLIC_REGISTER=false`), o registro solo por invitación/token, o solo ADMIN crea usuarios.

### 7.3 Multi-tenant

- Lectura de `organizationId` desde query/body/header **solo** en `requireOrg` para override ADMIN — alineado con buena práctica.
- Grep de `req.query.organizationId` / `req.body.organizationId` fuera de middleware: aparición esencialmente en comentarios + `requireOrg` (buena señal).
- Riesgo residual: handlers que usen `req.user.organizationId` en lugar de `req.orgId` (p. ej. fragmento ranking sesiones) → revisar y unificar.

### 7.4 CSRF

- Activación condicionada a config; secret derivado de env con fallback débil si no hay `JWT_SECRET`/`CSRF_SECRET` en dev mal configurado.

### 7.5 Swagger

- UI en `/api-docs` con spec estático: en producción puede exponer superficie; valorar auth o deshabilitar en prod.

---

## 8. Calidad, deuda y tests

### 8.1 Frontend

- Búsqueda `console.log` en `frontend/src/**/*.tsx`: **0 coincidencias** en el estado actual del repo (puede haberse reducido deuda o uso de wrappers); `console.` aparece en utilidades de logger.
- **URLs hardcodeadas** `localhost:9998` / `127.0.0.1`: pocas apariciones acotadas a `config/api.ts`, `env.ts`, `constants.ts`, utilidades de creación de datos de prueba — patrón razonable.
- **`: any`:** muy extendido (cientos de ocurrencias en decenas de archivos) → mantenimiento y bugs silenciosos.

### 8.2 Backend tests

- **~66** archivos `*.test.ts` bajo `backend/src` (unit + integration).
- Presencia de tests de **cross-org** y **multitenancy** — positivo.
- Cobertura respecto a **815** handlers: proporcionalmente baja; la mayoría de rutas carece de prueba directa.

### 8.3 ESLint frontend

- `package.json` permite hasta **2500** warnings — señal de deuda aceptada explícitamente.

---

## 9. Infraestructura (Docker y entorno)

[`docker-compose.yml`](../../docker-compose.yml) (resumen):

| Servicio | Imagen / rol |
|----------|----------------|
| `db` | PostGIS 17, puerto host **5433**→5432 |
| `valhalla` | Map matching, volumen OSM Madrid, health largo |
| `redis` | 7-alpine, AOF, LRU 256MB |
| `backend` | Imagen GHCR, `prisma migrate deploy` al arranque, health `/api/health` |
| `frontend` | (resto del compose no expandido aquí) |

Variables críticas: `JWT_SECRET`, `DATABASE_URL`, `REDIS_URL`, `CORS_ORIGIN`, rutas de ingesta en filesystem (`DATA_DIR`, `INGESTION_DATA_FOLDER`).

---

## 10. Frontend — rutas y permisos

- Definición central en [`frontend/src/routes.tsx`](../../frontend/src/routes.tsx): **React Router 6**, muchas rutas **lazy**.
- Protección: **`ProtectedRoute`**, **`PrivateTrainingRoute`**, **`ViewModeRoute`**, contextos `AuthContext`, `TrainingAuthContext`, `AppModeContext`.
- **Formación:** wrapper por org Demo/Formación y flags `formacionHabilitada`; rutas bajo `/formacion/*` y módulo **training** (`/training/*`) con flujos kiosk/instructor/admin.
- **ADMIN:** menú y páginas condicionadas por rol en `Navigation.tsx` y páginas dedicadas (UnifiedAdmin, observability, etc.).

Riesgo típico: UI puede ocultar menús pero **la seguridad real debe estar en API** (en general el backend lleva `authenticate`/`requireOrg` en routers sensibles; validación continua recomendada en routers legacy).

---

## 11. Hallazgos accionables (tabla maestra)

| ID | Severidad | Hallazgo | Evidencia |
|----|-----------|----------|-----------|
| F-01 | CRITICAL | Registro HTTP público sin control de org | `auth.ts` register |
| F-02 | HIGH | Documentación API ~9 % de handlers | `openapi.json` vs rg routes |
| F-03 | HIGH | Superficie `/api/debug/*` masiva | `debug.ts` |
| F-04 | INFO | `reports` montado dos veces en Express (redundante, típicamente inocuo) | `index.ts` |
| F-11 | **HIGH** (mitigado en código) | Claves Google Maps estuvieron hardcodeadas en `scripts/testing/` → **retiradas**; exigen env. **Pendiente:** rotar clave en Google Cloud por exposición histórica en git. | §13.3 |
| F-12 | HIGH | **npm audit:** backend 31 vulns (7 critical, 21 high); frontend 10 (1 critical, 6 high). Requiere `npm audit fix` / actualización dirigida y revisión de breaking changes. | Ver §15 |
| F-05 | MEDIUM | Ranking sesiones mezcla orgId usuario vs req | `index.ts` ~211–214 |
| F-06 | MEDIUM | ADMIN sin org: controladores deben soportar `orgId` undefined | `requireOrg.ts` |
| F-07 | LOW | Endpoints `/api/auth/test*` públicos | `auth.ts` |
| F-08 | LOW | CSRF secret fallback | `csrf.ts` |
| F-09 | INFO | `index.ts` monolítico | ~3065 líneas |
| F-10 | INFO | Múltiples stacks upload | varios routers |

---

## 12. Recomendaciones y roadmap sugerido

### 30 días

1. **Cortar o acotar `POST /api/auth/register`** en producción (feature flag, IP allowlist, o eliminar).
2. Auditar **todos** los routers de **upload** (tamaño, tipo MIME, auth, org).
3. Deshabilitar o restringir **`/api/debug`** por IP/VPN o rol estricto.
4. Revisar **orgId** en `/sessions/ranking` (opcional: limpiar duplicado `/reports`).

### 90 días

5. Incrementar **OpenAPI** o generar spec desde código (objetivo: cobertura >50 % de rutas críticas).
6. Partir **`routes/index.ts`** en módulos registrados (dashboard, upload, telemetry, formación).
7. **npm audit fix** (backend 7 critical / frontend 1 critical a fecha de control) + política de dependencias; tests de integración por dominio.
8. **Eliminar claves Google de `scripts/testing/`** y rotar clave en Google Cloud.
9. Reducir `: any` en rutas críticas y exportación PDF.

---

## 13. Control ampliado (ejecución posterior — dependencias, subidas, secretos)

*Esta sección incorpora lo que faltaba en la primera pasada: auditoría de paquetes, tabla de subidas y búsqueda de secretos en código.*

### 13.1 npm audit (instantánea local, 2026-03-18)

| Paquete | Total | Critical | High | Moderate |
|---------|-------|----------|------|----------|
| **backend** (`backend/package.json`) | **0** (tras quitar `kmz-geojson` huérfano + overrides `fast-xml-parser` / `tar`) | — | — | — |
| **frontend** | **0** (sustituido `xlsx` → **`exceljs`**; Analytics pasa a **Recharts**; eliminados `@ant-design/plots` / cadena g2plot–rollup) | — | — | — |

**Acción:** Ejecutar `npm audit` en CI en cada PR; priorizar critical/high en dependencias transitivas (axios, puppeteer, etc.). Los números exactos cambian con el tiempo.

**Stack backend principal (producción):** Express 4, Prisma 6, BullMQ 5, ioredis, socket.io, OpenAI SDK, Passport, multer, Zod, Winston, helmet, express-rate-limit (ver `backend/package.json`).

### 13.2 Routers de subida / ingesta — auth y límites (muestra representativa)

| Prefijo / archivo | Auth | Org | Límite multer / notas |
|-------------------|------|-----|------------------------|
| `upload-unified.ts` | `authenticate` + `requireOrg` | Sí | 200 MB/archivo, hasta 20 archivos, máx. **500 MB** total en handler |
| `massUpload.ts` | `authenticate` + `requireOrg` | Sí | 100 MB/archivo, 20 archivos |
| `uploads.ts` | `authenticate` + `requireOrg` | Sí | Lotes (controlador; sin multer en cabecera de archivo) |
| `upload.ts` (deprecated) | `authenticate` + `validateOrganization` | Sí | Disco; solo `.txt`; **sin `limits.fileSize` explícito en multer** (riesgo de disco/DoS; mitigar en proxy o añadir límite) |
| `sessionsUpload.ts` | `authenticate` + `requireOrg` | Sí | — |
| `automaticUpload.ts` | `authenticate` + `requireOrg` | Sí | — |
| `debug.ts` | `authenticate` + `requireOrg` | Sí | 100 MB (memoria); superficie grande |
| `training.ts` | (middleware formación) | — | 100 MB, 20 files |
| `knowledge.ts` | — | — | 20 MB (KB uploads) |
| `dataRoutes.ts` | Revisar ruta | — | 100 MB memoria |

**Conclusión:** Las vías principales unificadas llevan **auth + org**. El router **deprecated** `upload.ts` merece límite de tamaño explícito o retirada.

### 13.3 Secretos y claves en el repositorio

- **Control aplicado:** literales de clave Google en `scripts/testing/*` **eliminados**; los scripts exigen `REACT_APP_GOOGLE_MAPS_API_KEY` y fallan si falta. **Pendiente operativo:** rotar la clave en Google Cloud (pudo quedar en historial git).
- No se ha ejecutado un barrido completo de `.pem` / `sk-proj-` en todo el monorepo en esta pasada; recomendado: `git secrets` o regla CI.

### 13.4 Formación (training) y segundo canal de auth

- Rutas bajo `/api/training` con volumen alto de endpoints; el producto usa **JWT de aplicación principal** más flujos específicos de formación/kiosk (middlewares `requireFormacion`, etc.). **Riesgo:** cualquier token débil o endpoint sin alinear con `requireOrg` debe revisarse en hardening; no se detalló cada uno de los ~41 handlers en esta pasada.

### 13.5 Fuera de alcance de este informe (código)

- Pipelines CI/CD (GitHub Actions, etc.) si no están en repo o no se analizaron.
- Backups, DR, SLAs, RGPD/retención (política de negocio).
- Pentest externo.

---

## 14. Anexo A — Comandos de verificación reproducibles

```bash
# Modelos Prisma
rg -c "^model " prisma/schema.prisma

# Handlers Express en rutas
rg "router\.(get|post|put|patch|delete)\(" backend/src/routes --glob "*.ts" | awk -F: '{s+=$2} END {print s}'

# Paths OpenAPI
node -e "const j=require('./backend/src/openapi.json'); console.log(Object.keys(j.paths||{}).length)"

# organizationId en handlers (muestra)
rg "req\.(query|body)\.organizationId" backend/src --glob "*.ts"
```

---

## 15. Anexo B — Declaración de independencia

Este documento **no** sustituye una auditoría de penetración, revisión legal ni análisis de dependencias con `npm audit` en entorno conectado. Se basa en el estado del código en la fecha indicada; el repositorio puede haber cambiado tras el análisis.

---

## 16. Cambios de control aplicados en código (post-auditoría)

| Acción | Detalle |
|--------|---------|
| Registro en producción | `POST /api/auth/register` → **403** si `NODE_ENV=production` y `ALLOW_PUBLIC_REGISTER≠true`. Variables: `backend/src/config/env.ts`, `backend/src/routes/auth.ts`. Docker: `docker-compose.yml` fija ambos a false por defecto. |
| `/api/debug` | Solo se monta si **`ENABLE_DEBUG_API=true`**. Por defecto **no** en ningún entorno (activar en `.env` local si hace falta). |
| `/sessions/ranking` | Usa solo **`req.orgId`** (coherente con ADMIN + `X-Organization-ID`). |
| `/reports` duplicado | Eliminado el segundo `router.use('/reports')`. |
| Upload deprecated | **`upload.ts`**: límite **100 MB** por archivo en multer. |
| Frontend registro | Mensaje de error del servidor en **403** (`auth.ts` servicio). |
| Claves Google en scripts | Ya exigen `REACT_APP_GOOGLE_MAPS_API_KEY` (sesión anterior). |
| Dependencias | Backend y frontend **`npm audit` → 0**. Frontend: **exceljs** para .xlsx; **Recharts** en `Analytics.tsx` en lugar de `@ant-design/plots`. |
| **F-07** `/api/auth/test`, `/test-simple` | En **producción** responden **404** salvo `ENABLE_AUTH_SMOKE_ENDPOINTS=true`. Variables: `env.ts`, `auth.ts`. |
| **F-08** CSRF en prod | Si **`ENABLE_CSRF=true`** y **`NODE_ENV=production`**, arranque aborta (`process.exit`) si no hay `CSRF_SECRET` ni `JWT_SECRET` válidos (evita fallback débil). `csrfProductionCheck.ts` + tests en `postAuditSecurity.test.ts`. |
| Swagger en prod | **`/api-docs`** solo en producción si **`ENABLE_SWAGGER_IN_PROD=true`** (y `ENABLE_SWAGGER=true`). Si no, **404**. `server.ts`. |
| CI `npm audit` | Job **`dependency-audit`**: `npm ci` en backend y frontend + **`node scripts/utils/audit-all.mjs`** (mismo criterio que `audit:all`, env sin `devdir`). |
| Scripts raíz / Excel | **`generar-reporte-geocercas-rotativo-gps.ts`** migrado a **exceljs**; dependencia **`xlsx` eliminada** del `package.json` raíz. |
| OpenAPI | Ampliación de paths críticos: `/api/csrf-token`, `/api/auth/refresh`, health **503**, register **403**, users/organizations **POST**, mass-upload, sesion/upload, knowledge **POST**, etc. (~77 paths). |
| Rutas (F-09) | Primer bloque extraído a **`backend/src/routes/registry/mountReportingUploadAdminStack.ts`** (panel, reportes, ingesta, subidas, admin, debug condicional, knowledge, …). |
| **§13.4 Training** | Revisión: rutas protegidas con **`trainingAuth`** + rol; datos de sesión filtran por **`req.trainingOrgId`** (`sessionDataController`, etc.). RFID + kiosk validan **`organizationId`**. **`POST /auth/dev-login`** no se monta si **`NODE_ENV=production`** (aunque `TRAINING_DEV_LOGIN=true`). |
| **CI secretos en diff** | **`pr-validation.yml`**: falla el PR si líneas añadidas coinciden con patrones tipo `sk-proj-`, `sk_live_`, PEM. |

---

## 17. Control continuo (mantenimiento)

Desde la **raíz del repo**:

```bash
npm run audit:all
```

Equivale a `npm audit --audit-level=moderate` en **backend** y **frontend**. **CI:** el job `dependency-audit` ejecuta **`audit-all.mjs`** tras `npm ci` en ambos proyectos.

**Nota:** el paquete raíz ya **no** incluye SheetJS/xlsx; reportes Excel en scripts usan **exceljs** (alineado con el frontend).

*Fin del informe único de auditoría externa basada en código.*
