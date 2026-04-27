# DobackSoft V3 — Documentación Completa

> **Versión:** 10.0-FULL  
> **Fecha:** 2026-04-05  
> **Proyecto:** Plataforma Multi-tenant de Telemetría Vehicular

---

## 1. Historia del Proyecto

### 1.1 Origen y Visión

DobackSoft V3 es una plataforma **multi-tenant de análisis de estabilidad y telemetría vehicular** desarrollada por Antonio Hermoso. El proyecto surge de la necesidad de monitorizar flotas de vehículos profesionales, particularmente bomberos de la Comunidad de Madrid.

**Cliente confirmado:** Bomberos de la Comunidad de Madrid (CMadrid), con 7 vehículos operativos en 2 parques de bomberos (Alcobendas y Las Rozas).

### 1.2 Metodología de Desarrollo

El proyecto utiliza una metodología única basada en **IA asistida con modo bombero**:

```
YO → Les explico qué necesito
IA #1 → Escribe el código base
IA #2 → Revisa y optimiza
IA #3 → Busca errores y vulnerabilidades
IA #4 → Documenta y testea
YO → Reviso todo, apruebo cambios, decido
```

**Modo Bombero (Sustainable AI-Assisted Development):**
- **1 día ON:** Sesión intensiva de trabajo con IA
- **2 días OFF:** El sistema corre, se documenta, se procesa en background

### 1.3 Inversión en Herramientas

| Herramienta | Costo Mensual |
|-------------|---------------|
| Claude (API + Code) | $100 |
| OpenCode Zen | $20 |
| Gemini | $35 |
| Filmora | $100 |
| VPS Producción (Ubuntu) | Variable |
| Docker Containers | Variable |

### 1.4 Timeline del Proyecto

| Período | Actividad |
|---------|-----------|
| Octubre 2025 | Inicio del proyecto (23 commits) |
| Noviembre 2025 | Sprint principal de construcción (163 commits) |
| Diciembre 2025 | Consolidación (57 commits) |
| Enero 2026 | Mantenimiento (22 commits) |
| Febrero 2026 | Segunda oleada de features (101 commits) |
| **Marzo 2026** | **PICO: auditoría + remediación + security hardening (214 commits)** |
| Abril 2026 | Continuación (96 commits parciales) |

### 1.5 Estadísticas de Git

| Métrica | Valor |
|---------|-------|
| Commits totales | **676** |
| Autor principal | Antonio Hermoso (99.7%) |
| Commits "fix" | 307 (45.4%) |
| Commits "feat" | 107 (15.8%) |
| Commits "audit" | 66 (9.8%) |
| Commits "security" | 28 (4.1%) |
| Commits en fines de semana | 56 |
| Commits en madrugada (03:00-06:00) | 161 (24%) |

### 1.6 Filosofía

> "Mi trabajo no es programar. Mi trabajo es observar lo que la inteligencia artificial puede hacer en nuestro flujo de trabajo, documentarlo, mejorarlo, auditarlo, comprenderlo. Con mis ojos." — Antonio Hermoso

---

## 2. Stack Tecnológico

### 2.1 Backend

| Área | Tecnología | Versión |
|------|------------|---------|
| Runtime | Node.js | 20+ |
| Framework | Express | 4.x |
| Lenguaje | TypeScript | 5.8 - 5.9 |
| ORM | Prisma | 6.19.2 |
| Base de datos | PostgreSQL | 17 |
| Extensiones | PostGIS + pgvector | 3.5 |
| Cache | Redis | 7 |
| Colas | BullMQ | 5.x |
| Auth | JWT (httpOnly cookies) + CSRF + Passport | - |
| Mapas | Valhalla, TomTom API, OSM | - |
| IA | OpenAI API (GPT-4o) | - |
| PDF | pdfkit, jspdf, puppeteer | - |
| WebSocket | socket.io + ws | - |
| Logging | Winston + winston-daily-rotate-file | - |

### 2.2 Frontend

| Área | Tecnología | Versión |
|------|------------|---------|
| Framework | React | 18.x |
| Build | Vite | 6.x |
| Lenguaje | TypeScript | ~5.x |
| Estilos | Tailwind CSS 4 + MUI 5 + Ant Design 5 | - |
| Mapas | Leaflet + react-leaflet + TomTom SDK | - |
| Estado | Zustand + React Query (TanStack) + Context | - |
| Gráficas | Recharts + Chart.js + AntV G2Plot | - |
| Formularios | react-hook-form + Formik + Zod/Yup | - |
| i18n | i18next | es/en/fr |

### 2.3 Infraestructura

| Servicio | Puerto | Notas |
|----------|--------|-------|
| Backend | 9998 | Fijo |
| Frontend | 5174 | Fijo |
| PostgreSQL | 5434 (dev) / 5433 (prod) | Docker |
| Redis | 6379 | Docker, 256MB maxmemory |
| Valhalla | 8002 | Map-matching (opcional) |

### 2.4 Integraciones

| Servicio | Estado | API Key |
|----------|--------|---------|
| OpenAI (GPT-4o) | ✅ ACTIVA | Real |
| TomTom | ✅ ACTIVA | Real |
| Valhalla | ⚠️ CONFIGURADA | N/A (docker) |
| OSRM | ⚠️ CONFIGURADA | N/A (docker) |
| Google OAuth | ✅ CONFIGURADA | Passport |

---

## 3. Arquitectura del Sistema

### 3.1 Estructura de Directorios

```
DobackSoft/
├── backend/                  # API Node.js + Express + Prisma
│   ├── src/
│   │   ├── controllers/      # 70 controladores
│   │   ├── services/        # 275 servicios (CORE)
│   │   ├── routes/          # 122 rutas
│   │   ├── middleware/      # Auth, requireOrg, CSRF, rate limit
│   │   ├── workers/         # BullMQ workers
│   │   └── cron/           # Jobs programados
│   └── package.json
│
├── frontend/                 # React 18 + Vite + TypeScript
│   ├── src/
│   │   ├── components/     # 343 componentes
│   │   ├── pages/          # 92 páginas
│   │   ├── api/            # Clientes HTTP
│   │   ├── hooks/          # Custom hooks
│   │   ├── contexts/       # React contexts
│   │   ├── config/api.ts   # URLs centralizadas
│   │   └── store/          # Zustand stores
│   └── package.json
│
├── prisma/
│   ├── schema.prisma        # 94 modelos, 39 enums, 2,567 líneas
│   └── migrations/          # 40 migraciones
│
├── docs/                    # Documentación
├── scripts/                 # Scripts de utilidades
└── docker-compose.yml      # Producción
```

### 3.2 Capas del Sistema

```
┌─────────────────────────────────────────┐
│           FRONTEND (React 18)           │
│  Pages (92) · Components (343)        │
│  Store (Zustand) · API Layer          │
├─────────────────────────────────────────┤
│              API LAYER                   │
│   Routes (122) · Controllers (70)      │
├─────────────────────────────────────────┤
│           SERVICE LAYER                  │
│          Servicios (275)                 │
├─────────────────────────────────────────┤
│            DATA LAYER                    │
│      Prisma ORM · PostgreSQL            │
├─────────────────────────────────────────┤
│         INFRAESTRUCTURA                  │
│    Redis (cache/jobs) · Valhalla       │
└─────────────────────────────────────────┘
```

### 3.3 Modelo de Datos (Prisma)

- **94 modelos** con relaciones multi-tenant
- **39 enums** (ProcessingFileType, AlertSeverity, UserRole, etc.)
- **2,567 líneas** de schema
- **40 migraciones** aplicadas
- **Multi-tenant:** `organizationId` en tablas principales

---

## 4. Módulos del Sistema

| # | Módulo | Ruta | Estado | Descripción |
|---|--------|------|--------|-------------|
| 1 | **Panel de Control** | `/dashboard` | ✅ FUNCIONAL | KPIs en tiempo real |
| 2 | **Estabilidad** | `/stability` | ✅ FUNCIONAL | Métricas de conducción, eventos críticos |
| 3 | **Telemetría** | `/telemetry` | ✅ FUNCIONAL | Datos CAN en tiempo real, mapa GPS |
| 4 | **Inteligencia Artificial** | `/ai` | ✅ FUNCIONAL | Chat IA (FleetMind), patrones detectados |
| 5 | **Geofences** | `/geofences` | ✅ FUNCIONAL | CRUD de zonas, eventos entrada/salida |
| 6 | **Operaciones** | `/operations` | ✅ FUNCIONAL | Eventos, alertas, mantenimiento |
| 7 | **Reportes** | `/reports` | ✅ FUNCIONAL | Generación PDF, reportes personalizables |
| 8 | **Formación** | `/formacion/*` | ✅ FUNCIONAL | Kiosk conductores, exámenes |
| 9 | **Administración** | `/administration` | ✅ FUNCIONAL | ADMIN: gestión de flota, usuarios |
| 10 | **Config Sistema** | `/admin` | ✅ FUNCIONAL | ADMIN: panel con datos reales |
| 11 | **Observabilidad** | `/observability` | ✅ FUNCIONAL | ADMIN: logs, métricas |
| 12 | **Base de Conocimiento** | `/knowledge-base` | ✅ FUNCIONAL | ADMIN: documentos |
| 13 | **Command Center** | - | ✅ FUNCIONAL | WebSocket en tiempo real |
| 14 | **Speed Analysis** | `/speed-analysis` | ⚠️ PARCIAL | TomTom activo, Valhalla deshabilitado |

---

## 5. Pipeline de Ingesta de Datos

### 5.1 Flujo Completo

```
ENTRADA
  ├── Upload manual: POST /api/upload-unified/unified
  └── Ingesta automática: /api/ingestion/scan → process

PROCESAMIENTO
  UnifiedFileProcessorV2
  ├── Parsea archivos (GPS, Estabilidad, Rotativo)
  ├── Crea/asocia Vehicle
  ├── Crea Session
  └── Inserta measurements

POST-PROCESAMIENTO
  ├── Detección de eventos de estabilidad
  ├── Segmentos operacionales
  ├── Geofence events
  └── Speed violations
```

### 5.2 Parsers Implementados

| Parser | Formatos | Campos |
|--------|----------|--------|
| **RobustGPSParser** | 2 formatos | Filtrado España, interpolación gaps, corrección medianoche |
| **RobustStabilityParser** | 1 formato | 19 campos IMU: ax/ay/az, gx/gy/gz, roll/pitch/yaw, si, usciclo1-5 |
| **RobustRotativoParser** | 2 formatos | Estado 0/1, clave operativa 0-5 |

### 5.3 Sensores Reales Procesados

| Sensor | Campos | Unidades | Parser |
|--------|--------|----------|--------|
| Acelerómetro 3-axis | ax, ay, az | mg → m/s² (/100) | RobustStabilityParser |
| Giroscopio 3-axis | gx, gy, gz | deg/s (/100 en streaming) | RobustStabilityParser |
| Orientación derivada | roll, pitch, yaw | grados | RobustStabilityParser |
| Índice de Estabilidad | si | 0-1 (auto-normalizado) | RobustStabilityParser |
| Ultrasonido (5) | usciclo1-5 | raw | RobustStabilityParser |
| GPS | lat, lon, alt, speed, hdop, fix, sats | grados, m, km/h | RobustGPSParser |
| Rotativo | estado (0/1), clave (0-5) | booleano + enum | RobustRotativoParser |
| CAN/OBD2 | EngineRPM, VehicleSpeed, FuelSystemStatus | varies | Python decoder (legacy) |

---

## 6. Métricas del Codebase

### 6.1 Archivos

| Tipo | Cantidad |
|------|----------|
| Backend TypeScript (.ts) | 887 archivos |
| Frontend TSX/TS (.tsx/.ts) | 766 archivos |
| **Total TypeScript** | **1,953 archivos** |
| Controladores | 70 |
| Servicios | 275 |
| Rutas API | 122 |
| Páginas frontend | 92 |
| Componentes frontend | 343 |
| Modelos Prisma | 94 |
| Enums Prisma | 39 |
| Migraciones | 40 |
| Archivos de test | 381 |
| Scripts | 548 |
| Líneas schema.prisma | 2,567 |

### 6.2 Vehículos Reales (CMadrid)

| ID | Matrícula | Parque |
|----|-----------|--------|
| DOBACK022 | 4780KWM | - |
| DOBACK023 | 3377JNJ | - |
| DOBACK024 | 0696MXZ | - |
| DOBACK025 | 8093GPB | - |
| DOBACK026 | TEST | - |
| DOBACK027 | 5925MMH | Las Rozas (46 sesiones) |
| DOBACK028 | 7343JST | - |

---

## 7. Catálogo de Páginas del Frontend

### 7.1 Resumen

| Métrica | Valor |
|---------|-------|
| Total páginas | 94+ |
| Pages (directorio) | 92 |
| Componentes | 343 |
| Archivos TypeScript | 766 |
| Zustand stores | 8 |
| Contexts | 11 |
| Rutas definidas | 94+ |

### 7.2 Módulos del Frontend

| Módulo | Páginas | Estado |
|--------|---------|--------|
| Auth | 4 | ✅ |
| Dashboard | 8 | ✅ |
| Estabilidad | 6 | ✅ |
| Telemática | 6 | ✅ |
| Vehículos | 1 | ✅ |
| IA (FleetMind) | 6 | ✅ |
| Administración | 9 | ✅ |
| Ingesta/Upload | 5 | ✅ |
| Geofences | 2 | ✅ |
| Operaciones | 5 | ✅ |
| Alertas | 1 | ✅ |
| Reportes | 7 | ✅ |
| Formación (Legacy) | 7 | ✅ |
| Training (Nuevo) | 14 | ✅ |
| Command Center | 2 | ✅ |
| Config/Perfil | 5 | ✅ |
| Otras | 6 | ✅ |

### 7.3 Detalle por Módulo

#### Auth (4 páginas)
- `/login` — Login principal
- `/login-simple` — Login alternativo
- `/login-visor` — Login visor operativo
- `/register` — Registro de usuarios

#### Dashboard (8 páginas)
- `/dashboard` — Panel de control principal
- `/dashboard/panel` — Panel de control
- `/dashboard/estados-tiempos` — Estados y tiempos
- `/dashboard/puntos-negros` — Puntos negros
- `/dashboard/velocidad` — Análisis de velocidad
- `/dashboard/sesiones` — Gestión de sesiones
- `/dashboard/visor-operativo` — Visor operativo
- `/dashboard/tendencias` — Tendencias

#### Estabilidad (6 páginas)
- `/stability` — Página principal
- `/stability/analisis` — Análisis detallado
- `/stability/comparacion` — Comparador
- `/stability/mapa` — Mapa de eventos
- `/stability/metricas` — Métricas
- `/stability/graficas` — Gráficas

#### Telemática (6 páginas)
- `/telemetry` — Página principal
- `/telemetry/tiempo-real` — Tiempo real
- `/telemetry/mapa` — Mapa de vehículos
- `/telemetry/comparador` — Comparador
- `/telemetry/replay` — Replay de sesiones
- `/telemetry/metricas` — Métricas

#### IA / FleetMind (6 páginas)
- `/ai` — Chat principal
- `/ai/explicaciones` — Explicaciones
- `/ai/chat` — Chat con FleetMind
- `/ai/sugerencias` — Sugerencias
- `/ai/analisis` — Análisis
- `/ai/diagnostico` — Diagnóstico

#### Administración (9 páginas)
- `/admin` — Panel de admin
- `/admin/ingestion` — Dashboard de ingesta
- `/admin/test` — Tests
- `/admin/ideas` — Ideas y roadmap
- `/admin/operations` — Operaciones
- `/administration` — Administración de flota
- `/observability` — Observabilidad
- `/diagnostics` — Diagnósticos
- `/knowledge-base` — Base de conocimiento

#### Training (14+ páginas)
- `/training` — Layout principal
- `/training/kiosk` — Kiosko público
- `/training/student` — Página de estudiante
- `/training/instructor/students` — Lista de estudiantes
- `/training/instructor/students/:id` — Detalle de estudiante
- `/training/instructor/sessions/:id` — Detalle de sesión
- `/training/viewer/:sessionId` — Visor de sesión
- `/training/admin/*` — Múltiples páginas de admin

---

## 8. Estado de Auditorías

### 8.1 Evolución

| Versión | Fecha | Findings | Score | Estado |
|---------|-------|----------|-------|--------|
| Baseline | Ene 2026 | 76 | ~2.7/10 | Superada |
| v7.1 | Feb 2026 | - | ~3.2/10 | Superada |
| v8.0-EXTREME | Mar 2026 | 64 | 2.83/10 | Superada |
| **v9.0-CLOSABLE** | Abr 2023 | 50 | ~4.2/10 | NEEDS-WORK |
| **v10.0-FULL** | **Abr 2025** | **45** | **5.3/10** | **EN PROGRESO** |

### 8.2 Hallazgos v10.0-FULL

| Severidad | Cantidad | Estado |
|-----------|----------|--------|
| CRITICAL | 4 | Pendientes |
| HIGH | 12 | Pendientes |
| MEDIUM | 18 | Varios |
| LOW | 11 | Varios |
| **TOTAL** | **45** | - |

### 8.3 CRITICALs (4)

1. Transacción incompleta — Sesiones huérfanas
2. God Files Frontend (SessionsAndRoutesView 3439L, IngestionDashboard 2743L)
3. Math.random() para IDs (277 instancias)
4. Controllers Prisma directo (373 matches)

---

## 9. Bugs Conocidos

| # | Bug | Severidad | Impacto |
|---|-----|-----------|--------|
| 1 | gx/gy/gz escala inconsistente: streaming (/100) vs small-file (raw) | HIGH | Giroscopio difiere factor 100x |
| 2 | `rotativo: true` hardcodeado en event detector | MEDIUM | Ignora estado real del rotativo |
| 3 | `speed: 0` hardcodeado en metrics output | MEDIUM | Velocidad GPS no se inyecta |
| 4 | AlertWebSocket GET_ALERT_HISTORY devuelve `[]` | LOW | Historial no implementado |
| 5 | FleetMind tools declaradas sin handlers | LOW | GPT-4o no puede ejecutar tools |

---

## 10. Lo Que Está Bien ✅

### Seguridad
- ✅ requireOrg con audit trail para cross-org
- ✅ IDOR NotificacionService cerrado
- ✅ Auth token management (logout block, Redis)
- ✅ Rate limiting en endpoints sensibles
- ✅ CSRF protection implementado

### Pipeline de Datos
- ✅ N+1 KPIs resuelto (batch paralelo)
- ✅ Parsers robustos (GPS, Estabilidad, Rotativo)
- ✅ Transacciones parciales

### Operaciones
- ✅ Redis healthcheck implementado
- ✅ Graceful shutdown completo (3 WS + BullMQ)
- ✅ Health checks en producción

### Multi-tenant
- ✅ Aislamiento por organización
- ✅ Filtros por orgId en servicios
- ✅ GLOBAL_ADMIN con audit trail

---

## 11. Gaps y Limitaciones

### Técnicos
1. **Testing en producción:** 381 archivos de test existen pero no hay CI ejecutando tests automáticos
2. **CAN en pipeline V2:** Decoder Python funciona pero no está integrado en el flujo principal
3. **Valhalla en uso:** Código completo pero flag deshabilitado por defecto
4. **FleetMind tool execution:** Tools declaradas pero handlers no implementados
5. **Alert history WS:** Endpoint stub que devuelve array vacío

### Claims del Portfolio vs Realidad

| Claim en Portfolio | Realidad |
|-------------------|----------|
| "Score Final 8.5+" | **4.2/10** (v9.0) |
| "500 vehículos en ruta" | **7 vehículos reales** (CMadrid) |
| CAN como integrado | **PARCIAL** — Python funciona, TypeScript es STUB |
| Valhalla integrado | **PARCIAL** — Código existe, DESHABILITADO |
| socket.io | **FALSE** — Usa `ws`, no socket.io |

---

## 12. Comandos de Desarrollo

### Inicio del Proyecto

```bash
# Mac/Linux
./iniciar.sh

# Windows
.\iniciar.ps1
```

### Backend
```bash
cd backend
npm run dev       # Desarrollo
npm run build      # Build (tsc)
npm test          # Tests
```

### Frontend
```bash
cd frontend
npm run dev       # Desarrollo
npm run build     # Build
npm test         # Tests
```

### Docker
```bash
# Levantar todo (dev)
docker compose -f docker-compose.dev.yml up -d

# Con Valhalla
docker compose -f docker-compose.dev.yml --profile valhalla up -d

# Ver logs
docker logs dobacksoft-db-dev
docker logs dobacksoft-redis-dev
```

---

## 13. Referencias

| Documento | Ubicación |
|-----------|-----------|
| Informe Técnico v10 | `docs/CALIDAD/AUDIT-v10-FULL/INFORME-TECNICO-COMPLETO.md` |
| Hallazgos v10 | `docs/CALIDAD/AUDIT-v10-FULL/01-FINDINGS.md` |
| Closure Plan v10 | `docs/CALIDAD/AUDIT-v10-FULL/02-CLOSURE-PLAN.md` |
| Documentación Técnica | `docs/DOBACKSOFT-V3-DOCUMENTACION.md` |
| Historia del Proyecto | `docs/DOBACKSOFT-LA-HISTORIA.md` |
| Catálogo de Páginas | `docs/FRONTEND-CATALOGO-PAGINAS.md` |

---

## Resumen Ejecutivo

| Métrica | Valor |
|---------|-------|
| **Score Técnico Global** | **5.3/10** |
| **Total Findings** | **45** |
| **CRITICAL** | **4** |
| **HIGH** | **12** |
| **Commits totales** | **676** |
| **Archivos TypeScript** | **1,953** |
| **Servicios** | **275** |
| **Vehículos reales** | **7** (CMadrid) |
| **Estado** | **EN PROGRESO** |

---

*Documento generado: 2026-04-05*
*Versión: 10.0-FULL*
