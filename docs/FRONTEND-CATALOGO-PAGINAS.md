# FRONTEND DOBACKSOFT V3 — CATÁLOGO COMPLETO DE PÁGINAS

**Versión:** 10.0-FULL  
**Fecha:** 2026-04-05  
**Total páginas:** 94+ páginas/rutas

---

## 1. AUTH (Autenticación)

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/login` | Login | Autenticación principal |
| `/login-simple` | Login (simplificado) | Login alternativo |
| `/login-visor` | Login Visor | Login específico para visor operativo |
| `/register` | Register | Registro de usuarios |
| `/login-formacion` | Login Formación | Login público para módulo formación |

---

## 2. DASHBOARD PRINCIPAL

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/dashboard` | UnifiedDashboard | Dashboard principal unificado |
| `/dashboard/panel` | UnifiedDashboard | Panel de control |
| `/dashboard/estados-tiempos` | UnifiedDashboard | Estados y tiempos |
| `/dashboard/puntos-negros` | UnifiedDashboard | Puntos negros |
| `/dashboard/velocidad` | UnifiedDashboard | Análisis de velocidad |
| `/dashboard/sesiones` | UnifiedDashboard | Gestión de sesiones |
| `/dashboard/visor-operativo` | UnifiedDashboard | Visor operativo |
| `/dashboard/tendencias` | UnifiedDashboard | Tendencias |

---

## 3. ESTABILIDAD

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/stability` | UnifiedEstabilidad | Página principal de estabilidad |
| `/stability/analisis` | UnifiedEstabilidad | Análisis detallado |
| `/stability/comparacion` | UnifiedEstabilidad | Comparador de estabilidad |
| `/stability/mapa` | UnifiedEstabilidad | Mapa de eventos |
| `/stability/metricas` | UnifiedEstabilidad | Métricas de estabilidad |
| `/stability/graficas` | UnifiedEstabilidad | Gráficas de estabilidad |

---

## 4. TELEMÁTICA

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/telemetry` | UnifiedTelemetria | Página principal de telemática |
| `/telemetry/tiempo-real` | UnifiedTelemetria | Datos en tiempo real |
| `/telemetry/mapa` | UnifiedTelemetria | Mapa de vehículos |
| `/telemetry/comparador` | UnifiedTelemetria | Comparador de vehículos |
| `/telemetry/replay` | UnifiedTelemetria | Replay de sesiones |
| `/telemetry/metricas` | UnifiedTelemetria | Métricas de telemática |

---

## 5. VEHÍCULOS

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/vehicles` | UnifiedVehicles | Gestión de vehículos |

---

## 6. INTELIGENCIA ARTIFICIAL

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/ai` | UnifiedAI | Chat principal con IA |
| `/ai/explicaciones` | UnifiedAI | Explicaciones de IA |
| `/ai/chat` | UnifiedAI | Chat con FleetMind |
| `/ai/sugerencias` | UnifiedAI | Sugerencias de la IA |
| `/ai/analisis` | UnifiedAI | Análisis de IA |
| `/ai/diagnostico` | UnifiedAI | Diagnóstico de IA |

---

## 7. ADMINISTRACIÓN

| Ruta | Página | Descripción | Permiso |
|------|--------|-------------|---------|
| `/admin` | UnifiedAdmin | Panel de admin | ADMIN |
| `/admin/ingestion` | IngestionDashboard | Dashboard de ingesta | ADMIN |
| `/admin/test` | AdminTestPage | Página de tests | ADMIN |
| `/admin/ideas` | AdminIdeasPage | Ideas y roadmap | ADMIN |
| `/admin/operations` | AdminOperationsPanel | Operaciones | ADMIN |
| `/administration` | ManagerAdministration | Administración de flota | ADMIN |
| `/observability` | ObservabilityPage | Observabilidad | ADMIN |
| `/diagnostics` | SystemDiagnostics | Diagnósticos del sistema | ADMIN |
| `/knowledge-base` | KnowledgeBase | Base de conocimiento | ADMIN |

---

## 8. INGESTA Y UPLOAD

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/ingestion` | IngestionDashboardRefactored | Dashboard de ingesta |
| `/upload` | UploadPage | Página de subida |
| `/upload-session` | UploadData | Upload de sesiones |
| `/upload-single` | SingleSessionUpload | Upload de sesión única |
| `/data-consistency` | DataConsistencyChecker | Verificador de consistencia |

---

## 9. GEOFENCES

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/geofences` | GeofencesManager | Gestión de geofences |
| `/geofences-legacy` | GeofencesManager | Geofences (legacy) |

---

## 10. OPERACIONES

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/operations` | UnifiedOperations | Operaciones principales |
| `/operations/eventos` | UnifiedOperations | Gestión de eventos |
| `/operations/alertas` | UnifiedOperations | Alertas operacionales |
| `/operations/mantenimiento` | UnifiedOperations | Mantenimiento |
| `/operations/ingestion` | UnifiedOperations | Ingesta de operaciones |
| `/maintenance` | MaintenanceManager | Gestor de mantenimiento |

---

## 11. ALERTAS

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/alerts` | AlertsManager | Gestor de alertas |

---

## 12. REPORTES

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/reports` | ReportesUnificadosPage | Reportes principales |
| `/reports/generar` | ReportesUnificadosPage | Generar reporte |
| `/reports/automatico` | ReportesUnificadosPage | Reportes automáticos |
| `/reports/plantillas` | ReportesUnificadosPage | Plantillas de reportes |
| `/reports/historial` | ReportesUnificadosPage | Historial de reportes |
| `/analytics` | Analytics | Análisis y métricas |
| `/route-analysis` | RouteAnalysis | Análisis de rutas |

---

## 13. FORMACIÓN (Módulo Legacy)

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/formacion` | - | Wrapper de formación |
| `/formacion/visor` | VisorFormacionPage | Visor de formación |
| `/formacion/casos` | CasosEstudioPage | Casos de estudio |
| `/formacion/evaluacion` | EvaluacionPage | Evaluación |
| `/formacion/conductores` | ConductoresPage | Gestión de conductores |
| `/formacion/visor-operativo` | VisorOperativoPage | Visor operativo |
| `/formacion/comparador` | ComparisonPage | Comparador |
| `/formacion/subida-manual` | SubidaManualPage | Subida manual |

---

## 14. TRAINING (Nuevo Módulo)

| Ruta | Página | Descripción | Rol |
|------|--------|-------------|-----|
| `/training` | TrainingLayout | Layout principal | - |
| `/training/kiosk` | KioskPage | Kiosko de entrenamiento | Público |
| `/training/student` | StudentPage | Página de estudiante | ALUMNO |
| `/training/instructor/students` | StudentsListPage | Lista de estudiantes | INSTRUCTOR |
| `/training/instructor/students/:id` | StudentDetailPage | Detalle de estudiante | INSTRUCTOR |
| `/training/instructor/sessions/:id` | SessionDetailPage | Detalle de sesión | INSTRUCTOR |
| `/training/viewer/:sessionId` | TrainingViewerPage | Visor de sesión | INSTRUCTOR |

### Training Admin

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/training/admin` | - | Admin training |
| `/training/admin/routes` | AdminRoutesPage | Admin rutas |
| `/training/admin/rfid` | AdminRfidPage | Admin RFID |
| `/training/admin/kiosks` | AdminKiosksPage | Admin kioscos |
| `/training/admin/sessions/unassigned` | AdminUnassignedPage | Sesiones no asignadas |
| `/training/admin/subida-manual` | AdminUploadPage | Subida manual admin |
| `/training/admin/audit-log` | AuditLogPage | Log de auditoría |
| `/training/admin/exam-config` | AdminExamConfigPage | Configuración de exámenes |
| `/training/admin/users` | AdminUsersPage | Admin usuarios |
| `/training/admin/comparar` | AdminComparatorPage | Comparador admin |

---

## 15. COMMAND CENTER

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/command-center` | CommandCenterPage | Centro de comando |
| `/visor` | VisorPage | Visor operativo (sin layout) |

---

## 16. CONFIGURACIÓN Y PERFIL

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/settings` | Settings | Configuración |
| `/profile` | Perfil | Perfil de usuario |
| `/perfil` | Perfil | Perfil (alternativo) |
| `/notificaciones` | NotificacionesPage | Notificaciones |
| `/system-status` | SystemStatusPage | Estado del sistema |

---

## 17. OTRAS PÁGINAS

| Ruta | Página | Descripción |
|------|--------|-------------|
| `/inicio` | DirectoryPage | Página de inicio/directorio |
| `/gestion-flota` | ManagementDashboard | Gestión de flota |
| `/emergency-modules` | EmergencyModules | Módulos de emergencia |
| `/debug/daily` | DebugDailyAnalysis | Análisis diario (debug) |
| `/maintenance-mode` | MaintenanceModePage | Página de mantenimiento |

---

## 18. COMPONENTES DE LAYOUT

| Componente | Descripción |
|-----------|-------------|
| `MainLayout` | Layout principal con menú de navegación |
| `AuthLayout` | Layout de autenticación |
| `TrainingLayout` | Layout del módulo training |

---

## 19. CONTEXTOS (Estado Global)

| Contexto | Descripción |
|----------|-------------|
| `AuthContext` | Autenticación y usuario |
| `FiltersContext` | Filtros globales |
| `AppModeContext` | Modo de aplicación |
| `ThemeContext` | Tema de la aplicación |
| `VehicleContext` | Estado de vehículos |
| `NotificationContext` | Notificaciones |
| `TrainingAuthContext` | Auth de formación |

---

## 20. RESUMEN POR MÓDULO

| Módulo | Páginas | Estado |
|--------|---------|--------|
| Auth | 4 | ✅ Funcional |
| Dashboard | 8 | ✅ Funcional |
| Estabilidad | 6 | ✅ Funcional |
| Telemática | 6 | ✅ Funcional |
| Vehículos | 1 | ✅ Funcional |
| IA (FleetMind) | 6 | ✅ Funcional |
| Administración | 9 | ✅ Funcional |
| Ingesta/Upload | 5 | ✅ Funcional |
| Geofences | 2 | ✅ Funcional |
| Operaciones | 5 | ✅ Funcional |
| Alertas | 1 | ✅ Funcional |
| Reportes | 7 | ✅ Funcional |
| Formación (Legacy) | 7 | ✅ Funcional |
| Training (Nuevo) | 14 | ✅ Funcional |
| Command Center | 2 | ✅ Funcional |
| Config/Perfil | 5 | ✅ Funcional |
| Otras | 6 | ✅ Funcional |
| **TOTAL** | **~94** | ✅ |

---

## 21. STATE MANAGEMENT

| Tecnología | Uso |
|------------|-----|
| **Zustand** | Alert store, stability store, telemetry store, command center store |
| **React Query** | Datos del servidor (TanStack) |
| **Context** | Auth, filtros, theme, vehículos, notificaciones |

---

## 22. COMPONENTES UI PRINCIPALES

| Componente | Descripción |
|-----------|-------------|
| Navigation | Menú de navegación principal |
| MainLayout | Layout con sidebar y header |
| GlobalFiltersBar | Barra de filtros globales |
| SelectedFiltersBar | Filtros seleccionados |

---

*Documento generado: 2026-04-05*
*Total: 94+ páginas/rutas documentadas*