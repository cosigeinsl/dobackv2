# DobackSoft V3

**Plataforma SaaS multi-tenant de análisis de estabilidad y telemetría vehicular para flotas profesionales.**

![DobackSoft](https://img.shields.io/badge/Version-V3-blue?style=for-the-badge)
![Node](https://img.shields.io/badge/Node.js-20-green?style=for-the-badge)
![TypeScript](https://img.shields.io/badge/TypeScript-5.8-blue?style=for-the-badge)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-17-blue?style=for-the-badge)

---

## ¿Qué es?

DobackSoft procesa datos de sensores vehiculares (GPS, CAN bus, estabilidad, rotativo) y los transforma en:
- Sesiones de conducción con métricas de seguridad
- Detección de eventos críticos (aceleraciones bruscas, frenadas, giros)
- KPIs operativos y de estabilidad
- Geofencing con alertas en tiempo real
- Reportes PDF profesionales
- IA conversacional (FleetMind) sobre datos de flota

**Destinado a:** bomberos, operadores de flotas, empresas de transporte.

---

## Stack Tecnológico

### Backend
| Componente | Tecnología |
|------------|------------|
| Runtime | Node.js 20 + Express 4 |
| Lenguaje | TypeScript 5.8 |
| ORM/DB | Prisma 6 + PostgreSQL 17 + PostGIS |
| Cache/Colas | Redis 7 (ioredis) + BullMQ 5 |
| Auth | JWT (httpOnly cookies) + CSRF + Passport (Google OAuth) |
| Mapas | Valhalla (map-matching HMM), TomTom API, OSM road_speed_limits |
| IA | OpenAI API (FleetMind RAG) |
| PDF | pdfkit + puppeteer |
| WebSocket | ws (3 servidores: general, alertas, command center) |
| Logging | Winston + winston-daily-rotate-file |

### Frontend
| Componente | Tecnología |
|------------|------------|
| Framework | React 18 |
| Build | Vite 6 |
| Estilos | Tailwind CSS 4 + MUI 5 (Ant Design 5 y shadcn/ui removidos en v13) |
| Mapas | Leaflet + react-leaflet + TomTom SDK |
| Estado | Zustand 5 + React Query (TanStack) + Context |
| Gráficas | Recharts + Chart.js + D3 |
| i18n | i18next (es/en/fr) |

### Infraestructura
- **Contenedores:** Docker + Docker Compose
- **CI/CD:** GitHub Actions
- **Producción:** Ubuntu VPS via SSH/SCP + Docker Compose
- **Puertos:** Backend `9998`, Frontend `5174`

---

## Métricas del Codebase

| Métrica | Valor |
|---------|-------|
| Backend TypeScript | 872 archivos |
| Frontend TSX/TS | 767 archivos |
| Modelos Prisma | 92 |
| Enums Prisma | 38 |
| Controladores | 57+ |
| Servicios | 150+ |
| Archivos de rutas | 100+ |
| Commits (2026) | 237+ |
| Cron jobs | 9+ |

---

## Módulos

| Módulo | Estado | Descripción |
|--------|--------|-------------|
| **Ingesta/Upload** | Funcional | Pipeline automático: file watcher, grouping, parsing GPS/stability/rotativo |
| **Eventos de Estabilidad** | Funcional (4/5) | Anomaly detection calibrado en 332K samples, SI reconstruction |
| **Speed Analysis** | Funcional (4/5) | Viterbi HMM, Valhalla map-matching, límites por tipo de vehículo |
| **KPIs** | Funcional (3/5) | Cálculo avanzado por vehículo/día, 30+ métricas |
| **Geocercas** | Funcional (3/5) | CRUD PostGIS, detección real-time, alertas entrada/salida |
| **Alertas** | Funcional (3/5) | Missing files, operacional, predictivo (OpenAI), WebSocket |
| **Command Center** | Funcional (3/5) | GPS real-time via Redis pub/sub + WebSocket |
| **Reportes/PDF** | Funcional (3/5) | Professional reports por sesión, pdfkit + puppeteer |
| **Training/Evaluación** | Funcional (3/5) | Módulo kiosk separado, JWT propio, rulesSnapshot |
| **Dashboard** | En mejora (2/5) | Operacional real, ejecutivo en desarrollo |
| **AI/FleetMind** | Funcional (2/5) | RAG pipeline completo, worker activo |
| **Admin/Usuarios** | Funcional (1/5) | CRUD con Prisma real (bcrypt, role guards, multi-tenant) |

---

## Inicio Rápido

### Requisitos
- Node.js 20+
- PostgreSQL 17 + PostGIS
- Redis 7

### Desarrollo Local

```bash
# 1. Levantar Redis + DB
docker compose -f docker-compose.dev.yml up -d

# 2. Instalar dependencias
cd backend && npm install
cd ../frontend && npm install

# 3. Generar Prisma y migrar
cd backend && npx prisma generate --schema=../prisma/schema.prisma
npx prisma migrate dev --schema=../prisma/schema.prisma

# 4. Iniciar
./iniciar.sh          # Linux/macOS
.\iniciar.ps1         # Windows
```

### Producción

```bash
cp env.example .env   # Completar JWT_SECRET, REDIS_PASSWORD
docker compose up -d
```

---

## Seguridad

- JWT con httpOnly cookies + refresh tokens + token blocklist
- CSRF protection (csrf-csrf)
- Rate limiting por ruta (express-rate-limit)
- Helmet headers + CORS configurado
- Aislamiento multi-tenant obligatorio por `organizationId`
- Roles: `ADMIN` (acceso total) y `MANAGER` (su organización)
- Auditoría de accesos cross-org para ADMIN

---

## Auditoría de Calidad (v9.0 - Abril 2026)

| Métrica | Valor |
|---------|-------|
| Findings totales | 50 |
| CRITICAL abiertos | 6 (deben cerrarse) |
| HIGH abiertos | 11 |
| Score técnico real | ~4.2 / 10 |
| Madurez producto | 3.3 / 5.0 |

**Veredicto:** NEEDS-WORK — El sistema NO está listo para producción. Hay progreso real pero faltan cerrar bloqueadores críticos.

### Lo que se arregló
- Zero vulnerabilidades críticas activas
- Multi-tenant sin bypass posible
- Datos de sensores sin corrupción silenciosa
- CI bloquea código roto
- Admin con Prisma real (no mock data)
- FleetMind IA activado (gpt-4o)

### Lo pendiente
- Dashboard ejecutivo con datos reales (2-3 días)
- 15 servicios KPI → consolidar a 1 (3-4 días)
- God files decomposition (8-12 días)

---

## Credenciales de Ejemplo

| Organización | Admin | Manager |
|--------------|-------|---------|
| CMadrid | `admin@cmadrid.com` | `manager@cmadrid.com` |
| Demo | `admin@demo.com` | `manager@demo.com` |
| Formación | `admin@formacion.com` | `manager@formacion.com` |

Password para todos: variable `SEED_PASSWORD` del entorno.

---

## Estructura del Proyecto

```
dobackv2/
├── backend/                  # API Node.js + Express + Prisma
│   ├── src/
│   │   ├── controllers/     # 57+ controladores
│   │   ├── services/       # 150+ servicios
│   │   ├── routes/         # 100+ archivos
│   │   ├── middleware/      # auth, requireOrg, rateLimit
│   │   ├── workers/        # BullMQ workers
│   │   ├── cron/           # Jobs programados
│   │   └── websocket/      # 3 WS servers
│   └── package.json
│
├── frontend/                # React 18 + Vite + TypeScript
│   ├── src/
│   │   ├── components/     # UI components
│   │   ├── pages/          # Páginas por módulo
│   │   ├── api/            # Clientes HTTP
│   │   ├── contexts/       # AuthContext (canonical)
│   │   ├── config/api.ts   # URLs centralizadas
│   │   └── store/           # Zustand stores
│   └── package.json
│
├── prisma/
│   ├── schema.prisma        # 92 modelos, 38 enums
│   └── migrations/
│
├── docs/                    # Documentación
├── scripts/                 # Utilidades
├── .github/workflows/       # CI/CD
├── docker-compose.yml       # Producción
└── docker-compose.dev.yml  # Desarrollo
```

---

## Reglas de Desarrollo

| Regla | Descripción |
|-------|-------------|
| **URLs** | Usar `frontend/src/config/api.ts` — nunca hardcodear |
| **Logging** | Usar `logger` de `utils/logger` — nunca `console.log` |
| **Puertos** | Backend `9998`, Frontend `5174` |
| **Multi-tenant** | Usar `req.orgId` en handlers |
| **Auth** | `authenticate` + `requireOrg` en rutas protegidas |
| **Prisma** | Schema en `prisma/schema.prisma` (raíz) |

---

## 📖 Documentación y Portfolio

### Para Compartir (No Técnicos)
| Documento | Descripción |
|-----------|-------------|
| **[docs/DOBACKSOFT-HISTORIA.html](docs/DOBACKSOFT-HISTORIA.html)** | **TU HISTORIA** — Para Drive, email, o quien no sepa de código |
| **[docs/DOBACKSOFT-LA-HISTORIA.md](docs/DOBACKSOFT-LA-HISTORIA.md)** | Versión Markdown |
| **[docs/DOBACKSOFT-PORTFOLIO.html](docs/DOBACKSOFT-PORTFOLIO.html)** | Portfolio técnico-visual |

### Para Desarrolladores
| Documento | Ubicación |
|-----------|-----------|
| Documentación técnica | `docs/DOBACKSOFT-V3-DOCUMENTACION.md` |
| Informe auditoría v8 | `docs/CALIDAD/INFORME-COMPLETO-AUDITORIA-Y-REMEDIACION.md` |
| Agentes / Convenciones | `AGENTS.md` |

---

**DobackSoft V3** © 2025-2026
