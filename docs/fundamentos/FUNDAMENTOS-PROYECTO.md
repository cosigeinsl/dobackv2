# Fundamentos del proyecto — DobackSoft StabilSafe

> Documento maestro. Lectura obligada antes de abordar cambios arquitectónicos o incorporar nuevos colaboradores. Complementado por el resto de archivos en esta carpeta.

**Fecha de última revisión:** 2026-04-16
**Estado del sistema:** v3.0.0 (producción)

---

## 1. Qué es DobackSoft StabilSafe

Plataforma web **multi-tenant** para el análisis de estabilidad vehicular a partir de datos **CAN + GPS**, orientada a flotas profesionales (emergencias, transporte especializado, servicios técnicos).

El sistema cubre el ciclo completo:

```
Ingesta de sesión  →  Procesamiento asíncrono  →  Detección de eventos  →
  →  Indicadores agregados (KPIs)  →  Dashboards + alertas + reportes + IA
```

No es prototipo: es producto comercial en operación (v3.0.0 backend) con **895 commits en 189 días, 8 autores** y **4 auditorías sistemáticas completas** (v9-v12) sobre el ciclo 2025-10 → 2026-04.

## 2. Invariantes críticas (lo que NUNCA debe romperse)

### 2.1 Aislamiento multi-tenant

**Ningún usuario de una organización debe poder acceder a datos de otra organización**, excepto ADMIN con cambio explícito y auditado de contexto.

Mecanismo:
- Middleware `requireOrg` (`backend/src/middleware/requireOrg.ts`) lee `req.orgId` desde JWT o sobreescritura ADMIN
- **Todas** las queries Prisma en servicios filtran por `organizationId`
- Nunca leer `req.query.organizationId` en lógica de negocio — solo `req.orgId`

Protección:
- `backend/src/__tests__/unit/multitenancy.unit.test.ts` — unitario
- `backend/src/__tests__/integration/multitenancy.integration.test.ts` — integración (diseñado para fallar ante regresión)

**Regla operativa:** añadir una ruta nueva sin `requireOrg` es una regresión. CI debe fallar si ocurre.

### 2.2 Autenticación y secretos

Secretos obligatorios en `.env` — el servicio no arranca sin ellos:
- `JWT_SECRET`, `JWT_REFRESH_SECRET`
- `REDIS_PASSWORD`, `POSTGRES_PASSWORD`, `POSTGRES_USER`, `POSTGRES_DB`
- `CORS_ORIGIN` (origen permitido)

Nunca committear secretos al repo. `.env` está en `.gitignore`.

### 2.3 Exposición de red

En producción, **todos los servicios escuchan solo en `127.0.0.1`**. El acceso externo es exclusivamente vía proxy TLS (fuera del stack Docker).

### 2.4 Backups

`pg_dump` comprimido diario a las 03:00 UTC con retención de 7 días (servicio `db-backup` en `docker-compose.yml`). **Un backup sin verificación de restauración no es un backup válido**; ensayar restauración periódicamente.

## 3. Arquitectura (resumen)

Cuatro capas:

| Capa | Qué | Dónde |
|------|-----|-------|
| Presentación | SPA React + Vite | `frontend/` |
| Servicio | API Express + Workers | `backend/src/` |
| Persistencia | PostgreSQL + PostGIS + pgvector + Redis | Docker `db`, `redis` |
| Integraciones | Valhalla, OpenAI, SMTP | Docker `valhalla` + servicios externos |

Diagrama completo: `docs/fundamentos/_generated/despliegue.md` o Figura 1 del TFG.

## 4. Stack técnico verificado

### Backend (`backend/package.json`, `dobacksoft-backend@3.0.0`)

- Runtime: **Node.js + TypeScript 5.9**
- Framework: **Express 4.18**
- ORM: **Prisma 6.19** (schema único en `prisma/schema.prisma`, raíz)
- DB: **PostgreSQL 17** + **PostGIS** (geoespacial) + **pgvector** (embeddings)
- Cache + colas: **Redis 7** (ioredis) + **BullMQ 5.71**
- Auth: **bcrypt + JWT + Passport + Google OAuth**
- Security: Helmet + csrf-csrf + express-rate-limit
- Validación: **Zod 3.22** + Joi
- Logging: **Winston 3.11** + daily-rotate-file
- IA: **OpenAI SDK 6.33**
- Geoespacial: `@turf/*` 7.x + haversine-distance + `osm-pbf-parser`
- PDF/Docs: pdfkit + Puppeteer + jspdf + docx
- Testing: **Jest 29** + supertest
- API docs: swagger-ui-express

### Frontend (`frontend/package.json`, `DobackSoft-frontend@0.1.0`)

- Framework: **React 18.2**
- Build: **Vite 6.3**
- Estado servidor: **TanStack React Query 5.24**
- Estado cliente: **Zustand 5**
- Routing: react-router-dom 6.30
- UI: MUI 5.17 + Emotion + Tailwind CSS 4.2
- Mapas: Leaflet 1.9 + react-leaflet + TomTom Web SDK 6.25
- Gráficos: Chart.js 4.5 + Recharts + D3 v7.9
- i18n: i18next 26
- Exports: jspdf + exceljs + file-saver + html2canvas
- Testing: **Playwright 1.52** (E2E) + **Vitest 4.1** (unit)

### Infraestructura (Docker Compose producción)

6 servicios, todos en `127.0.0.1`:

| Servicio | Imagen | Memoria | Puerto | Rol |
|----------|--------|---------|--------|-----|
| `db` | postgres custom + pgvector | — | 5433 | PostgreSQL + PostGIS |
| `valhalla` | nilsnolde/docker-valhalla 3.5.1 | 4 GB | 8002 | Map matching (tiles Madrid) |
| `redis` | redis:7-alpine | 256 MB | 6379 | Cache + colas (LRU) |
| `backend` | ghcr.io/hermoso92/dobacksoft-backend:3.0.0 | 2 GB | 9998 | API Node + Express |
| `frontend` | ghcr.io/hermoso92/dobacksoft-frontend:3.0.0 | 512 MB | 5174 | nginx + build Vite |
| `db-backup` | postgres:17-alpine | 256 MB | — | pg_dump diario 7d |

## 5. Organización del código

### Backend (`backend/src/`)

- `controllers/` — 70 controladores, adaptadores HTTP delgados
- `services/` — ~200 servicios, lógica de negocio pura (testeable sin Express)
- `routes/` — 108 archivos de rutas, montaje declarativo
- `middleware/` — 51 piezas de middleware transversal
- `config/` — `database.ts`, `logger.ts`, `env.ts`, `passport.ts`, `paths.ts`
- `__tests__/` — unit + integration (Jest)

**Flujo de petición:**
```
Request → authenticate → requireOrg → [requireRole] → controlador → servicio → Prisma → response
```

Ningún controller debe implementar lógica de negocio. Ningún servicio debe saber de Express.

### Frontend (`frontend/src/`)

- `api/` — módulos HTTP organizados por dominio (URL base única en `config/api.ts`)
- `hooks/` — 85+ hooks custom (React Query principalmente)
- `store/` — 4 stores Zustand (alert, commandCenter, stability, telemetry)
- `components/` — UI puro sin conocimiento de dominio
- `pages/` — 97 páginas = layout + componentes + hooks

**Regla dura:** nunca hardcodear URL del backend. Todas en `frontend/src/config/api.ts`.

## 6. Modelo de datos

**99 entidades Prisma + 42 enums.** Detalle completo en `_generated/modelo-datos.md` (regenerable) o Anexo A del TFG.

**Entidades centrales del ciclo operativo:**

```
Organization ──┬── User
               ├── Park ── Vehicle ── Session ──┬── GpsMeasurement
               ├── Vehicle ──── VehicleKPI      ├── CanMeasurement
               ├── Geofence ── GeofenceRule ── Alert
               └── AuditLog
```

Detalle ampliado: Figura 2 del TFG + `_generated/modelo-datos.md`.

## 7. Pipeline de datos principal

Flujo desde la carga de un fichero de sesión hasta los KPIs consultables:

```
1. Usuario carga fichero (multipart) → POST /api/sessions
2. Backend:
   a. Valida integridad (parser robusto)
   b. Crea Session (status=PENDING)
   c. Encola job en BullMQ (Redis)
   d. Devuelve 202 Accepted
3. Worker toma el job:
   a. Lee Session + mediciones (Prisma)
   b. Invoca Valhalla para map-matching de traza GPS
      • Si Valhalla indisponible → motor local de límites (OSM PBF importado)
   c. Aplica pipeline de detectors:
      • ImpactDetector
      • SlopeDetector (pendientes)
      • EventDetectorWithGPS (velocidad contextual)
      • CompoundEventDetector (correlación de señales)
   d. Persiste Event + StabilityMeasurement + VehicleKPI
   e. Actualiza Session (status=COMPLETED)
4. Usuario consulta dashboard → GET /api/kpis, /api/events
   a. API filtra por orgId (requireOrg middleware)
   b. Devuelve datos agregados
```

**Detalle de algoritmos:** `algoritmos/ESTABILIDAD-DETECCION.md` (pendiente — crítico).

## 8. Subsistemas diferenciados

### 8.1 Subsistema de formación

Sistema independiente con:
- Autenticación propia (`training_token` JWT distinto del principal)
- Middleware `requireFormacion` / `requireFormacionCompleta`
- 46 endpoints dedicados en `backend/src/routes/training.ts`
- Entidades propias: `TrainingUser`, `TrainingRoute`, `TrainingKiosk`, `TrainingSession`, `SessionEvaluation`, `TrainingExamConfig`, `conductor_*`

**Desacoplado a propósito** para poder comercializarse como producto autónomo para centros de formación vial y cuerpos de emergencia.

### 8.2 FleetMind — asistente conversacional con IA

RAG (Retrieval-Augmented Generation) sobre los datos de la organización del usuario.

Características críticas:
- **Encapsulación backend**: claves OpenAI nunca en frontend
- **Aislamiento tenant**: contexto RAG filtrado por `orgId` ANTES de llamar al modelo
- **pgvector integrado** en PostgreSQL (no almacén vectorial adicional)
- Componentes: `ChunkingService`, `EmbeddingService`, `RetrievalService`, `AlertScoringService`, `FleetMindController`, `indexingHooks`
- Pruebas específicas: `backend/src/__tests__/fleetmind/`

**Validación:** solo se validan los componentes deterministas del pipeline. La respuesta final del LLM queda fuera del alcance de pruebas automatizadas por diseño.

### 8.3 Geofences tiempo real

40 endpoints + motor de reglas sobre geometrías PostGIS indexadas espacialmente.

Reglas configurables: entrada, salida, permanencia prolongada, velocidad máxima contextual.

## 9. Convenciones de código (CRÍTICAS)

### Multi-tenant
- `req.orgId` SIEMPRE, nunca `req.query.organizationId` en lógica de negocio
- `authenticate + requireOrg` en todas las rutas de negocio

### Auth
- Usar `authenticate` (moderno), NO el legacy `requireAuth`
- Orden: `router.use(authenticate); router.use(requireOrg);`

### URLs en frontend
- Único lugar de URLs: `frontend/src/config/api.ts`
- Agrupadas por dominio (`DASHBOARD_ENDPOINTS`, etc.)

### Logging
- Backend: **Winston**, nunca `console.log` en código de producto
- Frontend: utility `logger`, no `console.*`

### Prisma
- Schema en `prisma/schema.prisma` (raíz del repo, NO en `backend/prisma/`)
- Generar: `cd backend && npm run prisma:generate`
- Migraciones: `npx prisma migrate status --schema=prisma/schema.prisma`

### Puertos fijos
- Backend: `9998` · Frontend: `5174` · **No cambiar**

### Arranque desarrollo
- Windows: `.\iniciar.ps1`
- macOS/Linux: `./iniciar.sh`

## 10. Deuda técnica reconocida

Documentada en el plan de mantenimiento correctivo del TFG (§5.6.1). Priorizada:

| Ítem | Impacto | Coste | Prioridad |
|------|---------|-------|-----------|
| Reconciliación schema Prisma↔BD (6 mismatches onDelete) | Alto | Bajo | **P1** |
| Consolidación KPIs duplicados (2 rutas divergentes) | Alto | Alto | **P1** |
| Deuda tipado backend (~1.151 `: any`) | Medio | Medio | P2 |
| Fragmentación god files controllers | Bajo | Alto | P3 |

**Estrategia:** P2 y P3 se absorben con regla boy scout (tocar cuando ya se toca el código por razón funcional). P1 requiere ventana dedicada.

## 11. Decisiones arquitectónicas (ver ADRs)

Decisiones mayores documentadas en [`adr/`](./adr/):

- **ADR-0001**: Prisma como ORM
- **ADR-0002**: Multi-tenant por filtrado orgId (no multi-schema)
- **ADR-0003**: Valhalla para map-matching
- **ADR-0004**: pgvector en PostgreSQL (no Pinecone/Weaviate)
- **ADR-0005**: Redis doble rol (cache + colas)
- **ADR-0006**: Express sobre NestJS/Fastify
- **ADR-0007**: TypeScript extremo a extremo
- **ADR-0008**: Frontend SPA sin SSR
- **ADR-0009**: BullMQ para procesamiento asíncrono
- **ADR-0010**: Metodología propia de auditoría 5-fases
- **ADR-0011**: Subsistema de formación desacoplado
- **ADR-0012**: JWT en cookies HttpOnly (no localStorage)
- **ADR-0013**: Encapsulación del cliente LLM en backend

## 12. Puntos de entrada clave del código

| Archivo | Qué hace |
|---------|----------|
| `backend/src/index.ts` | Arranque Express, registro de rutas |
| `backend/src/app.ts` | Config middlewares, CORS, Helmet |
| `backend/src/routes/index.ts` | Router principal (montaje declarativo) |
| `backend/src/config/database.ts` | Conexión Prisma |
| `backend/src/config/logger.ts` | Winston + daily rotate |
| `backend/src/middleware/requireOrg.ts` | **INVARIANTE multi-tenant** |
| `backend/src/services/StabilityProcessor.ts` | Core del pipeline de análisis |
| `backend/src/services/CANDecoderService.ts` | Parser de tramas CAN |
| `frontend/src/App.tsx` | Rutas React Router, layout principal |
| `frontend/src/config/api.ts` | **TODAS las URLs de la API** |
| `prisma/schema.prisma` | Modelo de datos completo |
| `docker-compose.yml` | Stack producción |

## 13. Observabilidad

- **Backend**: Winston con rotación diaria de logs
- **Endpoints `/observability`** (25 endpoints): métricas, estado colas, carga workers, latencia API, estado servicios externos
- **Healthchecks Docker** en todos los servicios (reinicio automático si falla)
- **Auditorías internas trimestrales**: metodología 5 fases (BASELINE → FINDINGS → CLOSURE → DELTA → JUDGMENT), cuatro ejecutadas (v9-v12)

## 14. Métricas del sistema (snapshot abril 2026)

| Métrica | Valor |
|---------|-------|
| Commits | 895 |
| Días de desarrollo | 189 |
| Ritmo | 4,7 commits/día |
| Autores | 8 |
| Endpoints REST | 804 |
| Archivos de ruta | 108 |
| Controllers | 70 |
| Services | ~200 |
| Middleware | 51 |
| Modelos Prisma | 99 |
| Enums Prisma | 42 |
| Páginas frontend | 97 |
| Stores Zustand | 4 |
| Hooks custom | 85+ |
| Tests Jest backend | 86 |
| Auditorías | 4 (v9-v12) |

---

## Referencias complementarias dentro de esta carpeta

- **Glosario** → [`GLOSARIO.md`](./GLOSARIO.md)
- **ADRs** → [`adr/README.md`](./adr/README.md)
- **Algoritmos de estabilidad** → [`algoritmos/ESTABILIDAD-DETECCION.md`](./algoritmos/ESTABILIDAD-DETECCION.md) *(pendiente)*
- **Parametrización admin** → [`parametrizacion/ADMIN-PARAMETROS.md`](./parametrizacion/ADMIN-PARAMETROS.md) *(pendiente)*
- **Runbooks** → [`runbooks/`](./runbooks/) *(pendientes)*
- **Modelo de datos autogenerado** → [`_generated/modelo-datos.md`](./_generated/modelo-datos.md)
- **Catálogo de endpoints autogenerado** → [`_generated/endpoints.md`](./_generated/endpoints.md)
- **Configuración de despliegue autogenerada** → [`_generated/despliegue.md`](./_generated/despliegue.md)

## Referencias fuera de esta carpeta

- [`AGENTS.md`](../../AGENTS.md) (raíz) — instrucciones para agentes
- [`CLAUDE.md`](../../CLAUDE.md) — convenciones del proyecto
- [`docs/DOBACKSOFT-V3-DOCUMENTACION.md`](../DOBACKSOFT-V3-DOCUMENTACION.md) — documentación histórica
- `TFT_DobackSoft_v20.docx` (fuera del repo) — memoria académica completa del proyecto
