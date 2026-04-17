# DobackSoft — DobackSoft V3

## Resumen

Plataforma multi-tenant de análisis de estabilidad y telemetría vehicular (CAN/GPS). Gestiona flotas por organización: ingesta de archivos de sesiones, procesamiento de eventos, KPIs operativos, geocercas, reportes PDF y exportación. Producto comercial en estado activo (v3.0.0 backend). El módulo de formación/training es un submódulo separado dentro del mismo repo.

## Stack

- **Backend:** Node.js + Express 4, TypeScript 5.8, Prisma 6 (ORM), PostgreSQL 17 + PostGIS
- **Frontend:** React 18, Vite 6, TypeScript 5.8, Tailwind CSS 4, Zustand (stores puntuales), React Query 5
- **UI libs:** MUI 5, Leaflet/react-leaflet, Chart.js, Recharts
- **Auth:** JWT (jsonwebtoken), Passport (Google OAuth), bcrypt
- **Queue/Cache:** BullMQ 5, Redis 7 (ioredis), node-cron 3
- **Maps routing:** Valhalla (map matching), TomTom SDK, OpenStreetMap/OSM PBF import
- **AI:** OpenAI SDK 4
- **Testing:** Jest 29 (backend, unit + integration), Playwright 1.52 (E2E frontend)
- **Infra:** Docker Compose (PostgreSQL + PostGIS, Redis, Valhalla, backend, frontend)

## Documentación: fuentes reales

| Qué | Dónde |
|-----|--------|
| Reglas multi-tenant, auth, DoD, Prisma | [AGENTS.md](AGENTS.md) (raíz) |
| Stack y estado frontend (Zustand, Query, Context) | [docs/DOBACKSOFT-V3-DOCUMENTACION.md](docs/DOBACKSOFT-V3-DOCUMENTACION.md) |
| Inicio del sistema | [docs/DOBACKSOFT-V3-DOCUMENTACION.md](docs/DOBACKSOFT-V3-DOCUMENTACION.md) |
| Rutas y páginas frontend vigentes | [docs/FRONTEND-CATALOGO-PAGINAS.md](docs/FRONTEND-CATALOGO-PAGINAS.md) |
| Índice de documentación viva | [docs/README.md](docs/README.md) |
| Auditorías recientes | `docs/CALIDAD/` (AUDIT-v9-CLOSABLE hasta AUDIT-v15-KARPATHY) |
| Informes históricos sueltos | raíz de `docs/` (p. ej. `AUDIT-2026-04-12-EXPRESS.md`, `AUDITORIA-PIPELINE-DASHBOARD.md`) |

## Estructura Actual Verificada

Rutas verificadas hoy en el repo. No asumir carpetas aspiracionales fuera de esta lista sin comprobarlas primero.

```
/
├── backend/              # API Express — src/ tiene controllers, services, routes, middleware
│   ├── src/
│   │   ├── controllers/  # Un controller por dominio (Auth, Vehicle, Stability, KPI, etc.)
│   │   ├── services/     # Lógica de negocio (StabilityProcessor, AIService, AlertService...)
│   │   ├── routes/       # Un archivo .ts por grupo de endpoints
│   │   ├── middleware/   # auth.ts, requireOrg, rateLimit, csrf, errorHandler, cache...
│   │   ├── config/       # database.ts, logger.ts, env.ts, passport.ts, paths.ts
│   │   └── __tests__/    # Tests unitarios e integración (Jest)
│   └── jest.config.js
├── frontend/             # SPA React + Vite
│   └── src/
│       ├── components/   # Componentes UI (flat + subdirectorios por dominio)
│       ├── pages/        # Páginas por ruta (Dashboard, Estabilidad, Geofences, etc.)
│       ├── store/        # Zustand (alert, stability, telemetry); Context en contexts/
│       ├── api/          # Módulos de llamadas HTTP por dominio
│       └── config/
│           └── api.ts    # ÚNICO lugar de URLs/endpoints — NUNCA hardcodear
├── prisma/
│   └── schema.prisma     # Schema Prisma (raíz del repo, no en backend/)
├── scripts/              # Scripts operativos, auditoría, verificación y utilidades (hoy mayormente flat)
├── database/             # SQL y notas DBA
├── docs/                 # Documentación viva + auditorías + material visual
├── docker-compose.yml    # Stack completo producción
├── docker-compose.dev.yml
├── playwright.e2e.config.ts  # Config E2E raíz
├── AGENTS.md             # Instrucciones principales para agentes
└── docs/README.md        # Índice de documentación del proyecto
```

## Estructura Objetivo

- `docs/00-*`, `docs/MODULOS/*`, `docs/API/`, `docs/DESARROLLO/`, `docs/INFRAESTRUCTURA/`: trátalo como estructura deseada para nueva documentación, no como garantía de existencia actual.
- `scripts/testing`, `scripts/setup`, `scripts/utils`, etc.: son una taxonomía útil, pero hoy el repo sigue usando `scripts/` de forma bastante plana.
- Antes de citar una ruta de docs o scripts como fuente de verdad, verificá que exista.

## Skills Recomendados

- `~/.claude/skills/react-19/SKILL.md` — frontend components y hooks (React 18, compatible)
- `~/.claude/skills/typescript/SKILL.md` — todo el código TypeScript (frontend + backend)
- `~/.claude/skills/tailwind-4/SKILL.md` — estilos con TailwindCSS en frontend
- `~/.claude/skills/zod-4/SKILL.md` — validaciones (Zod usado en backend)
- `~/.claude/skills/playwright/SKILL.md` — tests E2E y automatización Playwright del repo
- `.agents/skills/supabase-postgres-best-practices/SKILL.md` — queries y schema Prisma/PostgreSQL
- `.agents/skills/vercel-react-best-practices/SKILL.md` — patrones React en frontend
- `.agents/skills/systematic-debugging/SKILL.md` — debugging de bugs complejos
- `.claude/skills/audit-dobacksoft/SKILL.md` — auditoría forense del proyecto (16 agentes, quick audit)
- `.cursor/rules/gentleman-dobacksoft.mdc` — tono Gentleman + jerarquía DobackSoft (**siempre** en Cursor)
- `.cursor/skills/gentleman-dobacksoft/SKILL.md` — detalle Gentleman.Dots / instalación

## Convenciones del Proyecto

*(Detalle completo en [AGENTS.md](AGENTS.md).)*

**Multi-tenant (CRÍTICO):**
- Los handlers solo usan `req.orgId` — NUNCA leer `req.query.organizationId` en lógica de negocio
- El único lugar donde se puede leer orgId de query/body es `backend/src/middleware/requireOrg.ts`
- ADMIN puede sobreescribir orgId vía middleware; MANAGER solo ve su org

**Auth:**
- Usar `authenticate` + `requireOrg` en rutas protegidas — NO el legacy `requireAuth`
- Orden obligatorio: `router.use(authenticate); router.use(requireOrg);`

**URLs en frontend:**
- SIEMPRE usar `frontend/src/config/api.ts` — nunca hardcodear `localhost:9998` u otra URL
- Endpoints agrupados por dominio: `DASHBOARD_ENDPOINTS`, `STABILITY_ENDPOINTS`, `AI_ENDPOINTS`, etc.

**Logging:**
- Backend: usar `logger` (Winston) — nunca `console.log` en código de producto
- Frontend: Logger utility existe y está bien integrado (20+ archivos lo usan). Solo 2 archivos tienen `console.*`: `logger.ts` (4 bindings internos, correcto) y `diagnosticar-grafica.js` (script de diagnóstico eliminado). ESLint `no-console` configurado como warn.

**TypeScript:**
- No usar `: any` sin justificación explícita (deuda técnica existente, no la agraves)

**Prisma:**
- El schema está en `prisma/schema.prisma` (raíz), NO en `backend/prisma/`
- Para generar cliente: `cd backend && npm run prisma:generate`
- Para migrar: `npx prisma migrate status --schema=prisma/schema.prisma`

**Puertos fijos:**
- Backend: `9998` | Frontend: `5174` — no cambiar

**Inicio en desarrollo:**
- Windows: `.\iniciar.ps1` desde raíz
- macOS/Linux: `./iniciar.sh` desde raíz (`chmod +x iniciar.sh` la primera vez)

**Módulo formación:**
- Subdirectorio `training/` dentro de controllers/routes/services del backend
- En frontend, verificar rutas y pantallas vigentes en `docs/FRONTEND-CATALOGO-PAGINAS.md`; no asumir un path fijo sin comprobarlo
- Auth separada con `training_token` JWT propio

## Puntos de Entrada Clave

- `backend/src/index.ts` — arranque Express, registro de rutas
- `backend/src/app.ts` — configuración de la app (middlewares, cors, helmet)
- `backend/src/routes/index.ts` — router principal (ver también `index.refactored.ts`)
- `backend/src/config/database.ts` — conexión Prisma
- `backend/src/config/logger.ts` — configuración Winston
- `frontend/src/App.tsx` — rutas React Router, layout principal
- `frontend/src/config/api.ts` — todas las URLs de la API
- `frontend/src/store/*.ts` — Zustand (no hay `store/index.ts` global Redux)
- `prisma/schema.prisma` — modelo de datos completo
- `docker-compose.yml` — stack de producción (PostgreSQL+PostGIS, Redis, Valhalla, backend, frontend)

## Notas Operativas

- **Inicio por plataforma:** Windows → `iniciar.ps1`; macOS/Linux → `./iniciar.sh` (paridad con el .ps1). Ver [docs/DOBACKSOFT-V3-DOCUMENTACION.md](docs/DOBACKSOFT-V3-DOCUMENTACION.md).
- **Valhalla:** servicio de map-matching y speed limits. Usa OSM data de Madrid/España. Arranque lento (hasta 600s de start_period en Docker). Si no está disponible, el sistema cae back a límites estáticos.
- **PostGIS:** la imagen Docker es `postgis/postgis:17-3.5` — se necesita PostGIS para geofences y geoprocesamiento.
- **Schema drift risk:** el schema Prisma está en raíz pero el cliente se genera en `backend/node_modules/.prisma/client`. Nunca olvidar `prisma:generate` después de cambiar el schema.
- **Console.log debt:** no agregar `console.log` directo en código de producto; usar `logger` y verificar el estado real en el código antes de afirmar que la deuda está cerrada o documentada en un archivo concreto.
- **TypeScript any debt:** ~1.151 ocurrencias en 215 archivos del BACKEND (no frontend). No agregar `: any` sin justificación explícita.
- **E2E requiere stack levantado:** levantar con `iniciar.ps1` o `./iniciar.sh` (el agente puede ejecutar `./iniciar.sh` si el usuario lo pide).
- **DoD antes de merge:** `tsc` sin errores + grep de secretos + health 200 + prisma migrate status limpio.
