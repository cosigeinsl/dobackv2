# Documentación Completa DobackSoft (StabilSafe V3) y Propuestas de Mejora

**Fecha:** 2026-02-13  
**Objetivo:** Documentar la aplicación desde cero para una persona sin conocimiento previo, con visión macro y micro (backend + frontend), y proponer mejoras en todos los ámbitos.

---

## PARTE I: VISIÓN MACRO

### 1. ¿Qué es DobackSoft?

**DobackSoft (StabilSafe V3)** es una plataforma **multi-tenant** (varias organizaciones en la misma instancia) para **análisis de estabilidad y telemetría vehicular**. Está orientada a flotas de vehículos (bomberos, emergencias, transporte) que necesitan:

- **Ingerir datos** de conducción (archivos GPS, estabilidad, CAN, rotativo)
- **Procesarlos** automáticamente para extraer sesiones, eventos y métricas
- **Visualizarlos** en paneles, mapas, gráficas y comparadores
- **Exportar** reportes en PDF con un clic
- **Gestionar** geocercas, alertas, mantenimiento y formación de conductores

**Core vendible:** flota por organización, ingesta y procesamiento de archivos, KPIs operativos, estabilidad, telemetría CAN/GPS, geofences, reportes programados y exportación PDF.

---

### 2. Arquitectura General

```
┌─────────────────────────────────────────────────────────────────────────┐
│                         FRONTEND (React + Vite)                         │
│  Puerto 5174 │ MUI + Tailwind │ React Router │ Context API + Hooks      │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                                    │ HTTP/REST (JSON)
                                    │ JWT (Bearer + cookie httpOnly)
                                    │ X-Organization-ID
                                    ▼
┌─────────────────────────────────────────────────────────────────────────┐
│                         BACKEND (Node.js + Express)                      │
│  Puerto 9998 │ TypeScript │ Prisma ORM │ Passport (JWT, Google OAuth)   │
└─────────────────────────────────────────────────────────────────────────┘
                                    │
                    ┌───────────────┼───────────────┐
                    ▼               ▼               ▼
            ┌──────────────┐ ┌──────────────┐ ┌──────────────┐
            │  PostgreSQL  │ │    Redis     │ │  S3/MinIO     │
            │  (Prisma)    │ │  (caché,     │ │  (archivos)  │
            │              │ │   BullMQ)    │ │              │
            └──────────────┘ └──────────────┘ └──────────────┘
```

**Stack técnico:**
- **Backend:** Node.js, Express, TypeScript, Prisma, PostgreSQL, Redis (opcional), BullMQ (colas)
- **Frontend:** React 18, Vite, MUI (Material-UI), Tailwind CSS, Leaflet/TomTom (mapas)
- **Inicio único:** `.\iniciar.ps1` (PowerShell) — libera puertos 9998/5174, limpia cachés, regenera Prisma, inicia backend y frontend, abre navegador

---

### 3. Multi-tenant y Roles

| Rol      | Alcance                                      | Menú típico                          |
|----------|----------------------------------------------|--------------------------------------|
| **ADMIN**   | Acceso total a todas las organizaciones       | Menú completo categorizado           |
| **MANAGER** | Solo su organización (parque/flota)          | Menú simplificado según viewMode     |
| **OPERATOR**| Operativo (futuro)                           | —                                    |
| **VIEWER**  | Solo lectura (futuro)                        | —                                    |

Cada organización tiene:
- **viewMode:** STANDARD, OPERATIVO, EVALUACION, ANALISTA, OPERACIONES, GEOFENCES, GESTION, COMPLETO
- **formacionHabilitada:** si tiene módulo de formación
- **anonymize:** modo feria (oculta nombres reales)

---

### 4. Flujo de Datos Principal

```
Archivo (GPS/Estabilidad/CAN) 
    → Upload manual (UI) o Ingesta automática (FileWatcher)
    → UnifiedFileProcessorV2 (parseo)
    → Prisma: Vehicle, Session, GpsMeasurement, StabilityMeasurement, stability_events
    → Dashboard, Telemetría, Estabilidad, Reportes PDF
```

---

## PARTE II: BACKEND (VISIÓN MICRO)

### 5. Estructura del Backend

```
backend/
├── src/
│   ├── index.ts              # Punto de entrada: HTTP server, WebSocket, cron
│   ├── config/                # server.ts, database, passport, env, paths
│   ├── routes/                # ~60 archivos de rutas montados en index.ts
│   ├── controllers/           # Lógica de negocio (Dashboard, TelemetryV2, etc.)
│   ├── services/              # ~50 servicios (Ingestion, AIService, Geofence, etc.)
│   ├── middleware/            # authenticate, requireOrg, error, requireFormacion
│   ├── lib/                   # prisma.ts (cliente Prisma)
│   ├── utils/                 # logger, dateFormatters, severity, report
│   ├── workers/              # reportWorker (BullMQ)
│   └── websocket/             # alertWebSocket
├── prisma/                    # Schema en raíz: ../prisma/schema.prisma
└── package.json
```

### 6. Rutas API Principales

Prefijo `/api`. Todas requieren autenticación salvo login, register, refresh, health.

| Área          | Prefijo              | Uso principal                                      |
|---------------|----------------------|----------------------------------------------------|
| Auth          | /auth                | login, register, refresh-token, profile, logout    |
| Dashboard     | /dashboard           | KPIs, métricas, vehículos                         |
| Sesiones      | /sessions, /sesion  | CRUD sesiones, subida                              |
| Estabilidad   | /stability           | Sesiones, eventos, datos estabilidad              |
| Telemetría    | /telemetry, /telemetry-v2 | Datos CAN/GPS, mapas, replay                   |
| Velocidad     | /speed               | Violaciones, zonas críticas                       |
| Puntos negros | /hotspots            | Ranking, puntos críticos                          |
| Ingesta       | /ingestion           | Scan, process, jobs, filewatcher                  |
| Upload        | /upload, /upload-unified | Subida manual de archivos                      |
| Geofences     | /geofences           | CRUD geocercas, reglas, eventos                    |
| Reportes      | /reports, /pdf-export| Generación PDF, reportes programados               |
| IA            | /ai                  | Explicaciones, chat, sugerencias                   |
| Operaciones   | /operations          | Eventos, alertas, mantenimiento                   |
| Admin         | /admin, /users, /organizations | Gestión sistema (ADMIN)                  |

### 7. Modelos Prisma Nucleares

Más de 70 modelos. Los esenciales:

| Modelo              | Descripción                                           |
|---------------------|-------------------------------------------------------|
| Organization        | Multi-tenant; viewMode, formacionHabilitada          |
| User                | Auth; role, organizationId                            |
| Vehicle             | Flota; organizationId                                 |
| Session             | Sesión de conducción; vehicleId, fecha                |
| GpsMeasurement      | Puntos GPS por sesión                                 |
| StabilityMeasurement| Datos estabilidad (ax, ay, az, roll, pitch, SI)       |
| stability_events    | Eventos de estabilidad (severidad, tipo)              |
| IngestionJob        | Cola de ingesta automática                            |
| Geofence, GeofenceRule, GeofenceEvent | Geocercas y eventos          |
| Park, Zone          | Parques y zonas operativas                            |
| Alert, Notification | Alertas y notificaciones                              |

### 8. Middlewares Clave

- **authenticate:** Valida JWT, carga `req.user`
- **requireOrg:** Asigna `req.orgId` desde `user.organizationId` (o query/body para ADMIN)
- **requireFormacion:** Verifica formacionHabilitada o org Demo/Formación
- **requireRole(ADMIN):** Solo ADMIN

### 9. Servicios Críticos

- **IngestionService:** Ingesta automática (scan, process, jobs)
- **UnifiedFileProcessorV2:** Parseo de archivos → Vehicle, Session, mediciones
- **DashboardService:** KPIs, métricas
- **AIService:** Explicaciones, chat, sugerencias
- **GeofenceDetectorService:** Detección entrada/salida geocercas
- **TelemetryV2Controller:** Datos de telemetría
- **redisService:** Caché y colas BullMQ

---

## PARTE III: FRONTEND (VISIÓN MICRO)

### 10. Estructura del Frontend

```
frontend/
├── src/
│   ├── App.tsx
│   ├── routes.tsx              # Rutas React Router
│   ├── config/
│   │   └── api.ts              # URLs, endpoints, timeouts (NUNCA hardcodear)
│   ├── contexts/               # AuthContext, AppModeContext, PDFExportContext, etc.
│   ├── components/            # Navigation, Layout, Dashboard, sessions, etc.
│   ├── pages/                  # Páginas por ruta (UnifiedDashboard, UnifiedAI, etc.)
│   ├── hooks/                  # useAuth, usePermissions, useOptimizedDashboard, etc.
│   ├── services/               # api.ts, auth.ts, tokenStore
│   ├── utils/                  # logger (NUNCA console.log)
│   └── types/                  # auth, permissions, api
├── vite.config.ts
└── package.json
```

### 11. Rutas Frontend Principales

| Path                    | Componente              | Descripción                          |
|-------------------------|-------------------------|--------------------------------------|
| /login                  | Login                   | Autenticación                        |
| /dashboard, /dashboard/* | UnifiedDashboard      | Panel de Control (KPIs, Puntos Negros, Velocidad, Sesiones, Tendencias) |
| /stability, /stability/* | UnifiedEstabilidad    | Análisis estabilidad                 |
| /telemetry, /telemetry/* | UnifiedTelemetria     | Telemetría CAN/GPS                   |
| /ai, /ai/*              | UnifiedAI               | Inteligencia Artificial              |
| /geofences              | GeofencesManager       | Geocercas                            |
| /operations, /operations/* | UnifiedOperations  | Eventos, Alertas, Mantenimiento     |
| /reports, /reports/*    | ReportesUnificadosPage  | Reportes y PDF                       |
| /upload                 | UploadPage              | Subida manual                        |
| /ingestion              | IngestionDashboard      | Ingesta automática                   |
| /administration         | ManagerAdministration   | Gestión parques, vehículos, usuarios|
| /formacion/*            | VisorFormacionPage, etc.| Formación (visor, casos, comparador) |
| /profile                | Perfil                  | Mi Cuenta                            |

### 12. Contextos y Estado

- **AuthContext:** usuario, login, logout, refreshProfile, switchRole
- **AppModeContext:** viewMode, anonymize, hasViewModeModule
- **PDFExportContext:** exportación PDF
- **TVWallModeContext:** modo TV Wall en dashboard
- **VehicleContext:** vehículo seleccionado

### 13. Navegación y Menú

- **Navigation.tsx:** Menú según rol (ADMIN: categorizado; MANAGER: dashboardTabs)
- **ViewModeRoute:** Protege rutas según viewMode de la organización
- **HIDE_MENU_PATHS:** Rutas ocultas del menú (actualmente vacío)

### 14. Configuración API

- **frontend/src/config/api.ts:** BASE_URL, endpoints, timeouts, headers
- Variables de entorno: VITE_API_URL, VITE_API_TIMEOUT, VITE_TOMTOM_API_KEY, etc.

---

## PARTE IV: FLUJOS DETALLADOS

### 15. Flujo de Login

1. Usuario abre app → AuthContext lee token y user de localStorage
2. Si hay token → setAuthToken, refresh-profile en segundo plano
3. Si no → redirect a /login
4. Login: POST /api/auth/login → token + user → localStorage + navigate /dashboard
5. Peticiones: interceptor añade Bearer + X-Organization-ID

### 16. Flujo de Subida y Procesamiento

1. **Upload manual:** UploadPage → POST /api/upload-unified/unified (archivos)
2. **Ingesta automática:** IngestionDashboard → POST /api/ingestion/scan → jobs → POST /api/ingestion/process
3. Backend: UnifiedFileProcessorV2 parsea → crea Vehicle, Session, GpsMeasurement, StabilityMeasurement, stability_events
4. Datos visibles en dashboard, telemetría, estabilidad

### 17. Flujo de Exportación PDF

1. Usuario hace clic en "Exportar PDF" en Panel, Sesiones, Comparador, etc.
2. Frontend: useRouteExportFunction, enhancedPDFExportService
3. Backend: /api/pdf-export o generación en cliente (html2canvas, jsPDF)
4. Descarga PDF con métricas, gráficas, mapa

---

## PARTE V: PROPUESTAS DE MEJORA

### A. Backend

| Ámbito        | Mejora                                                                 | Prioridad |
|---------------|------------------------------------------------------------------------|-----------|
| **Auth**      | Migrar rutas con solo `authenticate` a `authenticate + requireOrg` (telemetry, mapRoutes, sessionsUpload, zones) | Alta      |
| **Auth**      | Eliminar uso de `req.query.organizationId` en handlers (deprecar endpoint mock en routes/index.ts) | Alta      |
| **Logging**   | Sustituir `console.log` por `logger` en scripts de BD/CLI             | Media     |
| **Tests**     | Aumentar cobertura de tests unitarios e integración                    | Alta      |
| **API**       | Documentar OpenAPI (Swagger) de forma completa y actualizada           | Media     |
| **Caché**     | Definir estrategia clara cuando Redis no está disponible               | Media     |
| **Errores**   | Estandarizar códigos y mensajes de error en respuestas API              | Media     |
| **Validación**| Añadir validación de entrada (Zod/Joi) en rutas críticas                 | Alta      |

### B. Frontend

| Ámbito        | Mejora                                                                 | Prioridad |
|---------------|------------------------------------------------------------------------|-----------|
| **Bundle**    | Code-splitting más agresivo (Analytics, TelemetryMapAdvanced >500KB)    | Alta      |
| **Lazy**      | Revisar imports dinámicos vs estáticos (telemetry-v2, auth)            | Media     |
| **Accesibilidad** | Revisar aria-labels, contraste, navegación por teclado              | Media     |
| **Tests**     | Añadir tests E2E para flujos críticos (login, upload, export PDF)      | Alta      |
| **i18n**      | Completar traducciones (actualmente parcial)                          | Baja      |
| **Errores**   | Mostrar mensajes de error amigables al usuario                        | Media     |
| **Loading**   | Skeleton/loading consistente en todas las páginas                     | Media     |

### C. Base de Datos

| Ámbito        | Mejora                                                                 | Prioridad |
|---------------|------------------------------------------------------------------------|-----------|
| **Índices**   | Revisar FKs sin índice (auditoría supabase-postgres-best-practices)    | Alta      |
| **VACUUM**    | Programar VACUUM/ANALYZE tras subidas masivas                          | Media     |
| **Migraciones** | Mantener migraciones aplicadas y documentadas                      | Alta      |
| **Schema**    | Revisar modelos duplicados o legacy (application_logs, processing_log) | Baja      |

### D. DevOps e Infraestructura

| Ámbito        | Mejora                                                                 | Prioridad |
|---------------|------------------------------------------------------------------------|-----------|
| **Docker**    | Revisar Dockerfile.prod y docker-compose para producción               | Alta      |
| **CI/CD**     | Pipeline automatizado (lint, test, build) en cada PR                   | Alta      |
| **Monitoreo** | Integrar observabilidad (métricas, traces) en producción               | Media     |
| **Backups**   | Procedimiento documentado y automatizado                              | Alta      |

### E. Documentación y Onboarding

| Ámbito        | Mejora                                                                 | Prioridad |
|---------------|------------------------------------------------------------------------|-----------|
| **README**    | README raíz con quick start, requisitos, comandos esenciales           | Alta      |
| **Onboarding**| Guía paso a paso para nuevo desarrollador                             | Media     |
| **Arquitectura** | Diagrama C4 o similar actualizado                                  | Media     |
| **Changelog** | Mantener CHANGELOG.md con versiones y cambios                         | Baja      |

### F. Seguridad

| Ámbito        | Mejora                                                                 | Prioridad |
|---------------|------------------------------------------------------------------------|-----------|
| **Rate limit**| Revisar límites por endpoint (auth vs API general)                     | Media     |
| **CORS**      | Configurar orígenes permitidos explícitamente en producción            | Alta      |
| **Secrets**   | Verificar que no hay claves en código (grep en cada PR)                | Alta      |
| **Headers**   | Añadir headers de seguridad (CSP, X-Frame-Options, etc.)           | Media     |

### G. UX y Producto

| Ámbito        | Mejora                                                                 | Prioridad |
|---------------|------------------------------------------------------------------------|-----------|
| **Feedback**  | Toasts y mensajes de éxito/error consistentes                          | Media     |
| **Filtros**   | Persistir filtros en URL para compartir vistas                        | Baja      |
| **Offline**   | Indicador de conexión y manejo de errores de red                       | Baja      |
| **Mobile**    | Revisar usabilidad en móvil (menú, tablas, mapas)                      | Media     |

---

## PARTE VI: CHECKLIST DE VERIFICACIÓN (DoD)

Antes de cerrar un cambio/PR:

1. **tsc** sin errores en backend y/o frontend
2. **Grep de secretos:** no commitear claves, tokens ni URLs sensibles
3. **Health:** `curl http://localhost:9998/health` → 200
4. **Migraciones:** `npx prisma migrate status` limpio
5. **URLs:** usar `config/api.ts`, no hardcodear
6. **Logging:** usar `logger`, no `console.log`
7. **organizationId:** handlers usan solo `req.orgId`

---

## Resumen Ejecutivo

DobackSoft es una plataforma madura y funcional para análisis de flotas vehiculares. La arquitectura es sólida (multi-tenant, roles, viewMode), pero hay margen de mejora en consistencia (auth/requireOrg), tests, documentación, bundle size y seguridad. Las propuestas anteriores priorizan impacto y esfuerzo.

---

## Referencias

- **Mapa detallado de rutas backend:** `docs/00-GENERAL/PROYECTO-REVISION-100.md` (sección 2)
- **Mapa detallado de rutas frontend:** `docs/00-GENERAL/PROYECTO-REVISION-100.md` (sección 3)
- **Reglas del proyecto:** `AGENTS.md` (raíz)
- **Auth y tenant:** `docs/agents/authagents.md`
- **Pipeline e ingesta:** `docs/agents/pipelineagents.md`

**Documento generado tras análisis macro y micro con skill brainstorming.**
