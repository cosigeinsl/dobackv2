# Resumen del proyecto DobackSoft StabilSafe V3

**Versión:** 1.0  
**Fecha:** 2026-03-18  
**Ámbito:** Resumen extenso para dirección/cliente y para desarrolladores (arquitectura, funcionalidades, BBDD, stack y operación).

---

## Índice

1. [Resumen ejecutivo (dirección / cliente)](#1-resumen-ejecutivo-dirección--cliente)
2. [Qué es StabilSafe V3 y para qué sirve](#2-qué-es-stabilsafe-v3-y-para-qué-sirve)
3. [Funcionalidades por módulo](#3-funcionalidades-por-módulo)
4. [Arquitectura técnica de alto nivel](#4-arquitectura-técnica-de-alto-nivel)
5. [Stack tecnológico](#5-stack-tecnológico)
6. [Base de datos (PostgreSQL + PostGIS)](#6-base-de-datos-postgresql--postgis)
7. [Flujo de datos: subida, procesamiento y visualización](#7-flujo-de-datos-subida-procesamiento-y-visualización)
8. [Seguridad, roles y multi-tenant](#8-seguridad-roles-y-multi-tenant)
9. [Despliegue e infraestructura](#9-despliegue-e-infraestructura)
10. [Desarrollo local y comandos](#10-desarrollo-local-y-comandos)
11. [Métricas del proyecto](#11-métricas-del-proyecto)
12. [Documentación de gobierno](#12-documentación-de-gobierno-arquitectura-real)
13. [Referencias y documentación](#13-referencias-y-documentación)

---

## 1. Resumen ejecutivo (dirección / cliente)

### Qué es el producto

**DobackSoft StabilSafe V3** es una plataforma **multi-tenant** (varias empresas/clientes en la misma instalación) para:

- **Análisis de estabilidad y telemetría** de flotas de vehículos (CAN, GPS, rotativo, eventos).
- **Gestión operativa**: panel de control con KPIs, alertas, geocercas, reportes y exportación a PDF.
- **Uso típico**: flotas de vehículos de emergencia, parques/depósitos, conductores y sesiones de trabajo por día.

Cada **organización** tiene su flota, sus usuarios (gestores, operadores) y sus datos aislados. Un **ADMIN** puede ver y gestionar todas las organizaciones; un **MANAGER** solo la suya.

### Valor principal

| Área | Qué ofrece |
|------|------------|
| **Datos** | Subida de archivos (GPS, CAN, estabilidad); procesamiento automático; detección de eventos (estabilidad, velocidad, geocercas). |
| **Visualización** | Panel con KPIs (disponibilidad, tiempos, rotativo, incidencias, km, costes), mapas, gráficas y modo TV Wall. |
| **Operación** | Alertas, geocercas (entrada/salida), mantenimiento, reportes programados y exportación PDF en un clic. |
| **Extras** | IA (chat, patrones, recomendaciones), base de conocimiento, formación/conductores, observabilidad interna. |

### Cómo se usa (flujo típico)

1. **Subida** de archivos (formulario o carpeta/FTP) → el sistema extrae vehículo, fecha y asocia a sesiones.
2. **Procesamiento** automático → se generan sesiones, mediciones (GPS, CAN, estabilidad, rotativo) y eventos.
3. **Visualización** en Panel, Estabilidad, Telemetría, Geocercas, Operaciones, Reportes.
4. **Comparación** entre sesiones (estabilidad o CAN/GPS según el módulo).
5. **Exportación** a PDF (panel, sesiones, IA, comparadores).

### Estado actual

- **Backend:** Node.js + Express + TypeScript (API REST, ~600+ endpoints).
- **Frontend:** React + Vite + TypeScript (SPA con rutas protegidas).
- **Base de datos:** PostgreSQL con extensión PostGIS (geoespacial).
- **Producción:** Docker (PostgreSQL, Redis, Valhalla para mapas, backend, frontend con Nginx), CI/CD con GitHub Actions.

El sistema está **operativo**; el trabajo reciente se centra en calidad (tipado, consolidación de rutas y KPIs, Python legacy en Docker) sin cambiar de stack.

#### Auditoría 2026-03 — qué está hecho y qué falta

**Seguimiento detallado (checkboxes):** [PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md](PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md) §7. **Exploración por fases:** [2026-03-18-informe-subagentes-ejecucion.md](../plans/2026-03-18-informe-subagentes-ejecucion.md).

| Ámbito | Ya cubierto (alto nivel) | Falta (prioridad) |
|--------|---------------------------|-------------------|
| **Docker / Python** | **Fase 0 cerrada (2026-03-19):** imagen + VPS prod; criterios en [ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md](ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md) | Smoke local opcional para regresión; revisión si cambia imagen o paths |
| **Subida / API** | Unified, mass, sesión + Zod; `api.ts`; errores con `details`; DELETE sesión con UUID Zod | Política única **borrado** (`/sessions` vs `/sesion`); cablear o deprecar constantes muertas; retirada legacy C-Madrid |
| **KPI / BBDD** | Tabla de escritores; **`daily_kpi` upsert** desde Advanced en `storeKPIData` | Backfill si queréis histórico antes del cambio; **ProcessingLog** vs `processing_log`; auditoría BBDD |
| **CI / obs.** | `ci.yml` equilibrado; **Socket.IO eliminado** (opción A del [ADR](ADR-2026-03-socket-io-backend.md)) | **Sentry/APM** (decisión) |
| **Frontend** | Errores subida con `[CODE]` + `details`/`issues` | Reducir **`any`** (dashboards, sesiones); más pantallas con **errorDetails** / jobs ingesta |
| **Opcional** | — | Worker Python JSON (**3.15**) tras cerrar Fase 0 |

---

## 2. Qué es StabilSafe V3 y para qué sirve

### Definición breve

Plataforma de **análisis de estabilidad y telemetría vehicular (CAN/GPS)** con:

- Panel de control y KPIs.
- Eventos, alertas y geocercas.
- Reportes y exportación PDF.
- Multi-tenant por organización y roles (ADMIN / MANAGER).

### Core vendible

- Flota por organización.
- Ingesta y procesamiento de archivos (sesiones y eventos).
- KPIs operativos (disponibilidad, tiempos, rotativo, incidencias, km, costes).
- Estabilidad y telemetría CAN/GPS.
- Geocercas (geofences) y reportes programados.
- Exportación PDF en un clic.

El resto (IA, diagnósticos, observabilidad) es valor añadido o uso interno.

---

## 3. Funcionalidades por módulo

El menú oficial V3 es fijo; no se añaden módulos fuera de esta lista.

| Módulo | Ruta | Descripción |
|--------|------|-------------|
| **Panel de Control** | `/dashboard` | KPIs estratégicos, TV Wall, tendencias, alertas, mantenimiento. |
| **Estabilidad** | `/stability` | Métricas de estabilidad (horas conducción, km, rotativo clave 2/5, incidencias, eventos críticos). Gráficas, mapa de eventos, comparador entre sesiones, exportación PDF. |
| **Telemetría** | `/telemetry` | CAN + GPS en un solo módulo: pestañas Datos CAN, Mapa GPS, Alarmas configurables, Comparador CAN/GPS. |
| **Inteligencia Artificial** | `/ai` | Chat IA, patrones detectados, recomendaciones; generación de reportes PDF. |
| **Geofences** | `/geofences` | CRUD de zonas, eventos entrada/salida, tiempo dentro, violaciones; integración en mapa de Telemetría. |
| **Operaciones** | `/operations` | Eventos, alertas y mantenimiento (preventivo, correctivo, predictivo); calendario e historial. |
| **Reportes** | `/reports` | Reportes bajo demanda y programados; exportación PDF. |
| **Administración** | `/administration` | Solo ADMIN: parques, vehículos, geocercas, zonas, usuarios MANAGER, notificaciones. |
| **Config. Sistema** | `/admin` | Solo ADMIN: usuarios y organizaciones (API de admin), reportes automatizados. |
| **Base de Conocimiento** | `/knowledge-base` | Solo ADMIN (permiso KNOWLEDGE_BASE_VIEW). |
| **Mi Cuenta** | (perfil/settings) | Perfil, preferencias, notificaciones. |

Además existen rutas de **Formación** (casos de estudio, evaluaciones, conductores) y **Training** (kiosco, alumno, instructor, administración), y un **Visor** operativo.

---

## 4. Arquitectura técnica de alto nivel

```
┌─────────────────────────────────────────────────────────────────┐
│  USUARIOS (navegador)                                            │
│  ADMIN: todas las orgs │ MANAGER: solo su organización          │
└─────────────────────────────────────────────────────────────────┘
                                    │
                                    ▼
┌─────────────────────────────────────────────────────────────────┐
│  FRONTEND (React 18 + Vite + TypeScript) — Puerto 5174          │
│  Rutas protegidas, AuthContext, filtros por organización,       │
│  MUI + Tailwind, mapas Leaflet/TomTom, gráficas (Recharts, etc.) │
└─────────────────────────────────────────────────────────────────┘
                                    │ HTTP/HTTPS, WebSockets (alertas, geocercas)
                                    ▼
┌─────────────────────────────────────────────────────────────────┐
│  BACKEND (Node.js + Express + TypeScript) — Puerto 9998         │
│  JWT + cookies httpOnly, CSRF, rate limiting, CORS, Helmet       │
│  Middleware: authenticate → requireOrg (req.orgId)               │
│  ~600+ endpoints REST, workers BullMQ (reportes), cron jobs      │
└─────────────────────────────────────────────────────────────────┘
                                    │
          ┌─────────────────────────┼─────────────────────────┐
          ▼                         ▼                         ▼
┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
│  PostgreSQL 17   │   │  Redis 7         │   │  Valhalla        │
│  + PostGIS       │   │  Cache + BullMQ  │   │  (map-matching)  │
│  Prisma ORM      │   │  Cola reportes   │   │  opcional         │
└─────────────────┘   └─────────────────┘   └─────────────────┘
```

- **Frontend:** solo habla con el backend (API y WebSockets). Las URLs de API se configuran en `frontend/src/config/api.ts` (nunca hardcodear).
- **Backend:** toda la lógica de negocio; usa `req.orgId` (asignado por `requireOrg`) para multi-tenant. No se usa `organizationId` desde query/body en la lógica de negocio salvo el override documentado para ADMIN.
- **PostgreSQL:** persistencia principal; PostGIS para geometrías (geocercas, puntos GPS, eventos).
- **Redis:** caché y cola BullMQ para reportes programados.
- **Valhalla:** servicio opcional de map-matching (OSM).

---

## 5. Stack tecnológico

### Backend

| Componente | Tecnología |
|------------|------------|
| Runtime | Node.js 20+ |
| Framework | Express 4.18 |
| Lenguaje | TypeScript 5.8 |
| ORM | Prisma 6.17 |
| Base de datos | PostgreSQL 17 (driver `pg`), extensión PostGIS |
| Auth | JWT, cookies httpOnly, Passport (Google OAuth opcional), bcrypt |
| Colas | BullMQ + Redis (cola `reports`) |
| Jobs programados | node-cron (ingesta, alertas de ficheros faltantes, limpieza, métricas) |
| WebSockets | `ws` (alertas, geocercas) |
| Logs | Winston (rotación, niveles, JSON opcional) |
| PDF / ofimática | pdfkit, jspdf, docx |
| IA | OpenAI (integración en servicios de IA) |
| Geo | @turf/*, haversine-distance, PostGIS en BD |

El backend **no** expone una API en Flask; los scripts Python existentes se invocan como subprocesos (decodificación CAN, agrupación de sesiones, procesador legacy) y en Docker de producción deben estar correctamente integrados o sustituidos por lógica en Node/TS.

### Frontend

| Componente | Tecnología |
|------------|------------|
| Framework | React 18 |
| Build | Vite 6.x |
| Lenguaje | TypeScript 5.8 |
| UI | MUI (Material-UI), Ant Design, Tailwind CSS |
| Mapas | Leaflet, react-leaflet, TomTom Maps |
| Gráficas | Recharts, Chart.js, @ant-design/plots, d3 |
| Estado servidor | TanStack React Query |
| Estado global | Redux Toolkit (por ejemplo alertas, telemetría) + contextos (Auth, filtros, tema, etc.) |
| Rutas | React Router v6, lazy loading |
| Formularios | react-hook-form, Formik, yup |
| i18n | i18next, react-i18next |
| PDF cliente | jspdf, jspdf-autotable |

### Base de datos

- **Motor:** PostgreSQL 17.
- **Extensión:** PostGIS (geometrías, índices GIST).
- **Acceso:** Prisma (migraciones versionadas en `prisma/migrations/`).
- **Modelos:** 79 en `prisma/schema.prisma` (78 tablas efectivas; una con `@@ignore`).

### Infraestructura

- **Desarrollo:** `.\iniciar.ps1` (PowerShell) libera puertos 9998 y 5174, arranca backend y frontend, abre navegador. No se arrancan backend/frontend a mano por defecto.
- **Producción:** Docker Compose con servicios `db` (PostGIS), `redis`, `valhalla`, `backend`, `frontend` (Nginx sirviendo build estático).
- **CI/CD:** GitHub Actions (build, tests, validación de PR, guardrails, deploy en self-hosted runner).

---

## 6. Base de datos (PostgreSQL + PostGIS)

### Papel de la base de datos

- Persistir organizaciones, usuarios, vehículos, parques, zonas.
- Sesiones de trabajo y todas las mediciones (GPS, CAN, estabilidad, rotativo).
- Eventos (estabilidad, geocercas, velocidad, etc.) y alertas.
- KPIs por vehículo/día y por parque; reportes y reportes programados.
- Formación, conductores, casos de estudio, evaluaciones.
- Caché de geocodificación, límites de velocidad, métricas de observabilidad, etc.

### Dominios principales del modelo

| Dominio | Modelos representativos |
|---------|---------------------------|
| Multi-tenant | Organization, User, Vehicle, Park, Zone |
| Sesiones y mediciones | Session, GpsMeasurement, CanMeasurement, StabilityMeasurement, RotativoMeasurement |
| Eventos | Event, stability_events, EjecucionEvento, GeofenceEvent |
| Geocercas | Geofence, GeofenceRule, GeofenceVehicleState |
| KPIs | AdvancedVehicleKPI, VehicleKPI, daily_kpi, ParkKPI |
| Reportes | Report, ScheduledReport, InformeGenerado |
| Alertas | Alert, AlertRule, MissingFileAlert |
| Formación / training | TrainingUser, TrainingRoute, TrainingKiosk, conductores, conductor_exercises, case_studies, evaluations |
| Calidad y evidencia | DataQualityMetrics, Evidence, Lens |
| Sistema | AuditLog, KnowledgeDocument, aplicación y métricas de observabilidad |

### PostGIS

- **Geofence:** geometrías de polígonos/círculos para geocercas.
- **GpsMeasurement, stability_events, speed_limits_cache:** columnas de tipo geography/geometry e índices GIST para consultas espaciales (dentro de zona, distancia, etc.).
- Los servicios usan funciones como `ST_Contains`, `ST_DWithin`, `ST_Distance` vía Prisma `$queryRaw` o servicios dedicados (p. ej. `PostGISGeometryService`).

### Migraciones

- Historial en `prisma/migrations/` (múltiples migraciones desde init hasta sync de producción).
- Comando de estado: `npx prisma migrate status --schema=prisma/schema.prisma`.
- Aplicar en dev: desde backend, `npm run prisma:migrate` (o equivalente según proyecto).
- Nunca cerrar un PR con migraciones pendientes sin aplicar/revisar.

### Mantenimiento y auditoría

- Scripts y comandos de auditoría de BD (índices, FKs, bloat, ANALYZE) documentados en `AGENTS.md` y en `docs/04-auditorias/`.
- Tras subidas masivas se recomienda ejecutar análisis de tablas (p. ej. `maintenance:analyze-stale`) y validación post-subida.

---

## 7. Flujo de datos: subida, procesamiento y visualización

### Flujo estándar

```
Subida (formulario / FTP o carpeta)
    → Extracción de ID de archivo y vehículo
    → Si el vehículo no existe, se puede ofrecer crearlo
    → Asociación a sesión por día/hora/ID
    → Procesamiento automático (parsers en Node; opcionalmente Python para CAN)
    → Persistencia en PostgreSQL (Session, mediciones, eventos)
    → Visualización en Panel, Estabilidad, Telemetría, Geocercas, Operaciones, Reportes
    → Comparación (entre sesiones de estabilidad o CAN/GPS)
    → Exportación PDF en un clic
```

### Subida y procesamiento en backend

- **Rutas principales (2026-03):**
  - **Canónica manual (archivos Doback .txt):** `POST /api/upload-unified/unified` → `UnifiedFileProcessorV2`.
  - **Masiva por tipo (CAN/GPS/ESTABILIDAD/ROTATIVO):** `POST /api/mass-upload/upload-multiple` (misma tubería unificada).
  - **Sesión en cuatro ficheros:** `POST /api/sesion/upload`; **borrado de sesión por esa vía:** `DELETE /api/sesion/:sessionId` (respuestas con `code` estable).
  - **Cola / FTP / lotes:** `/api/uploads/*`; **legacy** `/api/upload/*` (backend deprecado; **sin consumidores en frontend** desde 2026-03 — retirada operativa del backend cuando se confirme).
  - **Ingesta automática:** `/api/ingestion/*`, `/api/automatic-upload/*`.
- **Frontend:** URLs de subida centralizadas en `frontend/src/config/api.ts` (`UPLOAD_ENDPOINTS`, `UPLOADS_API_ENDPOINTS`); errores de subida muestran mensaje + código API cuando existe. Pantalla **`/upload`:** solo **upload-unified** + enlaces a **Ingesta** y **Vehículos** (eliminados CMadrid auto, `analyze-cmadrid`, `files`, `recent-sessions` en UI).
- **Validación y errores homogéneos (plan 3.16):** en upload-unified, mass-upload y sesion/upload (Zod + Multer); cuerpo típico de error `{ success: false, message, code, error, details? }`.
- **Detalle operativo:** [mapa consumidores](../plans/2026-03-18-fase2-map-consumidores-subida.md) y [plan unificado](PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md).
- **Procesamiento:** `UnifiedFileProcessorV2` y servicios asociados: validación de FKs (org, usuario), agrupación por vehículo y fecha, detección de sesiones (`SessionDetectorV2`), correlación temporal, validación y persistencia con Prisma.
- **Parsers:** GPS, rotativo y estabilidad implementados en TypeScript; CAN puede usar script Python (`decodificador_can_unificado.py`) vía subproceso; en producción Docker debe asegurarse que esa ruta esté disponible o sustituida.
- **Ingesta automática:** cron cada X horas (p. ej. 6 h) que escanea carpetas y encola trabajos de procesamiento.

### Eventos y KPIs

- Los eventos de estabilidad y geocercas se generan en el backend (servicios de detección, reglas de geocercas) y se persisten en tablas como `stability_events`, `GeofenceEvent`, etc.
- Los KPIs por vehículo y día se calculan y almacenan en `AdvancedVehicleKPI`, `VehicleKPI`, `daily_kpi`, `ParkKPI`; existen solapamientos. **Guía de trabajo Fase 3:** [fuente-verdad-kpi (borrador ampliado)](../plans/2026-03-18-fuente-verdad-kpi-borrador.md) + [matriz consumidores](MATRIZ-KPI-CONSUMIDORES-V3.md).

### Reportes

- Reportes bajo demanda y programados (BullMQ, worker `reportWorker`, cola `reports`).
- Exportación PDF desde panel, sesiones, IA y comparadores.

---

## 8. Seguridad, roles y multi-tenant

### Endpoints públicos (sin autenticación)

- `POST /api/auth/login`, `POST /api/auth/register`, `POST /api/auth/refresh-token` (o equivalente).
- `GET /health`, `GET /api/health`.

Todo lo demás va detrás de autenticación (y donde toque, de `requireOrg`).

### Autenticación y autorización

- **Auth:** JWT + cookies httpOnly, Passport; en rutas protegidas se usa `authenticate` y después `requireOrg`.
- **requireOrg:** asigna `req.orgId`. Para MANAGER/USER es la organización del usuario; para ADMIN puede fijarse desde query/body/X-Organization-ID según la configuración documentada.
- **Handlers:** usan **solo** `req.orgId`; no se usa `req.query.organizationId` ni `req.body.organizationId` en lógica de negocio salvo el override de ADMIN en el middleware.
- **Roles:** ADMIN (acceso total a todas las organizaciones), MANAGER (solo su organización). Otros roles (OPERATOR, VIEWER) si existen están definidos en el modelo de usuarios.

### Seguridad adicional

- Rate limiting en `/api/auth` y en el resto de `/api`.
- CORS configurado (origen desde config; en producción sin wildcard).
- Helmet, CSRF en rutas de API (excepto auth y health).
- Límite de tamaño de cuerpo (p. ej. 10 MB).

### Multi-tenant

- Toda la datos sensibles se filtran por `organizationId`; el valor efectivo viene de `req.orgId` para evitar que un usuario vea o modifique datos de otra organización.

---

## 9. Despliegue e infraestructura

### Docker (producción)

- **db:** PostgreSQL 17 + PostGIS (puerto 5433:5432), volumen persistente, healthcheck con `pg_isready`.
- **valhalla:** servicio de map-matching (puerto 8002), opcional.
- **redis:** Redis 7 (puerto 6379), AOF, límite de memoria, política allkeys-lru.
- **backend:** imagen propia; ejecuta `prisma migrate deploy` y luego `node dist/src/index.js` (puerto 9998); healthcheck con `/api/health`; montaje de ruta de datos de ingesta si aplica.
- **frontend:** build estático servido por Nginx (puerto 5174 hacia 80 interno).

El backend depende de que `db` y `redis` estén healthy antes de arrancar.

### CI/CD

- **Build y tests:** en push/PR a main (backend y frontend: build, lint, tests).
- **Validación de PR:** título, archivos prohibidos, detección de `console.log` y URLs hardcodeadas.
- **Guardrails:** escaneo y pruebas de fitness.
- **Deploy:** en push a main (o manual), build por rutas (backend/frontend/critical), push de imágenes a GHCR, despliegue en self-hosted runner (VPS) con scripts en `scripts/deploy/`.
- **Tareas programadas:** limpieza de logs, comprobación de dependencias, auditoría de seguridad, estadísticas de proyecto.

### Backup

- Backups de PostgreSQL con scripts (p. ej. `pg_dump`, opcionalmente comprimido) y restauración documentada; opcionalmente endpoint de backup (ADMIN) que invoca scripts.
- Redis no se considera crítico para backup; existe script opcional de backup de Redis.

### Puertos fijos

- Backend: **9998**.
- Frontend: **5174** (en desarrollo; en producción Nginx puede exponer otro puerto según configuración).

---

## 10. Desarrollo local y comandos

### Inicio del sistema

- **Método oficial:** desde la raíz del repo, `.\iniciar.ps1` (PowerShell).
- El script libera los puertos 9998 y 5174, comprueba `.env` y Prisma, regenera el cliente Prisma, inicia backend y frontend en ventanas separadas, comprueba salud y puede abrir el navegador.

### Comandos útiles

| Ámbito | Setup | Desarrollo | Build | Tests |
|--------|--------|------------|-------|--------|
| Backend | `cd backend && npm install` | `npm run dev` (o `iniciar.ps1` desde raíz) | `npm run build` | `npm test` |
| Frontend | `cd frontend && npm install` | `npm run dev` (o `iniciar.ps1`) | `npm run build` | `npm test` |
| Prisma | Cliente: `cd backend && npm run prisma:generate` | — | — | — |
| Prisma migraciones | Schema en `prisma/schema.prisma` | Estado: `npx prisma migrate status --schema=prisma/schema.prisma` | Aplicar en dev: `cd backend && npm run prisma:migrate` | — |

### Health

- `GET http://localhost:9998/health` y `GET http://localhost:9998/api/health` devuelven estado (healthy/degraded/unhealthy) y comprobaciones de BD, Redis, disco, uptime. 503 solo cuando el estado es unhealthy.

---

## 11. Métricas del proyecto

A título orientativo (las cifras pueden variar con el tiempo):

| Concepto | Aproximación |
|----------|----------------|
| Archivos backend (`backend/src`) | ~840+ |
| Archivos frontend (`frontend/src`) | ~770+ |
| Modelos Prisma | 79 (78 tablas efectivas) |
| Enums en schema | ~35 |
| Endpoints API | ~600+ |
| Módulos de rutas | ~80 |
| Archivos de servicios (backend) | ~240+ |
| Páginas/vistas (frontend) | ~84 |
| Componentes (frontend) | ~350+ |
| Migraciones Prisma | 32 (carpetas en `prisma/migrations/`) |

---

## 12. Documentación de gobierno (arquitectura real)

Además del posicionamiento de este resumen, el equipo mantiene fuentes de verdad sobre invariantes, dominios, KPIs, Python y API:

| Documento | Contenido |
|-----------|-----------|
| [SSOT-INVARIANTES-DOMINIO-V3.md](SSOT-INVARIANTES-DOMINIO-V3.md) | Sesión, multi-tenant, capas fuente/derivado, reproceso, ingesta. |
| [MAPA-DOMINIOS-OWNERSHIP-V3.md](MAPA-DOMINIOS-OWNERSHIP-V3.md) | Dominios, tablas, APIs y jobs por área. |
| [MATRIZ-KPI-CONSUMIDORES-V3.md](MATRIZ-KPI-CONSUMIDORES-V3.md) | Qué pantalla/endpoint lee qué tabla KPI. |
| [ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md](ESTRATEGIA-PYTHON-SUBSISTEMA-V3.md) | Decisión A/B/C y criterios Docker. |
| [TAXONOMIA-API-V3.md](TAXONOMIA-API-V3.md) | Prefijos API: oficial / deprecated / legacy / interno. |
| [GUIA-AUDITORIA-TENANT-V3.md](GUIA-AUDITORIA-TENANT-V3.md) | Grep y checklist para fugas multi-tenant (raw SQL, workers). |
| [HEALTH-FUNCIONAL-CHECKLIST-V3.md](HEALTH-FUNCIONAL-CHECKLIST-V3.md) | Más allá de `/api/health`: colas, ingesta, drift KPI. |
| [INVENTARIO-PDF-FUENTES-V3.md](INVENTARIO-PDF-FUENTES-V3.md) | Cada PDF de exportación y su tabla/servicio origen. |
| [REPORTES-HTML-MODULOS-TEMPLATES-V3.md](REPORTES-HTML-MODULOS-TEMPLATES-V3.md) | BullMQ/Puppeteer: qué hace cada `module`/`template` (incl. mock dashboard). |

---

## 13. Referencias y documentación

| Documento | Contenido |
|-----------|-----------|
| `AGENTS.md` (raíz) | Reglas para agentes y desarrolladores: qué es el proyecto, reglas de estado, multi-tenant, auth, seguridad, comandos, Prisma, DoD. |
| `docs/00-GENERAL/PLAN-AUDITORIA-STABILSAFE-V3-UNIFICADO.md` | Plan de auditoría, fortalezas, deuda técnica, fases de trabajo, criterios de hecho, fuera de alcance. |
| `docs/00-GENERAL/ADR-2026-03-socket-io-backend.md` | Decisión Socket.IO (no montado): eliminar vs integrar (Fase 4). |
| `docs/plans/2026-03-18-informe-subagentes-ejecucion.md` | Resultado exploración por fases (subagentes) + revisión. |
| `docs/00-GENERAL/PASO-A-PASO-COLA-V3.md` | Orden operativo paso a paso (Fase 0 → 4, mini-sprint código, UI, opcional, DoD). |
| `docs/00-GENERAL/ARQUITECTURA-COMPLETA-SISTEMA-V3.md` | Arquitectura detallada, roles, permisos, módulos. |
| `docs/AGENTS.md` | Convenciones de documentación (SSOT, entregas por mes, un documento final por fase). |
| `docs/04-auditorias/` | Informes de auditoría de base de datos. |
| `docs/plans/` | Planes detallados por fase (pipeline, capas de datos, KPI, etc.). |
| `docs/plans/2026-03-18-fase2-map-consumidores-subida.md` | Mapa pantalla→ruta de subida; constantes `api.ts` y estado 3.16. |
| `frontend/src/config/api.ts` | Configuración de API (base URL, timeouts, endpoints); referencia obligada para no hardcodear URLs. |

---

*Documento generado como resumen único del proyecto StabilSafe V3 para dirección, cliente y desarrolladores. La sección 12 enlaza documentos de gobierno para auditoría de arquitectura real.*
