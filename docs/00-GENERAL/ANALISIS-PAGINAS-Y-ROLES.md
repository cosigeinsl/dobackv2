# Análisis detallado de páginas y roles – DobackSoft

**Fecha:** 6 de febrero de 2026  
**Objetivo:** Ofrecer una imagen clara del sistema: qué páginas existen, para qué rol (MANAGER/ADMIN), cuáles son funcionales o no, y qué mejoras o funcionalidades nuevas son recomendables.

---

## 1. Introducción

Este documento es el resultado de un análisis sistemático de las rutas del frontend, los componentes de página asociados y su uso (o no) de APIs del backend. Sirve como inventario de estado y como guía para priorizar correcciones y nuevas funcionalidades.

### Convenciones de estado funcional

| Estado | Descripción |
|--------|-------------|
| **Funcional** | Página conectada a API real(es), operativa y usable en producción. |
| **Parcial** | Parte de la funcionalidad está conectada; hay TODOs, características faltantes o dependencias sin implementar en backend. |
| **Mock/Demo** | Datos hardcodeados o simulados; sin llamadas a backend o con comentarios explícitos de "datos simulados". |
| **No implementado** | Mensaje "en desarrollo", endpoints inexistentes en backend, o acciones deshabilitadas. |
| **Legacy/Redirección** | Ruta que redirige a otra o componente legacy no alineado con el flujo actual. |

---

## 2. Inventario de rutas y páginas

| Ruta | Componente | Rol(es) | Estado | Backend principal |
|------|------------|---------|--------|-------------------|
| `/` | Navigate to /dashboard o /login | - | - | - |
| `/inicio` | DirectoryPage | ADMIN | Funcional | Ninguno (catálogo estático) |
| `/dashboard` | UnifiedDashboard (KPIs) | MANAGER, ADMIN | Funcional | /api/kpis, /api/dashboard, /api/telemetry-v2, etc. |
| `/dashboard/panel` | UnifiedDashboard | MANAGER, ADMIN | Funcional | Idem |
| `/dashboard/estados-tiempos` | UnifiedDashboard | ADMIN | Funcional | Idem |
| `/dashboard/puntos-negros` | UnifiedDashboard | MANAGER, ADMIN | Funcional | /api/hotspots/*, stability |
| `/dashboard/velocidad` | UnifiedDashboard | MANAGER, ADMIN | Funcional | /api/speed/* |
| `/dashboard/sesiones` | UnifiedDashboard | MANAGER, ADMIN | Funcional | /api/telemetry-v2/sessions, timeline |
| `/dashboard/visor-operativo` | UnifiedDashboard | ADMIN | Funcional | sessions, timeline |
| `/vehicles` | UnifiedVehicles | ADMIN | Funcional | /api/vehicles, sessionService |
| `/telemetry` | UnifiedTelemetria | ADMIN | Funcional | /api/telemetry-v2/* |
| `/ai` | UnifiedAI | ADMIN | Funcional | /api/ai/* |
| `/admin` | UnifiedAdmin | ADMIN | Funcional | /api/users, organizaciones |
| `/ingestion` | IngestionDashboard | ADMIN, MANAGER | Funcional | /api/ingestion/*, processing |
| `/debug/daily` | DebugDailyAnalysis | ADMIN | Funcional | /api/* (diagnóstico) |
| `/data-consistency` | DataConsistencyChecker | ADMIN | Funcional | APIs de datos |
| `/administration` | ManagerAdministration | ADMIN | Funcional | /api/parks, vehicles, users |
| `/observability` | ObservabilityPage | ADMIN | Funcional | ObservabilityAPI, useObservabilityData |
| `/diagnostics` | SystemDiagnostics | ADMIN | Funcional | /api/kpis/summary, /api/vehicles, /api/sessions |
| `/stability` | UnifiedEstabilidad | ADMIN | Funcional | /api/stability/*, hotspots |
| `/reports` | ReportesUnificadosPage | ADMIN | Funcional | /api/reports/* |
| `/settings` | Settings | ADMIN (no en menú) | Funcional | GET/PUT /api/settings/preferences; persistencia en UserConfig |
| `/profile` | Perfil | MANAGER, ADMIN | Funcional | userProfile, auth |
| `/perfil` | Perfil | MANAGER, ADMIN | Funcional | Idem |
| `/upload-session` | UploadData | ADMIN | Funcional | upload, sessions |
| `/upload` | UploadPage | ADMIN | Funcional | `POST /api/upload-unified/unified` (pipeline unificado) |
| `/upload-single` | SingleSessionUpload | ADMIN | Funcional | upload |
| `/geofences` | GeofencesManager | ADMIN | Funcional | /api/geofences (crear, editar, eliminar); diálogo de edición con GeofenceForm |
| `/geofences-legacy` | GeofencesManager | ADMIN | Funcional | Idem |
| `/analytics` | Analytics | ADMIN | Funcional | /api/analytics/trends; series LTR/SSF/DRS desde eventos de estabilidad |
| `/knowledge-base` | KnowledgeBase | ADMIN | Funcional | /api/knowledge (list, upload, download, delete); KnowledgeDocument en BD |
| `/system-status` | SystemStatusPage | ADMIN | Funcional | /api/system/status (backend systemStatus) |
| `/events` | Events | ADMIN | Funcional | /api/events, vehicleService |
| `/operations` | UnifiedOperations | ADMIN | Funcional | Contenedor; tabs: GestorEventos, AlertsManager, MaintenanceManager, IngestionStatus (cada uno con API) |
| `/alerts` | AlertsManager | ADMIN | Funcional | /api/alerts/* |
| `/maintenance` | MaintenanceManager | ADMIN | Funcional | /api/mantenimientos/* |
| `/route-analysis` | RouteAnalysis | ADMIN | Funcional | /api/route-analysis/summary; rutas y cuellos de botella desde sesiones y excesos de velocidad |
| `/formacion/visor` | VisorFormacionPage | MANAGER, ADMIN | Funcional | sessions, timeline, formación |
| `/formacion/casos` | CasosEstudioPage | MANAGER, ADMIN | Funcional | /api/case-studies |
| `/formacion/evaluacion` | EvaluacionPage | ADMIN | Funcional | /api/evaluations (evaluationsService) |
| `/formacion/estudiantes` | EstudiantesPage | ADMIN | Funcional | studentsService |
| `/formacion/visor-operativo` | VisorOperativoPage | ADMIN | Funcional | sessions, timeline |
| `/formacion/comparador` | ComparisonPage | MANAGER, ADMIN | Funcional | sessions, comparación |
| `/formacion/subida-manual` | SubidaManualPage | MANAGER, ADMIN | Funcional | upload, formación |
| `/gestion-flota` | ManagementDashboard | (legacy) | Legacy | Componente en components/; ruta poco usada |
| `/automated-reports` | Navigate to /reports | ADMIN | - | Redirección |
| `/emergency-modules` | Navigate to /dashboard | - | - | Redirección |
| `/visor` | VisorPage | (sin MainLayout) | Funcional | Sesiones/visor legacy |
| `/login`, `/login-simple` | Login | Público | - | Auth |
| `/login-formacion` | LoginFormacion | Público | - | Auth |
| `/register` | Register | Público | - | Auth |

---

## 3. Vista por rol

### 3.1 MANAGER

El menú del MANAGER (dashboardTabs en Navigation) muestra solo estas opciones. Todas están bajo el mismo MainLayout y barra de filtros global.

| Ítem de menú | Ruta | Estado | Nota |
|--------------|------|--------|------|
| Panel de Control | `/dashboard` | Funcional | KPIs, métricas, filtros globales. |
| Puntos Negros | `/dashboard/puntos-negros` | Funcional | Mapa de calor, ranking, severidad. |
| Velocidad | `/dashboard/velocidad` | Funcional | Violaciones, zonas críticas, mapa. |
| Sesiones | `/dashboard/sesiones` | Funcional | Lista de sesiones, timeline, exportación. |
| Visor Operativo | `/formacion/visor` | Funcional | Reproducción, mapa, métricas formación. |
| Casos de estudio | `/formacion/casos` | Funcional | Casos guardados, filtros, favoritos. |
| Comparador | `/formacion/comparador` | Funcional | Dos visores lado a lado. |
| Subida manual | `/formacion/subida-manual` | Funcional | Subida de archivos formación. |

No aparecen en el menú MANAGER (pero sí pueden para ADMIN): Estados y Tiempos, Visor Operativo (dashboard), Ingesta, Estabilidad, Telemetría, IA, Geofences, Operaciones, Alertas, Mantenimiento, Reportes, Sistema, etc.

### 3.2 ADMIN

El menú ADMIN está categorizado. En barra solo: **Inicio**, **Panel**, **Menú** (desplegable). El desplegable agrupa el resto por categoría.

**Barra (siempre visible)**

| Ítem | Ruta | Estado |
|------|------|--------|
| Inicio | `/inicio` | Funcional (directorio) |
| Panel | `/dashboard` | Funcional |

**Menú desplegable por categoría**

- **Análisis:** Estabilidad (`/stability`), Telemetría (`/telemetry`), Vehículos (`/vehicles`) – Funcional.
- **Inteligencia Artificial:** Copiloto IA (`/ai`) – Funcional.
- **Geofences:** Geocercas (`/geofences`) – Funcional (crear, editar, eliminar).
- **Datos:** Subir Archivos (`/upload`), Ingesta Automática (`/ingestion`) – Funcional.
- **Operaciones:** Operaciones (`/operations`), Alertas (`/alerts`), Mantenimiento (`/maintenance`), Eventos (`/events`), Análisis de rutas (`/route-analysis`) – Todas funcionales.
- **Reportes:** Reportes (`/reports`), Analytics (`/analytics`) – Ambas funcionales (Analytics con datos reales de tendencias).
- **Formación:** Visor, Casos, Comparador, Subida manual, Evaluación, Estudiantes, Visor operativo – Todas funcionales.
- **Sistema:** Administración (`/administration`), Config. Sistema (`/admin`), Observabilidad (`/observability`), Base de Conocimiento (`/knowledge-base`), Diagnósticos (`/diagnostics`), Estado del sistema (`/system-status`) – Todas funcionales.
- **Mi Cuenta:** Perfil (`/profile`) – Funcional.

---

## 4. Páginas con problemas o incompletas

**Actualización (febrero 2026):** Las siguientes funcionalidades fueron implementadas y pasan a estado **Funcional**: Base de Conocimiento (backend `/api/knowledge` + frontend), edición de geocercas (diálogo con GeofenceForm), Analytics (endpoint `/api/analytics/trends` con datos reales), Análisis de rutas (endpoint `/api/route-analysis/summary`), Settings (GET/PUT `/api/settings/preferences` con UserConfig).

### 4.1 Gestión de flota (`/gestion-flota`)

- **Problema:** Ruta legacy que usa `ManagementDashboard` (componente en `components/`). No forma parte del menú actual ADMIN/MANAGER.
- **Detalle:** Posible duplicidad o versión antigua de gestión de flota respecto a `/vehicles` y `/administration`.

---

## 5. Mejoras y funcionalidades recomendadas

### 5.1 Completar lo existente (prioridad alta)

**Implementado (febrero 2026):** Base de Conocimiento (P0), Geofences – Edición (P1), Analytics con datos reales (P1), Análisis de rutas con API (P2), Settings con persistencia en UserConfig (P2).

Otras mejoras pendientes de prioridad alta: ninguna de las listadas en la tabla anterior queda abierta.

### 5.2 Funcionalidades nuevas sugeridas (resumen desde ROADMAP)

- **Observabilidad y rendimiento (P0):** Métricas de sistema, latencia de endpoints, alertas de salud, dashboards de rendimiento (ver `docs/ROADMAP-FUNCIONALIDADES-FUTURAS.md`).
- **Notificaciones en tiempo real (P0):** Push/email para alertas críticas, centro de notificaciones en la UI.
- **Dashboard de tendencias (P0/P1):** Evolución temporal de KPIs, comparación de períodos, gráficas de tendencias.
- **Informes automáticos y reportes programados:** Ya existen referencias en el proyecto; revisar cobertura y visibilidad para MANAGER/ADMIN.

Para más detalle y priorización P0/P1/P2, ver [docs/ROADMAP-FUNCIONALIDADES-FUTURAS.md](ROADMAP-FUNCIONALIDADES-FUTURAS.md).

### 5.3 Resumen de priorización

- **P0 (hecho):** Base de Conocimiento (backend + CRUD). Pendiente si se desea: observabilidad/rendimiento como gate.
- **P1 (hecho):** Edición de geocercas; Analytics con datos reales. Pendientes: notificaciones; tendencias.
- **P2 (hecho):** Análisis de rutas con API; Settings persistido. Otras mejoras incrementales según ROADMAP.

---

## 6. Diagrama de referencia

```mermaid
flowchart TB
    subgraph roles [Roles]
        MANAGER[MANAGER]
        ADMIN[ADMIN]
    end

    subgraph manager_menu [Menú MANAGER]
        M1[Dashboard KPIs]
        M2[Puntos Negros]
        M3[Velocidad]
        M4[Sesiones]
        M5[Visor Formación]
        M6[Casos estudio]
        M7[Comparador]
        M8[Subida manual]
    end

    subgraph admin_extra [Menú ADMIN adicional]
        A1[Inicio Directorio]
        A2[Estados y Tiempos]
        A3[Visor Operativo]
        A4[Estabilidad]
        A5[Telemetría]
        A6[Vehículos]
        A7[IA]
        A8[Geofences]
        A9[Datos Upload Ingesta]
        A10[Operaciones Alertas Mantenimiento Eventos]
        A11[Reportes]
        A12[Analytics]
        A13[Sistema Admin Observabilidad KB Diagnósticos Estado]
    end

    subgraph estado [Estado]
        OK[Funcional]
        PARCIAL[Parcial]
        MOCK[Mock o No implementado]
    end

    MANAGER --> manager_menu
    ADMIN --> A1
    ADMIN --> M1
    ADMIN --> admin_extra

    M1 --> OK
    M2 --> OK
    M3 --> OK
    M4 --> OK
    M5 --> OK
    M6 --> OK
    M7 --> OK
    M8 --> OK
    A1 --> OK
    A8 --> OK
    A12 --> OK
    A13 --> OK
```

Leyenda: las páginas del menú MANAGER y ADMIN citadas en el diagrama están en estado **Funcional** (Geofences con edición, Analytics con datos reales, Base de Conocimiento operativa, Análisis de rutas con API, Settings con persistencia).

---

## Referencias

- **Rutas frontend:** [frontend/src/routes.tsx](../../frontend/src/routes.tsx)
- **Navegación y roles:** [frontend/src/components/Navigation.tsx](../../frontend/src/components/Navigation.tsx)
- **Documento complementado por este análisis:** [PAGINAS_REALMENTE_EN_USO.md](../PAGINAS_REALMENTE_EN_USO.md)
- **Roadmap de mejoras:** [ROADMAP-FUNCIONALIDADES-FUTURAS.md](../ROADMAP-FUNCIONALIDADES-FUTURAS.md)

**Última actualización:** 6 de febrero de 2026. Actualizado estado de Base de Conocimiento, Geofences, Analytics, Análisis de rutas y Settings a Funcional (implementaciones completadas).
