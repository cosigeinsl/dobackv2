# DobackSoft V3

Sistema multi-tenant de análisis de estabilidad y telemetría vehicular para flotas profesionales. Ingesta archivos CAN/GPS, calcula KPIs, detecta eventos de conducción, gestiona geofences y genera reportes PDF.

---

## Stack tecnológico

### Backend

- **Runtime:** Node.js 20 + Express 4
- **Lenguaje:** TypeScript 5.8 (modo strict desactivado temporalmente)
- **ORM / DB:** Prisma 6 + PostgreSQL 17 con PostGIS
- **Cache / Colas:** Redis 7 (ioredis) + BullMQ 5
- **Auth:** JWT (httpOnly cookies) + CSRF + Passport (Google OAuth opcional)
- **Mapas / velocidad:** Valhalla (map-matching), TomTom API, OSM road_speed_limits
- **IA:** OpenAI API (chat especializado)
- **PDF / Reportes:** pdfkit, jspdf, puppeteer
- **WebSocket:** socket.io + ws
- **Logging:** Winston + winston-daily-rotate-file

### Frontend

- **Framework:** React 18 + TypeScript 5.8
- **Build:** Vite 6
- **Estilos:** Tailwind CSS 4 + MUI 5 + Ant Design 5
- **Mapas:** Leaflet + react-leaflet + TomTom SDK
- **Estado:** Zustand (stores puntuales) + React Query (TanStack) + Context (auth, filtros, tema)
- **Gráficas:** Recharts + Chart.js + AntV G2Plot + D3
- **Formularios:** react-hook-form + Formik + Zod/Yup
- **i18n:** i18next (es/en/fr)
- **Exportación:** jspdf, html2canvas, file-saver, xlsx

### Infraestructura

- **Contenedores:** Docker + Docker Compose (multi-stage Dockerfile por entorno)
- **CI/CD:** GitHub Actions (ci.yml, deploy.yml, pr-validation.yml, scheduled-tasks.yml)
- **Producción:** Ubuntu VPS via SSH/SCP + Docker Compose
- **Puertos fijos:** Backend `9998`, Frontend `5174`

---

## Descripción de módulos

| Módulo | Descripción |
|--------|-------------|
| **Panel de Control** | KPIs en tiempo real, modo TV Wall, alertas de mantenimiento |
| **Estabilidad** | Métricas de conducción, eventos críticos, comparador de sesiones, exportación PDF |
| **Telemetría** | Datos CAN en tiempo real, mapa GPS, alarmas configurables |
| **Inteligencia Artificial** | Chat IA especializado, patrones detectados, recomendaciones |
| **Geofences** | CRUD de zonas, eventos entrada/salida, alertas automáticas |
| **Operaciones** | Eventos del sistema, alertas, gestión de mantenimiento |
| **Reportes** | Generación automática PDF, reportes personalizables |
| **Formación (Training)** | Módulo kiosk para conductores, exámenes, sesiones de entrenamiento |
| **Administración** | Solo ADMIN: organizaciones, usuarios, roles, configuración global |

---

## Requisitos previos

- **Node.js 20+**
- **PostgreSQL 17** con extensión **PostGIS** (o usar imagen Docker `postgis/postgis:17-3.5`)
- **Redis 7** (opcional en dev, requerido en producción para BullMQ)
- **Docker Desktop** (si usás modo comercial o dev con docker-compose)

---

## Configuración de entorno

Existen **dos archivos de referencia** en la raíz:

| Archivo | Uso |
|---------|-----|
| `.env.example` | Configuración completa (JWT, OAuth, APIs, SMTP, AWS) |
| `env.example` | Configuración mínima para desarrollo local |

Copiá `env.example` a `.env` para desarrollo local. Para producción, usá `.env.example` como base y completá todos los valores reales.

> **Nota:** `prisma.config.ts` anula la carga automatica de `.env` por Prisma. Para comandos Prisma directos, exportar `DATABASE_URL` manualmente: `export DATABASE_URL="postgresql://postgres:postgres@localhost:5434/dobacksoft?schema=public"`

### Variables obligatorias

```env
NODE_ENV=development
PORT=9998
DATABASE_URL=postgresql://postgres:postgres@localhost:5434/dobacksoft?schema=public
JWT_SECRET=<generar-con-openssl-rand-base64-48>
JWT_REFRESH_SECRET=<generar-con-openssl-rand-base64-48>
JWT_EXPIRES_IN=1h
JWT_REFRESH_EXPIRES_IN=7d
CORS_ORIGIN=http://localhost:5174
REDIS_URL=redis://localhost:6379
LOG_LEVEL=info
```

### Variables opcionales relevantes

```env
# IA
OPENAI_API_KEY=...

# Mapas
TOMTOM_API_KEY=...

# Google OAuth
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...

# Email
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=...
SMTP_PASS=...

# Valhalla (map-matching, mejora límites de velocidad)
VALHALLA_URL=http://localhost:8002
ENABLE_VALHALLA_MAP_MATCHING=true

# Módulo training
TRAINING_DEV_LOGIN=true   # Solo dev. En producción debe ser false.
TRAINING_ADMIN_PIN=pin-seguro
```

---

## Cómo correr el proyecto

### Desarrollo local (backend y frontend en host, DB en Docker)

```powershell
# 1. Levantar solo Redis (y opcionalmente Valhalla) en Docker
docker compose -f docker-compose.dev.yml up -d

# 2. Instalar dependencias
cd backend && npm install
cd ../frontend && npm install

# 3. Generar Prisma Client
cd ../backend && npx prisma generate --schema=../prisma/schema.prisma

# 4. Ejecutar migraciones
npx prisma migrate dev --schema=../prisma/schema.prisma

# 5. Iniciar (Windows - script oficial)
.\iniciar.ps1

# 5. Iniciar (Linux/Mac)
chmod +x iniciar.sh   # solo la primera vez (Mac/Linux)
./iniciar.sh
```

Los scripts oficiales liberan **9998** y **5174**, limpian cachés, comprueban `.env`/Prisma, arrancan backend y frontend en terminales separadas y abren el navegador. **Referencia exhaustiva de cada paso:** [docs/00-INICIO/INICIAR-SISTEMA-COMPLETO.md](docs/00-INICIO/INICIAR-SISTEMA-COMPLETO.md).

Tras el arranque: `npm run test:smoke` / `test:smoke:full`. PostgreSQL local rápido: `npm run dev:db` + `npm run dev:migrate` (Docker; ver `docker-compose.postgres-local.yml`). Checklist completo: [INICIAR-SISTEMA-COMPLETO.md §19](docs/00-INICIO/INICIAR-SISTEMA-COMPLETO.md).

### Producción / Comercial (stack completo en Docker)

```bash
# 1. Copiar env.example a .env y completar JWT_SECRET, POSTGRES_PASSWORD, etc.
cp env.example .env

# 2. (Opcional) Restaurar backup de datos
bash scripts/backup/restore-backup-en-docker.sh

# 3. Levantar todo
docker compose up -d

# 4. Verificar estado
docker compose ps
```

### Dev con DB y Redis en Docker (Windows)

Ver `docs/INFRAESTRUCTURA/INSTALACION-LOCAL-DOCKER.md` para instrucciones detalladas.

---

## Credenciales de desarrollo (seed)

| Email | Password | Rol | Organizacion |
|-------|----------|-----|-------------|
| `admin@cmadrid.com` | `admin123` | ADMIN | CMadrid |
| `manager@cmadrid.com` | `admin123` | MANAGER | CMadrid |
| `admin@demo.com` | `admin123` | ADMIN | Demo |
| `manager@demo.com` | `admin123` | MANAGER | Demo |
| `admin@formacion.com` | `admin123` | ADMIN | Formacion |
| `manager@formacion.com` | `admin123` | MANAGER | Formacion |

> **ADMIN** tiene acceso completo a todas las paginas (bypasea ViewMode). **MANAGER** ve un subconjunto de rutas segun el `viewMode` de su organizacion (STANDARD, OPERATIVO, EVALUACION, ANALISTA, OPERACIONES, GEOFENCES, GESTION o COMPLETO). Si un MANAGER solo ve el dashboard basico, verificar el `viewMode` de su org en la BD.

---

## URLs de acceso

| Servicio | URL |
|----------|-----|
| Frontend | http://localhost:5174 |
| Backend API | http://localhost:9998 |
| Swagger UI | http://localhost:9998/api-docs |
| Valhalla (si activo) | http://localhost:8002 |

---

## Estructura del proyecto

```
DobackSoft/
├── backend/                  # API Node.js + Express + Prisma
│   ├── src/
│   │   ├── controllers/      # ~50 controladores por módulo
│   │   ├── services/         # ~80 servicios de negocio
│   │   ├── routes/           # ~50 archivos de rutas
│   │   ├── middleware/       # auth, seguridad, validación
│   │   ├── workers/          # BullMQ workers (reportes)
│   │   ├── cron/             # Jobs programados
│   │   └── __tests__/        # Tests unitarios e integración
│   ├── Dockerfile.dev        # Imagen de desarrollo
│   ├── Dockerfile.prod       # Imagen de producción (multi-stage)
│   └── package.json
│
├── frontend/                 # React 18 + Vite + TypeScript
│   ├── src/
│   │   ├── components/       # Componentes UI (flat, sin atomic design)
│   │   ├── pages/            # Páginas por módulo
│   │   ├── api/              # Clientes HTTP por módulo
│   │   ├── hooks/            # Custom hooks
│   │   ├── contexts/         # React contexts
│   │   ├── config/api.ts     # URLs centralizadas (usar siempre este archivo)
│   │   └── i18n/             # Configuración i18next
│   ├── public/locales/       # Traducciones (es/en/fr)
│   ├── Dockerfile            # Imagen legacy (usa /app/build — BUG, ver estado)
│   ├── Dockerfile.prod       # Imagen corregida (usa /app/dist)
│   └── package.json
│
├── prisma/
│   ├── schema.prisma         # ~80 modelos
│   ├── migrations/           # 31 migraciones
│   └── seed-training.ts      # Seed para módulo training
│
├── apps/
│   └── artificial-world/     # Spin-off en desarrollo (React 19 + Vite 7)
│
├── docs/                     # Documentación extensa (~1.500 archivos .md)
├── scripts/                  # Scripts de análisis, testing, backup, utilidades
├── tests/                    # Tests E2E con Playwright
├── .github/workflows/        # CI, deploy, PR validation, scheduled tasks
│
├── docker-compose.yml        # Stack completo (producción)
├── docker-compose.dev.yml    # Solo Redis + Valhalla (desarrollo)
├── docker-compose.postgres-local.yml  # PostgreSQL+PostGIS :5432 (dev local)
├── env.example               # Variables mínimas para dev
├── .env.example              # Variables completas para producción
├── iniciar.ps1               # Script de inicio en Windows
└── iniciar.sh                # Script de inicio Linux/macOS
```

---

## Tests

### Backend

```bash
cd backend

# Todos los tests
npm test

# Tests de integración (requieren DB activa)
npm run test:training

# Con verbose
npm run test:verbose
```

Tests existentes: unitarios (servicios, controladores, middleware), integración (auth, vehículos, multitenancy, training, pipeline).

### Frontend (Vitest)

```bash
cd frontend

# Tests unitarios
npm run test:unit          # Correr todos los tests
npm run test:unit:watch    # Watch mode
```

### E2E (Playwright)

Requiere frontend y backend corriendo:

```bash
cd frontend

# Instalar browsers (primera vez)
npx playwright install chromium

# Tests E2E criticos
npm run test:e2e:critical

# Navegacion
npm run test:navigation
```

**TestSprite (MCP / IA):** plantilla en `.testsprite/config.example.json`; copiar a `.testsprite/config.json` (ignorado por git). Guía: [docs/DESARROLLO/TESTSPRITE-LOCAL.md](docs/DESARROLLO/TESTSPRITE-LOCAL.md).

---

## Seguridad

- JWT con httpOnly cookies + refresh tokens
- CSRF protection (csrf-csrf)
- Rate limiting por ruta (express-rate-limit)
- Helmet headers
- Aislamiento por `organizationId` (multi-tenant) — **obligatorio en todos los handlers**
- Roles: `ADMIN` (acceso total) y `MANAGER` (acceso a su organización)
- Google OAuth disponible si se configuran `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET`

---

## Reglas críticas de desarrollo

1. **URLs:** usar siempre `frontend/src/config/api.ts` — nunca hardcodear
2. **Logging:** usar `logger` de `utils/logger` — nunca `console.log`
3. **Puertos:** backend `9998`, frontend `5174` — no cambiar
4. **Multi-tenant:** usar `req.orgId` en handlers — nunca `req.query.organizationId`
5. **Auth:** aplicar `authenticate` + `requireOrg` en rutas protegidas
6. **Inicio:** `iniciar.ps1` (Windows) o `./iniciar.sh` (Mac/Linux); detalle en [INICIAR-SISTEMA-COMPLETO.md](docs/00-INICIO/INICIAR-SISTEMA-COMPLETO.md)

---

## Estado actual del proyecto

### Funciona

- Pipeline completo: ingesta de archivos CAN/GPS -> procesamiento -> KPIs -> visualización
- Autenticación JWT con roles ADMIN / MANAGER
- Multi-tenant completo con aislamiento por organización
- Módulos: estabilidad, telemetría, geofences, reportes, administración
- WebSocket para alertas en tiempo real
- Docker Compose funcional para producción
- CI en GitHub Actions (build + lint backend y frontend)
- Módulo de formación (training / kiosk) funcional en rama `feature/formacion`
- i18n configurado con traducciones en es/en/fr

### Incompleto o en desarrollo

- **`apps/artificial-world`**: spin-off en scaffold inicial, no conectado al sistema principal
- **Módulo training**: funcional pero la integración con producción está en proceso (rama `feature/formacion`)
- **Google OAuth**: implementado pero requiere configurar `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en `.env`
- **Valhalla map-matching**: opcional; mejora la detección de límites de velocidad pero requiere ~4 GB RAM y carga inicial de OSM (~10 min en Docker)
- **AWS S3**: mencionado en docs pero no hay integración activa en el código principal
- **Notificaciones push**: `pushNotificationService.ts` excluido del build (incompleto)
- **Modo Grafana**: variables de entorno presentes pero sin contenedor configurado en docker-compose

### Problemas conocidos / advertencias

- **Migraciones Prisma con timestamps duplicados**: existen múltiples carpetas con el mismo timestamp (ej: 4 carpetas con `20260227120000_*`). Prisma puede fallar al ejecutar `migrate deploy` en una base de datos fresca. Es necesario revisar el historial de `migration_lock.toml` antes de aplicar.

- **`frontend/Dockerfile` desactualizado**: copia `/app/build` como output de Vite, pero Vite genera `/app/dist`. Este archivo no debe usarse; usar `frontend/Dockerfile.prod` que ya lo corrige.

- **Incompatibilidad en `package.json` raíz**: declara `jest ^30.0.5` + `ts-jest ^29.4.0`. ts-jest 29 no es compatible con Jest 30. Los tests de guardrails (`jest.config.guardrails.js`) pueden fallar.

- **`backend/tsconfig.json` excluye archivos con errores**: `strict: false` y varios archivos excluidos explícitamente (`optimizedStabilityService.ts`, `pushNotificationService.ts`, `riskZoneAnalysisService.ts`, `app.ts`, etc.) por errores de compilación. El comentario indica ~1907 errores con `noImplicitAny: true`.

- **206 scripts sueltos en raíz de `backend/`**: 53 Python + 132 JS + 21 TS. Son scripts ad-hoc de análisis y diagnóstico. No son parte del servidor pero ensucian el directorio y pueden confundir sobre qué es código productivo.

- **`.env.docker.example` mencionado en README pero no existe**: el README dice "copiar `.env.docker.example` a `.env`" pero ese archivo no está en el repo. Usar `env.example` o `.env.example`.

- **`backend/src/index.ts`** referencia `frontend/frontend/docker-compose.redis.yml` en un mensaje de advertencia de logs, lo que es una ruta interna rara y posiblemente desactualizada.

---

## Auditoría del Proyecto

### Auditoría Rápida (Quick Audit)

Para una auditoría exprés del proyecto en 5 minutos:

```bash
# Clonar el repo si no lo tenés
git clone git@github.com:hermoso92/dobackv2.git && cd dobackv2

# Ejecutar auditoría rápida
bash /Users/antoniohermoso/.claude/skills/audit-dobacksoft/scripts/audit.sh quick . report.md
```

### Auditoría Completa (Full Audit)

Para una auditoría forense completa con todos los agentes (30+ minutos):

```bash
# Ejecutar auditoría completa
bash /Users/antoniohermoso/.claude/skills/audit-dobacksoft/scripts/audit.sh full . report.md
```

### Auditoría de Seguridad

Para enfocarse solo en vulnerabilidades y seguridad:

```bash
# Ejecutar auditoría de seguridad
bash /Users/antoniohermoso/.claude/skills/audit-dobacksoft/scripts/audit.sh security . report.md
```

### Dashboard HTML

Para generar un dashboard interactivo en HTML:

```bash
# Generar dashboard HTML
bash /Users/antoniohermoso/.claude/skills/audit-dobacksoft/scripts/audit-html.sh . dashboard.html
```

### Modo Extremo con IA (Recomendado)

Para una auditoría con control total y modo extremo usando la skill `audit-dobacksoft` de forma automática:

**Prompt para OpenCode/Claude:**
```
Clona el reposistorio https://github.com/hermoso92/dobackv2/ y ejecuta una auditoría forense completa de DobackSoft usando la skill audit-dobacksoft en modo extremo con control total. Sigue estas fases:

1. Fase 0: Exploración autodiscover (detectar stack, estructura, módulos)
2. Fase A: Reconstrucción (agentes 1-3) 
3. Fase B: Auditoría técnica profunda (agentes 4-9, 13-15) con parallel blind review
4. Fase C: Análisis causal (agentes 10-12)
5. Fase D: Documento maestro (18+ secciones)

Incluye:
- Validación cruzada entre agentes
- Fix Agent para vulnerabilidades críticas
- Re-judge (máximo 2 iteraciones)
- Score de calidad automático
- Matriz de riesgos cuantificada
- Plan de remediación priorizado

Genera el documento maestro en `docs/CALIDAD/AUDITORIA-FORENSE-COMPLETA.md`.
```

---

## Contribución

- Ver [CONTRIBUTING.md](CONTRIBUTING.md) para el proceso de PRs
- PRs deben incluir la plantilla en `.github/PULL_REQUEST_TEMPLATE.md`
- Checklist obligatorio: logger (no console.log), config/api.ts (no URLs hardcodeadas), organizationId, inicio con `iniciar.ps1` (Windows) o `./iniciar.sh` (Mac/Linux); flujo documentado en [INICIAR-SISTEMA-COMPLETO.md](docs/00-INICIO/INICIAR-SISTEMA-COMPLETO.md)

---

**DobackSoft — DobackSoft V3 © 2025-2026**
