# DobackSoft V3 — Documentación Unificada

**Última actualización:** Marzo 2026  
**Estado:** Documento maestro consolidado

---

## 1. Qué es DobackSoft V3

Plataforma **multi-tenant** de análisis de estabilidad y telemetría vehicular (CAN/GPS) para flotas profesionales.

**Core vendible:**
- Flota de vehículos por organización
- Ingesta y procesamiento de archivos (sesiones/eventos)
- KPIs operativos y de estabilidad
- Telemetría CAN/GPS
- Geofences y eventos entrada/salida
- Reportes programados y exportación PDF en 1 clic
- Módulo de formación (kiosk para conductores)

---

## 2. Stack Tecnológico

### Backend

| Área | Tecnología |
|------|------------|
| Runtime | Node.js 20 + Express 4 |
| Lenguaje | TypeScript 5.8 |
| ORM / DB | Prisma 6 + PostgreSQL 17 + PostGIS |
| Cache / Colas | Redis 7 (ioredis) + BullMQ 5 |
| Auth | JWT (httpOnly cookies) + CSRF + Passport (Google OAuth opcional) |
| Mapas | Valhalla (map-matching), TomTom API, OSM road_speed_limits |
| IA | OpenAI API |
| PDF | pdfkit, jspdf, puppeteer |
| WebSocket | socket.io + ws |
| Logging | Winston + winston-daily-rotate-file |

### Frontend

| Área | Tecnología |
|------|------------|
| Framework | React 18 |
| Build | Vite 6 |
| Estilos | Tailwind CSS 4 + MUI 5 + Ant Design 5 |
| Mapas | Leaflet + react-leaflet + TomTom SDK |
| Estado | Zustand + React Query (TanStack) + Context |
| Gráficas | Recharts + Chart.js + AntV G2Plot |
| Formularios | react-hook-form + Formik + Zod/Yup |
| i18n | i18next (es/en/fr) |

### Infraestructura

- Docker + Docker Compose
- CI/CD: GitHub Actions
- Puertos fijos: **Backend 9998**, **Frontend 5174**

---

## 3. Estructura del Proyecto

```
DobackSoft/
├── backend/                  # API Node.js + Express + Prisma
│   ├── src/
│   │   ├── controllers/      # Controladores por módulo
│   │   ├── services/         # Servicios de negocio
│   │   ├── routes/           # Archivos de rutas
│   │   ├── middleware/       # auth, seguridad, validación
│   │   ├── workers/         # BullMQ workers
│   │   └── cron/            # Jobs programados
│   └── package.json
│
├── frontend/                 # React 18 + Vite + TypeScript
│   ├── src/
│   │   ├── components/      # Componentes UI
│   │   ├── pages/            # Páginas por módulo
│   │   ├── api/              # Clientes HTTP
│   │   ├── hooks/            # Custom hooks
│   │   ├── contexts/        # React contexts
│   │   ├── config/api.ts     # URLs centralizadas
│   │   └── store/            # Zustand stores
│   └── package.json
│
├── prisma/
│   ├── schema.prisma         # ~80 modelos
│   └── migrations/
│
├── docs/                     # Documentación
├── scripts/                  # Scripts de utilidades
└── docker-compose.yml        # Producción
```

---

## 4. Módulos del Sistema

| Módulo | Ruta | Descripción |
|--------|------|-------------|
| **Panel de Control** | `/dashboard` | KPIs en tiempo real, pestañas por área |
| **Estabilidad** | `/stability` | Métricas de conducción, eventos críticos |
| **Telemetría** | `/telemetry` | Datos CAN en tiempo real, mapa GPS |
| **Inteligencia Artificial** | `/ai` | Chat IA, patrones detectados |
| **Geofences** | `/geofences` | CRUD de zonas, eventos entrada/salida |
| **Operaciones** | `/operations` | Eventos, alertas, mantenimiento |
| **Reportes** | `/reports` | Generación PDF, reportes personalizables |
| **Formación** | `/formacion/*` | Kiosk conductores, exámenes |
| **Administración** | `/administration` | ADMIN: gestión de flota, usuarios |
| **Config Sistema** | `/admin` | ADMIN: panel con datos reales |
| **Observabilidad** | `/observability` | ADMIN: logs, métricas |
| **Base de Conocimiento** | `/knowledge-base` | ADMIN: documentos |

---

## 5. Autenticación y Multi-Tenant

### Roles

| Rol | Acceso |
|-----|--------|
| **ADMIN** | Acceso total, puede cambiar de organización |
| **MANAGER** | Solo su organización y flota |
| **OPERATOR** | Roles legacy (no usado activamente) |
| **USER** | Roles legacy |

### Middleware de Auth

- **`authenticate`**: Valida JWT, consulta BD por usuario
- **`requireOrg`**: Asigna `req.orgId`. ADMIN puede hacer override por query/body

**Orden obligatorio:** `authenticate` → `requireOrg`

### Endpoints Públicos (sin auth)

- `POST /api/auth/login`
- `POST /api/auth/register`
- `POST /api/auth/refresh-token`
- `GET /health`
- `GET /api/health`

Todo lo demás requiere autenticación.

### Regla de Organización

**En handlers:** usar **solo** `req.orgId`.  
**Prohibido:** leer `req.query.organizationId` o `req.body.organizationId` en lógica de negocio.

---

## 6. Pipeline de Ingesta

```
ENTRADA
  ├── Upload manual: POST /api/upload-unified/unified
  └── Ingesta automática: /api/ingestion/scan → process

PROCESAMIENTO
  UnifiedFileProcessorV2
  ├── Parsea archivos (GPS, Estabilidad, Rotativo, CAN)
  ├── Crea/asocia Vehicle
  ├── Crea Session
  └── Inserta measurements

POST-PROCESAMIENTO
  ├── Detección de eventos de estabilidad
  ├── Segmentos operacionales
  ├── Geofence events
  └── Speed violations
```

### Puntos de Fallo Conocidos

1. Sesión + measurements NO son atómicos
2. Post-procesamiento sin retry/resume
3. Geofence events sin deduplicación
4. Jobs en PROCESSING no se recuperan si el servidor cae

---

## 7. Reglas Críticas de Desarrollo

| Regla | Descripción |
|-------|-------------|
| **URLs** | Usar siempre `frontend/src/config/api.ts` |
| **Logging** | Usar `logger` de `utils/logger` — nunca `console.log` |
| **Puertos** | Backend `9998`, frontend `5174` — no cambiar |
| **Multi-tenant** | Usar `req.orgId` en handlers |
| **Auth** | Aplicar `authenticate` + `requireOrg` en rutas protegidas |
| **Inicio** | Usar `iniciar.ps1` (Windows) o `./iniciar.sh` (Mac/Linux) |

---

## 8. Cómo Iniciar el Sistema

### Windows
```powershell
.\iniciar.ps1
```

### macOS / Linux
```bash
./iniciar.sh
```

### Verificación
```bash
# Smoke test
npm run test:smoke

# Health check
curl -s -o Nul -w "%{http_code}" http://localhost:9998/health
```

### Requisitos Previos

1. PostgreSQL 17 + PostGIS en `localhost:5432` (o ajustar `DATABASE_URL`)
2. Redis 7 (opcional en dev)
3. Archivo `.env` con variables críticas:
   - `DATABASE_URL`
   - `JWT_SECRET`
   - `JWT_REFRESH_SECRET`
   - `FRONTEND_URL`

---

## 9. Credenciales de Ejemplo (tras seed)

| Organización | Admin | Manager |
|--------------|-------|---------|
| CMadrid | `admin@cmadrid.com` / `admin123` | `manager@cmadrid.com` / `admin123` |
| Demo | `admin@demo.com` / `admin123` | `manager@demo.com` / `admin123` |
| Formación | `admin@formacion.com` / `admin123` | `manager@formacion.com` / `admin123` |

---

## 10. Estado Actual del Proyecto

### Funciona

- Pipeline completo: ingesta → procesamiento → KPIs → visualización
- Autenticación JWT con roles ADMIN / MANAGER
- Multi-tenant con aislamiento por organización
- Módulos: estabilidad, telemetría, geofences, reportes, administración
- WebSocket para alertas en tiempo real
- Docker Compose funcional para producción
- Módulo de formación funcional
- i18n con traducciones es/en/fr

### Incompleto / En Desarrollo

- **apps/artificial-world**: Spin-off en scaffold inicial
- **Google OAuth**: Requiere configurar variables en `.env`
- **Valhalla map-matching**: Opcional, requiere ~4GB RAM
- **Notificaciones push**: Excluido del build (incompleto)

### Problemas Conocidos

- Migraciones Prisma con timestamps duplicados
- `frontend/Dockerfile` legacy usa `/app/build` (usar `Dockerfile.prod`)
- ~170 archivos frontend con `console.log`
- ~170 archivos frontend con `: any` (TypeScript no estricto)

---

## 11. Referencias

| Recurso | Ubicación |
|---------|-----------|
| Inicio del sistema | [INICIAR-SISTEMA-COMPLETO.md](00-INICIO/INICIAR-SISTEMA-COMPLETO.md) |
| Arquitectura frontend | [FRONTEND/ARCHITECTURE.md](FRONTEND/ARCHITECTURE.md) |
| Estado real del sistema | [00-GENERAL/SSOT-ESTADO-REAL-SISTEMA.md](00-GENERAL/SSOT-ESTADO-REAL-SISTEMA.md) |
| Revisión 100% | [00-GENERAL/PROYECTO-REVISION-100.md](00-GENERAL/PROYECTO-REVISION-100.md) |

---

*Documento consolidado —取代 docs/00-INICIO/*.md, docs/agents/*.md, y otros documentos dispersos.*
