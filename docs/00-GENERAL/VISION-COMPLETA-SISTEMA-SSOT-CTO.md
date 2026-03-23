# DOBACKSOFT — VISIÓN COMPLETA DEL SISTEMA (SSOT CTO)

**Fecha:** 6 feb 2026  
**Modo:** DobackSoft V3 (cero inventos; si no consta: DESCONOCIDO)  
**Base:** SSOT-ESTADO-REAL-SISTEMA.md + PLAN-CTO-6-MESES.md

---

## 0) Qué es DobackSoft hoy

DobackSoft es una plataforma web **multi-tenant** para:

1. **Ingesta de telemetría** (archivos y auto-scan) → creación de **Session** + mediciones (GPS / Estabilidad / Rotativo / CAN)
2. **Post-procesado** → eventos (`stability_events`), segmentos operativos, geofences, velocidad
3. **Explotación en UI:** dashboard ejecutivo (KPIs), mapas de puntos negros, velocidad, sesiones/visor, formación, geocercas, ingesta y observabilidad

**Estado global:**

- El **core** (ingesta + KPIs + dashboard + visor + geofences + velocidad + formación) es **FUNCIONAL** con datos reales.
- Hay superficies UI "vendibles" y otras que **mienten** (FAKE/PARCIAL).
- Hay **brechas críticas de seguridad** (endpoints sin auth, uno destructivo).
- Hay **inconsistencia severa** en auth/multi-tenant por coexistencia de `authenticate` vs `requireAuth` y fallbacks a `req.query.organizationId`.

---

## 1) Arquitectura real por capas

### 1.1 Frontend (React)

| Aspecto | Valor |
|---------|-------|
| Rutas totales | 55 |
| Estado | 44 OK, 4 PARCIAL, 1 FAKE, 1 ROTA, 5 duplicados/redirect |
| Framework | React, TypeScript, Tailwind, MUI |
| Mapas | Leaflet + TomTom |
| API | Axios con interceptor (token + X-Organization-ID) |

El frontend consume APIs **mayoritariamente reales**. Problemas constatados:

- **Math.random()** en 24 archivos (riesgo de "mentiras" si se muestran como datos reales)
- **.catch(()=>{})** en al menos 2 puntos críticos FE (sesiones, mapa estático)
- **WebSocket** hardcoded: `ws://localhost:8080/telemetry/` (roto en prod)
- Interceptor Axios envía **X-Organization-ID** pero backend **no lo usa** (código muerto)

### 1.2 Backend (Node/Express)

| Aspecto | Valor |
|---------|-------|
| Endpoints totales | 134 |
| Estado | 120 OK, 5 PARCIAL, 9 PELIGROSO sin auth |
| ORM | Prisma (PostgreSQL) |
| Auth | JWT; middleware `authenticate` (consulta BD) y `requireAuth` (solo JWT, sin BD) |

La mayoría de rutas usa `authenticate` + `requireOrg`. Excepciones críticas:

- **`/api/processing/*`** — El archivo `processing.ts` existe con 8 rutas sin auth (stats, sessions, reset destructivo). En la app actual **solo está montado** `processingTracking` en `/api/processing` (con auth). Si en algún despliegue se montara `processing.ts`, quedaría abierto. **Defensa en profundidad:** proteger `processing.ts` igualmente.
- **`/api/auth/create-superadmin`** — Sin auth (credenciales fijas)
- **`/api/auth/create-test-organization`** — Sin auth
- **upload-unified** usa `requireAuth` (no BD) y `JWT_SECRET || 'secret'` (vulnerabilidad de forja de tokens)

### 1.3 Base de datos (PostgreSQL vía Prisma)

| Aspecto | Valor |
|---------|-------|
| Modelos Prisma | 79 |
| Core usados | 15 |
| Auxiliares | 35 |
| Muertos | 20 (25%) |
| Incoherencias schema | Mínimo 5 (destaca `onDelete: SetNull` en campo required en `evaluations`) |

---

## 2) Flujos del sistema (lo que realmente ocurre)

### 2.1 Auth + multi-tenant (real)

- **Fuente de verdad de orgId en backend hoy:** BD vía `authenticate` (no header, no claim JWT).
- **Problema:** coexisten 3 fuentes (req.orgId, req.user.organizationId, req.query.organizationId) y **7 módulos** aceptan `req.query.organizationId` como fallback.

**Ruta segura ideal:**  
`authenticate` → `requireOrg` → `req.orgId` → queries Prisma con `where: { organizationId: req.orgId }`

**Ruta frágil existente:**  
Controladores que usan `req.user.organizationId` o incluso `req.query.organizationId`

**Ruta crítica/vulnerable:**  
`requireAuth` (upload-unified y otros):

- No valida usuario en BD
- Permite tokens firmados con `'secret'` si falta env `JWT_SECRET`
- Rompe el modelo de confianza

**Roles:** El sistema tiene ADMIN / OPERATOR / USER en `permissions.ts`; **MANAGER no existe** en el mapa de permisos. Usuarios con role MANAGER pueden quedar en "limbo".

### 2.2 Ingesta y post-proceso (core)

- **Dos entradas:** auto-ingestion (jobs) y upload manual/unificado.
- **Punto fuerte:** Pipeline completo y produce datos útiles (sesiones, eventos, KPIs).
- **Puntos de fragilidad confirmados:**
  - Sesión se crea en transacción pero **mediciones se insertan fuera** → sesiones vacías si crash
  - Sin locking global → race conditions con scans concurrentes
  - Jobs "PROCESSING" pueden quedar atrapados si cae el server
  - Postproceso sin retry/resume y con demasiados errores silenciados
  - Geofence events sin dedupe → duplicados al reejecutar

### 2.3 KPIs / Dashboard

- `daily_kpi` existe y se usa (habilita tendencias futuras).
- Solapamiento de modelos KPI (VehicleKPI, AdvancedVehicleKPI, daily_kpi).
- Dashboard y endpoints KPI están mayoritariamente OK.

### 2.4 Observabilidad

- Backend: 25 endpoints OK. **Bug de routing:** `/logs/export` registrado después de `/logs/:id` → Express captura "export" como `:id`.
- Frontend: **ObservabilityPage** — Según SSOT actual, consume API real y está **OK**.  
  **Delta con Plan V3 original:** El plan incluía "ObservabilityPage con fallbacks mock" como mentira. El SSOT dice OK. **Decisión:** No ocultar Observabilidad por "mentira"; **corregir** bug de rutas y eliminar cualquier mock si se confirma en revisión. Integrar `/health` como contrato estable.

---

## 3) Superficies del producto: qué se vende y qué se apaga

### 3.1 Demostrable hoy sin mentir (según SSOT)

**Sí (datos reales):**

- Login / Register
- Dashboard (KPIs, puntos negros, velocidad, sesiones)
- Visor y comparador
- Vehículos, telemetría, estabilidad
- Geofences + eventos
- Upload + Ingestion dashboard
- Formación (casos, evaluación, estudiantes, subida manual)
- Administración (`/administration`)
- Observabilidad (`/observability`) — con corrección de bug de rutas
- Perfil

**No (bajo ningún concepto):**

- `/admin` (UnifiedAdmin) — 100% mock → **FAKE**
- `/ai` métricas aleatorias → **PARCIAL**
- `/alerts` reglas mock → **PARCIAL**
- `/maintenance` schedules mock → **PARCIAL**
- `/reports` historial mock + tamaños random → **PARCIAL**
- `/upload-single` shell vacío → **ROTA**
- `/diagnostics` herramienta interna (fecha hardcoded 2025)

### 3.2 Contradicción importante con Plan V3 original

El plan anterior incluía "ObservabilityPage con fallbacks mock" como mentira.  
El SSOT actual dice: ObservabilityPage OK y backend de observabilidad real.

**Acción en DobackSoft V3 actualizado:** Observabilidad **no se apaga** por mentira; se **corrige**:

- Bug de rutas (`/logs/export` vs `/logs/:id`)
- Cualquier fake UI si se confirma en revisión
- Integración de `/health` como contrato estable

---

## 4) Riesgos P0/P1 (confirmados por SSOT)

### P0 — Bloquean cualquier demo/producción

| # | Riesgo | Acción Gate 0 |
|---|--------|----------------|
| 1 | `/api/processing/*` sin auth (archivo `processing.ts`; si se monta en algún entry, queda abierto) | Proteger o deshabilitar; defensa en profundidad en `processing.ts` |
| 2 | `/api/processing/reset` destructivo sin auth | Idem |
| 3 | `/api/auth/create-superadmin` sin auth (credenciales fijas) | Quitar o blindar (dev-only + secret + role) |
| 4 | `/api/auth/create-test-organization` sin auth | Idem |
| 5 | upload-unified con `requireAuth` y `JWT_SECRET || 'secret'` (forja de tokens) | Eliminar requireAuth o hacerlo alias estricto de authenticate (sin 'secret') |

### P1 — Seguridad/robustez alta prioridad

| # | Riesgo | Acción |
|---|--------|--------|
| 1 | POST `/api/clean-all-sessions` sin requireOrg | Añadir requireOrg |
| 2 | Fallbacks a `req.query.organizationId` en 7 módulos (export, search, stats, reports, documentation, realtime, config) | Prohibir en rutas activas; solo req.orgId (o admin internal con secret) |
| 3 | Role MANAGER inexistente en permisos | Añadir MANAGER a rolePermissions |
| 4 | WebSocket hardcoded localhost | Configurable o desactivar en prod |
| 5 | .catch(()=>{}) silenciando errores en FE (sesiones, mapa estático) | Reemplazar por log + rethrow o UI de error |

---

## 5) Qué falta realmente (por evidencia SSOT)

### 5.1 Backend

- CRUD real de **AlertRule** (rules) → hoy mock en UI
- CRUD real de **Maintenance** schedules/tasks → schedules mock; modelo MaintenanceRecord MUERTO
- Historial real de reportes y tamaños reales (UI usa mock)
- Scheduler activo para ScheduledReport + email — **DESCONOCIDO** si existe ejecución; SSOT indica no activo
- WebSocket real (solo existe cliente con localhost; backend WS **DESCONOCIDO**/ausente)

### 5.2 Frontend

- Eliminar/ocultar rutas que mienten: `/admin`, parte de `/ai`, `/alerts` rules, `/maintenance` schedules, `/reports` history
- Eliminar o reparar `/upload-single` (rota)
- Reducir duplicados y redirects muertos
- Quitar Math.random() de cualquier pantalla visible en menú

### 5.3 Data / pipeline

- Atomicidad: session + mediciones
- Retry/resume postproceso
- Locking/idempotencia fuerte para geofences y KPIs
- Recuperación de jobs PROCESSING "atascados"

---

## 6) Contratos y superficies (sin inventar)

### Contratos API hoy

- **Auth:** POST `/api/auth/login` → `{ access_token, refresh_token, user }`. User incluye `organizationId` (usado en FE para header; backend ignora header y usa BD).
- **Tenant:** Toda ruta protegida debe usar `req.orgId` (tras requireOrg). No hay contrato formal OpenAPI; hay inconsistencia en lectura de orgId.
- **Health:** GET `/health` existe, sin auth; no hay contrato formal de payload (Mes 3: ampliar con db, redis, disk, uptime).

### Superficies de ataque

- Cualquier endpoint que use middleware que haga fallback a `req.query.organizationId` sin requireOrg previo → cliente puede elegir org.
- Cualquier ruta que use `requireAuth` en lugar de `authenticate` → sin validación en BD y posible uso de secret por defecto.

---

## 7) Cruce con DobackSoft V3 (deltas y alineación)

| Tema | Plan V3 | SSOT / Visión | Delta / Acción |
|------|--------|----------------|-----------------|
| Observabilidad | Ocultar por mocks | ObservabilityPage OK, API real | **No ocultar;** corregir bug rutas y mocks si existen |
| Processing | Proteger processing.ts | processing.ts no montado en index.ts; montado solo en refactored | **Proteger igual** processing.ts (defensa en profundidad) |
| requireAuth | — | JWT_SECRET \|\| 'secret' en auth.ts | **Gate 0:** eliminar fallback o unificar con authenticate |
| MANAGER | 8 pantallas MANAGER | Role no en permissions.ts | **Mes 1:** añadir MANAGER a permisos |
| resolveOrg | Mes 1, una sola fuente orgId | 3 fuentes hoy | Mantener; DoD: solo req.orgId en handlers |
| Pantallas FAKE | Ocultar /admin, IA, etc. | 1 FAKE (/admin), 4 PARCIAL | Mantener; ocultar hasta fix |
| GATE 0 | 1 día | 9 endpoints PELIGROSO | Incluir upload-unified (requireAuth) y auth.ts |

---

## 8) Resumen ejecutivo

- **Arquitectura:** React (FE) + Express (BE) + Prisma/PostgreSQL; multi-tenant con JWT y orgId desde BD; inconsistencia en uso de orgId y en auth (requireAuth vs authenticate).
- **Flujos:** Ingesta → Session + mediciones → postproceso (eventos, segmentos, geofences, velocidad) → KPIs; sin atomicidad completa ni retry/resume.
- **Superficies:** Core vendible con datos reales; 1 pantalla FAKE, 4 PARCIAL, 1 ROTA; Observabilidad se corrige en lugar de ocultarse.
- **Contratos:** No formalizados (OpenAPI en Mes 6); health a ampliar en Mes 3.
- **Plan ejecutable:** Gate 0 (contención auth + token), Mes 1 (compilación + resolveOrg + ocultar mocks), Mes 2 (fix Maintenance/Alertas/Reportes), Mes 2.5–3 (hardening pipeline + observabilidad), Mes 3–6 según PLAN-CTO-6-MESES.md.

**Documento de referencia para decisiones CTO y para el plan de PRs atómicos:** PLAN-EJECUTABLE-PRS.md.
