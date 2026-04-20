# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Resumen

DobackSoft V3 es una plataforma SaaS multi-tenant de análisis de estabilidad y telemetría vehicular (CAN/GPS) para flotas profesionales. El flujo core es: **subida de archivos → procesamiento (sesiones/eventos/KPIs) → visualización → comparación → exportación PDF**. El repo contiene backend + frontend + un submódulo `training/` (kiosko de evaluación con JWT propio).

## Stack

- **Backend:** Node.js 20 + Express 4, TypeScript ~5.9, Prisma 6 (schema en raíz), PostgreSQL 17 + PostGIS + pgvector, Redis 7 + BullMQ 5, Winston
- **Frontend:** React 18 + Vite 6, TypeScript 5.8, Tailwind 4, MUI 5, Zustand 5, React Query 5, Leaflet, Chart.js, Recharts, i18next (es/en/fr)
- **Auth:** JWT httpOnly + CSRF (csrf-csrf) + Passport Google OAuth + bcrypt; rate limiting en `/api/auth`
- **Mapas/routing:** Valhalla (HMM map-matching), TomTom SDK, import OSM PBF para `road_speed_limits`
- **IA:** OpenAI SDK 6 (FleetMind RAG, worker dedicado)
- **WebSocket:** 3 servidores (general, alertas, command center)
- **Testing:** Jest 29 backend (ts-jest), Vitest frontend, Playwright 1.5x para E2E
- **Infra:** Docker Compose (db + redis + valhalla + backend + frontend); CI en GitHub Actions

## Comandos más comunes

### Inicio del stack (prioridad absoluta — no usar `npm run dev` suelto salvo que el usuario lo pida)
```bash
./iniciar.sh              # macOS/Linux (chmod +x la primera vez) — arranca BE+FE, logs en /tmp/dobacksoft/
./iniciar.sh --stop       # Detener procesos registrados
.\iniciar.ps1             # Windows (equivalente funcional)
```

### Infraestructura local
```bash
docker compose -f docker-compose.dev.yml up -d                          # Postgres (5434) + Redis (6379)
docker compose -f docker-compose.dev.yml --profile valhalla up -d       # + Valhalla (8002, arranque lento, hasta 600s)
docker compose -f docker-compose.dev.yml down
docker compose up -d                                                    # Stack producción completo
```

### Backend (`cd backend`)
```bash
npm install
npm run dev                         # ts-node --transpile-only src/index.ts (puerto 9998)
npm run dev:watch                   # ts-node-dev con respawn
npm run build                       # tsc --noEmitOnError (stack-size 8192 por volumen del repo)
npm start                           # node dist/src/index.js
npm test                            # Jest con --coverage --detectOpenHandles
npm run test:watch
npm test -- <path/to/file.test.ts>              # Un archivo concreto
npm test -- -t "nombre del it/describe"         # Un test por nombre
npm run test:training                # Integration suite (requiere DB test migrada)
npm run prisma:generate             # prisma generate --schema=../prisma/schema.prisma
npm run prisma:migrate              # prisma migrate dev
npm run prisma:studio
npm run prisma:seed                 # ts-node prisma/seed.ts
```

### Frontend (`cd frontend`)
```bash
npm install
npm run dev                         # vite (puerto 5174)
npm run build                       # vite build
npm run build:check                 # tsc + vite build (usar para validar tipos antes de merge)
npm run lint                        # eslint src --max-warnings 2500
npm run test:unit                   # vitest run
npm run test:unit:watch
npm run test:e2e:critical           # Playwright contra critical-flows
npm run test:install                # playwright install chromium (primera vez)
```

### Raíz (scripts operativos)
```bash
npm run dev:db / dev:db:down        # Atajos Postgres local
npm run dev:migrate                 # prisma migrate deploy desde backend
npm run test:smoke                  # scripts/testing/smoke-stack.mjs
npm run guardrails:scan             # Escanea console.log, URLs hardcodeadas, organizationId mal usado, componentes grandes
npm run guardrails:fix              # Auto-fix (console-logs, hardcoded-urls)
npm run audit:all                   # Auditoría combinada BE+FE
```

### DoD antes de merge
1. `tsc` sin errores en los paquetes tocados (`cd backend && npm run build`, `cd frontend && npm run build:check`)
2. Grep de secretos (no commitear JWT/API keys)
3. Health: `curl -s -o /dev/null -w "%{http_code}" http://localhost:9998/health` → 200
4. `npx prisma migrate status --schema=prisma/schema.prisma` limpio

## Arquitectura big-picture

### Pipeline de datos (el núcleo del producto)
1. **Ingesta:** `backend/src/routes/automaticUpload.ts` + watcher de archivos agrupa sesiones GPS/stability/rotativo por vehículo y día.
2. **Procesamiento:** servicios en `backend/src/services/` (p. ej. `StabilityProcessor`, módulos Speed/Viterbi, map-matching Valhalla). Jobs pesados van a workers BullMQ (`backend/src/workers/`) con Redis como broker.
3. **Persistencia:** Prisma contra Postgres+PostGIS (92 modelos, 38 enums). El schema **único** vive en `prisma/schema.prisma` (raíz); el cliente se genera en `backend/node_modules/.prisma/client` — siempre correr `prisma:generate` tras cambiarlo.
4. **KPIs y alertas:** cron jobs (`backend/src/cron/`, 9+ jobs) + `AlertService` + reglas (`alert-rules.ts`). Alertas push vía WebSocket.
5. **Visualización:** API REST → frontend React. Tiempo real via 3 WS servers (general, alertas, command center) + Redis pub/sub.
6. **Salida:** reportes PDF (pdfkit + puppeteer), exports Excel/CSV, FleetMind (RAG sobre datos de flota).

### Multi-tenant (regla crítica)
- Todo handler de backend **solo** lee `req.orgId`. El único sitio donde se acepta leer `organizationId` de query/body es `backend/src/middleware/requireOrg.ts`, que además implementa el override para ADMIN. Violar esto filtra datos entre organizaciones.
- Roles: `ADMIN` (acceso total, puede cambiar de org) y `MANAGER` (solo su org).
- En rutas nuevas usar siempre `router.use(authenticate); router.use(requireOrg);` — **no** el legacy `requireAuth`.

### Entradas y registro de rutas
- `backend/src/index.ts` — bootstrap Express, cron jobs, WS servers.
- `backend/src/app.ts` — middlewares (helmet, cors, compression, cookie-parser, CSRF).
- `backend/src/routes/index.ts` — router principal (existe también `index.refactored.ts`; verificar cuál está montado antes de añadir rutas).
- Endpoints públicos permitidos (sin auth): `POST /api/auth/{login,register,refresh-token}`, `GET /health`, `GET /api/health`, `GET /api/training/health`, `POST /api/training/auth/{start,rfid}`, `GET /api/system/maintenance-mode`. **Cualquier otro endpoint debe ir autenticado.**

### Frontend
- `frontend/src/App.tsx` + `frontend/src/routes.tsx` definen el árbol de rutas (routes.tsx es un archivo grande ~47KB — buscar ahí antes de crear páginas duplicadas).
- Estado: Zustand en `store/` (alert, stability, telemetry) + React Query para datos del servidor + Context (`contexts/AuthContext.tsx`) para auth. **No hay Redux.**
- **Todas** las URLs de API pasan por `frontend/src/config/api.ts` (constantes agrupadas: `DASHBOARD_ENDPOINTS`, `STABILITY_ENDPOINTS`, `AI_ENDPOINTS`, …). Nunca hardcodear `localhost:9998`.
- Menú oficial V3: Panel, Estabilidad, Telemetría, IA, Geofences, Operaciones, Reportes, Admin, Base Conocimiento, Mi Cuenta. No añadir módulos fuera de este menú.

### Módulo Training
- Submódulo kiosko dentro del mismo repo: controllers/routes/services bajo `backend/src/**/training/`. Auth separada con JWT `training_token`.
- Páginas frontend vigentes en `docs/FRONTEND-CATALOGO-PAGINAS.md` — verificar ahí en vez de asumir rutas.

### Puertos fijos
Backend `9998`, Frontend `5174`, Postgres `5434` (dev), Redis `6379`, Valhalla `8002`. **No cambiar.**

## Convenciones que más se incumplen

- **URLs hardcodeadas en frontend:** usar `config/api.ts`. Hay un guardrail (`npm run guardrails:hardcoded-urls`) que lo detecta.
- **`console.log` en código de producto:** usar `logger` Winston (backend) o `utils/logger` (frontend). ESLint `no-console` = warn.
- **`: any` sin justificación:** deuda conocida (~137 ocurrencias en `backend/src` a 2026-04-17). No agregar nuevas; `strictNullChecks` ON, `noImplicitAny` pendiente.
- **Leer `organizationId` de query/body en handlers:** prohibido fuera de `requireOrg`. Guardrail disponible (`guardrails:organization-id`).
- **Archivos .md nuevos en la raíz:** prohibido — todo va a `docs/`. Scripts nuevos a `scripts/` (no a la raíz).

## Documentación: fuentes reales a consultar

| Qué | Dónde |
|-----|--------|
| Reglas multi-tenant, auth, DoD, endpoints públicos | [AGENTS.md](AGENTS.md) (raíz) — **leer primero** |
| Stack, pipeline, módulos, frontend state | [docs/DOBACKSOFT-V3-DOCUMENTACION.md](docs/DOBACKSOFT-V3-DOCUMENTACION.md) |
| Catálogo real de rutas y páginas frontend | [docs/FRONTEND-CATALOGO-PAGINAS.md](docs/FRONTEND-CATALOGO-PAGINAS.md) |
| Índice de documentación viva | [docs/README.md](docs/README.md) |
| Auditorías de calidad vigentes | `docs/CALIDAD/` (v9-CLOSABLE … v15-KARPATHY) |
| Tono y barra de calidad (crítico, no obedecer ciegamente) | [.cursorrules](.cursorrules) |

Antes de citar cualquier ruta de `docs/` o `scripts/` como fuente de verdad, verificá que el archivo exista en el repo: hay rutas aspiracionales (`docs/MODULOS/*`, `docs/API/`, `scripts/testing/`, etc.) que aún no están materializadas.

## Skills recomendados

- `~/.claude/skills/react-19/SKILL.md` — frontend (compatible con React 18)
- `~/.claude/skills/typescript/SKILL.md` — todo el código TS
- `~/.claude/skills/tailwind-4/SKILL.md` — estilos frontend
- `~/.claude/skills/zod-4/SKILL.md` — validación backend
- `~/.claude/skills/playwright/SKILL.md` — E2E
- `.agents/skills/supabase-postgres-best-practices/SKILL.md` — queries Prisma/PG
- `.agents/skills/vercel-react-best-practices/SKILL.md` — patrones React
- `.agents/skills/systematic-debugging/SKILL.md` — debugging complejo
- `.claude/skills/audit-dobacksoft/SKILL.md` — auditoría forense (16 agentes, quick audit). **Nota:** existe un stub en el repo; la versión canónica está en `~/.claude/skills/audit-dobacksoft/`.

## Notas operativas

- **Valhalla:** si no arranca, el sistema cae back a límites estáticos; muchos tests no lo requieren.
- **Schema drift risk:** tras tocar `prisma/schema.prisma` siempre `cd backend && npm run prisma:generate` antes de `build`/`test`.
- **Migraciones pendientes:** nunca mergear PR con `prisma migrate status` sucio salvo que el PR sea precisamente para aplicar la migración.
- **E2E (Playwright):** requieren el stack levantado (`./iniciar.sh` o `iniciar.ps1`).
- **Tests de training:** `pretest:training` corre `scripts/migrate-test-db.js` — requiere DB de test disponible.
- **Cookies/CSRF:** backend usa cookies httpOnly; en requests desde scripts hay que propagar el CSRF token.
