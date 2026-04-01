# DobackSoft V3

Sistema multi-tenant de analisis de estabilidad y telemetria vehicular para flotas profesionales (bomberos, operadores de flotas). Ingesta archivos CAN/GPS/estabilidad, calcula KPIs, detecta eventos de conduccion, gestiona geofences, genera reportes PDF, y ofrece IA conversacional sobre datos de flota.

---

## Stack tecnologico

### Backend

- **Runtime:** Node.js 20 + Express 4
- **Lenguaje:** TypeScript 5.8
- **ORM / DB:** Prisma 7 + PostgreSQL 17 con PostGIS
- **Cache / Colas:** Redis 7 (ioredis) + BullMQ 5
- **Auth:** JWT (httpOnly cookies) + CSRF (csrf-csrf) + Passport (Google OAuth)
- **Mapas / velocidad:** Valhalla (map-matching HMM), TomTom API, OSM road_speed_limits
- **IA:** OpenAI API (FleetMind RAG + chat especializado)
- **PDF / Reportes:** pdfkit + puppeteer (consolidados)
- **WebSocket:** ws (3 servidores: general, alertas, command center)
- **Logging:** Winston + winston-daily-rotate-file

### Frontend

- **Framework:** React 18 + TypeScript 5.8
- **Build:** Vite 6
- **Estilos:** Tailwind CSS 4 + MUI 5 + Ant Design 5
- **Mapas:** Leaflet + react-leaflet + TomTom SDK
- **Estado:** Zustand 5 (stores puntuales) + React Query (TanStack) + Context (auth, filtros, tema)
- **Graficas:** Recharts + Chart.js + D3
- **i18n:** i18next (es/en/fr)

### Infraestructura

- **Contenedores:** Docker + Docker Compose (multi-stage Dockerfile por entorno)
- **CI/CD:** GitHub Actions (ci.yml, deploy.yml, pr-validation.yml, guardrails.yml)
- **Produccion:** Ubuntu VPS via SSH/SCP + Docker Compose
- **Puertos fijos:** Backend `9998`, Frontend `5174`

---

## Metricas del codebase

| Metrica | Valor |
|---------|-------|
| Backend TypeScript | 872 archivos |
| Frontend TSX/TS | 767 archivos |
| Modelos Prisma | 92 |
| Enums Prisma | 38 |
| Controladores | 57+ |
| Servicios | 150+ |
| Archivos de rutas | 100+ |
| Cron jobs | 9+ |

---

## Modulos

| Modulo | Estado | Descripcion |
|--------|--------|-------------|
| **Ingesta/Upload** | Funcional | Pipeline automatico: file watcher, grouping, parsing GPS/stability/rotativo |
| **Eventos de estabilidad** | Funcional (4/5) | Anomaly detection calibrado en 332K samples, SI reconstruction |
| **Speed Analysis** | Funcional (4/5) | Viterbi HMM, Valhalla map-matching, limites por tipo de vehiculo |
| **KPIs** | Funcional (3/5) | Calculo avanzado por vehiculo/dia, 30+ metricas |
| **Geocercas** | Funcional (3/5) | CRUD PostGIS, deteccion real-time, alertas entrada/salida |
| **Alertas** | Funcional (3/5) | Missing files, operacional, predictivo (OpenAI), WebSocket |
| **Command Center** | Funcional (3/5) | GPS real-time via Redis pub/sub + WebSocket |
| **Reportes/PDF** | Funcional (3/5) | Professional reports por sesion, pdfkit + puppeteer |
| **Training/Evaluacion** | Funcional (3/5) | Modulo kiosk separado, JWT propio, rulesSnapshot |
| **Dashboard** | Parcial (2/5) | Operacional real, ejecutivo en mejora |
| **AI/FleetMind** | Parcial (2/5) | RAG pipeline completo, pendiente activacion worker |
| **Admin/Usuarios** | En desarrollo (1/5) | CRUD en implementacion |

---

## Requisitos previos

- **Node.js 20+**
- **PostgreSQL 17** con extension **PostGIS** (o imagen Docker `postgis/postgis:17-3.5`)
- **Redis 7** (requerido — BullMQ + cache + pub/sub)
- **Docker Desktop** (recomendado para desarrollo)

---

## Configuracion de entorno

Existen **dos archivos de referencia** en la raiz:

| Archivo | Uso |
|---------|-----|
| `env.example` | Configuracion minima para desarrollo local |
| `.env.example` | Configuracion completa para produccion |

### Variables obligatorias

```env
NODE_ENV=development
PORT=9998
DATABASE_URL=postgresql://postgres:postgres@localhost:5434/dobacksoft?schema=public
JWT_SECRET=<generar-con-openssl-rand-base64-48>
JWT_REFRESH_SECRET=<generar-con-openssl-rand-base64-48>
REDIS_URL=redis://localhost:6379
REDIS_PASSWORD=<password-seguro>
CORS_ORIGIN=http://localhost:5174
SUPER_USER_EMAILS=admin@tudominio.com
```

### Variables opcionales

```env
OPENAI_API_KEY=...              # FleetMind IA
TOMTOM_API_KEY=...              # Mapas y speed limits
GOOGLE_CLIENT_ID=...            # OAuth
GOOGLE_CLIENT_SECRET=...
VALHALLA_URL=http://localhost:8002
TRAINING_DEV_LOGIN=true         # Solo dev
```

> **Nota:** `REDIS_PASSWORD` es obligatorio en produccion. Docker Compose falla si no esta configurado.

---

## Como correr el proyecto

### Desarrollo local

```bash
# 1. Levantar Redis + DB en Docker
docker compose -f docker-compose.dev.yml up -d

# 2. Instalar dependencias
cd backend && npm install && cd ../frontend && npm install && cd ..

# 3. Generar Prisma Client
cd backend && npx prisma generate --schema=../prisma/schema.prisma

# 4. Ejecutar migraciones
npx prisma migrate dev --schema=../prisma/schema.prisma

# 5. Iniciar
./iniciar.sh          # Linux/macOS (chmod +x iniciar.sh la primera vez)
.\iniciar.ps1         # Windows
```

### Produccion (Docker Compose)

```bash
cp env.example .env   # Completar JWT_SECRET, REDIS_PASSWORD, POSTGRES_PASSWORD
docker compose up -d
docker compose ps
```

---

## Estructura del proyecto

```
DobackSoft/
├── backend/                  # API Node.js + Express + Prisma
│   ├── src/
│   │   ├── controllers/      # 57+ controladores por modulo
│   │   ├── services/         # 150+ servicios de negocio
│   │   ├── routes/           # 100+ archivos de rutas
│   │   ├── middleware/       # auth, requireOrg, rateLimit, csrf, cache
│   │   ├── workers/          # BullMQ workers (reportes, fleetmind)
│   │   ├── cron/             # Jobs programados (9+ schedules)
│   │   ├── websocket/        # 3 WS servers: general, alertas, command center
│   │   └── utils/            # Logger, severity, parsers
│   ├── Dockerfile.prod       # Imagen de produccion (multi-stage)
│   └── package.json
│
├── frontend/                 # React 18 + Vite + TypeScript
│   ├── src/
│   │   ├── components/       # Componentes UI
│   │   ├── pages/            # Paginas por modulo
│   │   ├── api/              # Clientes HTTP por modulo
│   │   ├── contexts/         # AuthContext (canonical)
│   │   ├── config/api.ts     # URLs centralizadas (NUNCA hardcodear)
│   │   └── i18n/             # Configuracion i18next
│   ├── Dockerfile.prod       # Imagen produccion
│   └── package.json
│
├── prisma/
│   ├── schema.prisma         # 92 modelos, 38 enums
│   └── migrations/           # Migraciones acumuladas
│
├── docs/
│   ├── CALIDAD/              # Auditorias forenses
│   ├── 00-INICIO/            # Guias de inicio
│   └── FRONTEND/             # Arquitectura frontend
│
├── .github/workflows/        # CI, deploy, PR validation, guardrails
├── docker-compose.yml        # Stack produccion
├── docker-compose.dev.yml    # Redis + Valhalla (dev)
├── iniciar.ps1               # Inicio Windows
└── iniciar.sh                # Inicio Linux/macOS
```

---

## Tests

```bash
# Backend (Jest)
cd backend && npm test

# Backend training integration
npm run test:training

# Frontend (Vitest)
cd frontend && npm run test:unit

# E2E (Playwright — requiere stack levantado)
cd frontend && npx playwright install chromium
npm run test:e2e:critical
```

---

## Seguridad

- JWT con httpOnly cookies + refresh tokens + token blocklist
- CSRF protection (csrf-csrf)
- Rate limiting por ruta (express-rate-limit)
- Helmet headers + CORS configurado
- Aislamiento multi-tenant por `organizationId` — obligatorio en todos los handlers
- Roles: `ADMIN` (acceso total, con audit trail cross-org) y `MANAGER` (su organizacion)
- Google OAuth disponible con Passport
- Registro publico crea organizacion nueva (nunca asigna a existente)

---

## Reglas criticas de desarrollo

1. **URLs:** usar siempre `frontend/src/config/api.ts` — nunca hardcodear
2. **Logging:** usar `logger` de `utils/logger` — nunca `console.log`
3. **Puertos:** backend `9998`, frontend `5174` — no cambiar
4. **Multi-tenant:** usar `req.orgId` en handlers — NUNCA `req.user?.organizationId`
5. **Auth:** aplicar `authenticate` + `requireOrg` en rutas protegidas
6. **Prisma:** schema en `prisma/schema.prisma` (raiz, no en backend/)
7. **Inicio:** `iniciar.ps1` (Windows) o `./iniciar.sh` (Mac/Linux)

---

## CI/CD

| Workflow | Trigger | Gates |
|----------|---------|-------|
| CI - Build y Tests | Push a main, PRs | Backend tsc, Frontend build, Jest tests |
| Deploy to Production | Push a main | SSH + Docker Compose |
| PR Validation | PRs | Formato PR, labels |
| Guardrails | PRs | Architecture rules, duplicacion |

El backend build usa `NODE_OPTIONS='--stack-size=8192'` por compatibilidad con Prisma v7 type recursion.

Pre-commit hooks (Husky): TypeScript compilation check.

---

## Auditoria de calidad

### Ultima auditoria: v7.0-STRATEGIC (2026-04-01)

| Metrica | Valor |
|---------|-------|
| Findings totales | 58 |
| CRITICAL cerrados | 11 de 14 |
| Score tecnico | 2.7 / 10 |
| Madurez producto | 2.7 / 5.0 |
| Auditabilidad | 2.5 / 10 |

Documento completo: [`docs/CALIDAD/AUDITORIA-FORENSE-COMPLETA.md`](docs/CALIDAD/AUDITORIA-FORENSE-COMPLETA.md)

### CRITICALs cerrados (2026-04-01)

- SQL injection en IndexingService — parametrizado
- Email hardcodeado en auth — env-based (`SUPER_USER_EMAILS`)
- UploadsController 19 mock endpoints — 501 honesto
- Registro publico findFirst() — siempre crea org nueva
- OrganizationController sin tenant check — `req.orgId` guard
- Multi-tenant bypass `req.user?.organizationId` — reemplazado
- ADMIN cross-org sin audit — logger.warn activado
- Timestamp corrupto → `new Date()` — retorna null, filtra
- Pipeline deadlock isProcessing — try/finally
- Session number race condition — P2002 retry
- KPI cache sin org check — organizationId en queries
- Severity "peligroso" perdida — tier restaurado
- Redis password `changeme` — fail-fast
- CI continue-on-error — removido de gates
- Husky hooks no ejecutables — chmod +x, formato v9
- 46 errores TS preexistentes — resueltos

### CRITICALs pendientes

- Prisma client v7 vs CLI v6 version mismatch (requiere staging)
- `$queryRawUnsafe` en TelemetryV2Controller (migrar a Prisma.sql)

### Ejecutar auditoria

```
Usa la skill audit-dobacksoft en Claude Code con el prompt:
"Ejecuta auditoria forense completa de DobackSoft en modo extremo con control total"
Documento se genera en docs/CALIDAD/AUDITORIA-FORENSE-COMPLETA.md
```

---

## Contribucion

- Ver [CONTRIBUTING.md](CONTRIBUTING.md) para el proceso de PRs
- Checklist: logger (no console.log), config/api.ts (no URLs hardcodeadas), `req.orgId` (no `req.user?.organizationId`), authenticate + requireOrg

---

**DobackSoft V3 &copy; 2025-2026**
