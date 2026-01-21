# 🏗️ Arquitectura de Páginas en Uso - DobackSoft

**Fecha:** 15 de Enero, 2026  
**Estado:** ✅ **DOCUMENTADO**

---

## 📊 ESTRUCTURA DE PÁGINAS PRINCIPALES

### 🏠 1. Panel de Control (UnifiedDashboard)

```
/dashboard
└── NewExecutiveKPIDashboard
    ├── Tab 0: Estados & Tiempos
    │   └── EstadosTiemposTab
    ├── Tab 1: Puntos Negros
    │   └── BlackSpotsTab
    ├── Tab 2: Velocidad
    │   └── SpeedAnalysisTab
    ├── Tab 3: Claves Operacionales
    │   └── OperationalKeysTab
    ├── Tab 4: Visor Operativo (Sesiones y Recorridos)
    │   └── SessionsAndRoutesView
    │       ├── DailyTimelineContainer
    │       ├── NarrativeViewer
    │       └── GlobalFiltersBar
    ├── Tab 5: Sistema de Alertas
    │   └── AlertSystemManager
    ├── Tab 6: Tracking de Procesamiento
    │   └── ProcessingTrackingDashboard
    ├── Tab 7: Reportes
    │   └── DashboardReportsTab
    └── Tab 8: Documentación KPIs
        └── KPIDocumentationTab
```

**Componentes clave:**
- `GlobalFiltersBar` - Filtros globales compartidos
- `useExecutiveDashboardData` - Hook para datos del dashboard
- `useKPIsData` - Hook unificado para KPIs
- `useBlackSpotsData` - Hook para puntos negros
- `useSpeedData` - Hook para velocidad
- `useSessionsData` - Hook para sesiones

---

### 🎓 2. Aplicación de Formación

```
/formacion
└── FormacionLayout
    ├── /formacion/visor
    │   └── VisorOperativoPage
    │       └── DualTimelineViewer
    ├── /formacion/comparador
    │   └── ComparisonPage
    │       ├── OperationalTimelinePlayer (A)
    │       ├── OperationalTimelinePlayer (B)
    │       └── SharedRouteMap
    ├── /formacion/estudiantes
    │   └── EstudiantesPage
    ├── /formacion/evaluaciones
    │   └── EvaluacionPage
    │       └── evaluationsService (API)
    ├── /formacion/casos
    │   └── CasosEstudioPage
    └── /formacion/subida
        └── SubidaManualPage
```

**Componentes clave:**
- `OperationalTimelinePlayer` - Visor operativo completo
- `StabilityHUD3D` - HUD 3D de estabilidad
- `DualTimelineViewer` - Timeline dual
- `SaveCaseStudyModal` - Guardar casos
- `EvaluateSessionModal` - Evaluar sesiones

---

## 🔄 FLUJO DE DATOS

### Panel de Control

```
GlobalFiltersBar
    ↓ (filtros)
useExecutiveDashboardData
    ↓
    ├── useKPIsData → /api/kpis/summary
    ├── useBlackSpotsData → /api/hotspots/critical-points
    ├── useSpeedData → /api/speed/violations
    └── useSessionsData → /api/telemetry-v2/sessions
        ↓
    Componentes de visualización
```

### Sesiones y Recorridos

```
SessionsAndRoutesView
    ↓
useSessionsData (paginación)
    ↓
    ├── Lista de sesiones
    ├── useSessionsTimeline → /api/sessions/timeline
    └── DailyTimelineContainer
        ↓
    OperationalTimelinePlayer (si se selecciona sesión)
```

### Formación

```
VisorOperativoPage
    ↓
useSessionsTimeline
    ↓
DualTimelineViewer
    ↓
OperationalTimelinePlayer
    ↓
    ├── Timeline
    ├── Mapa GPS
    ├── Métricas
    └── Narrativas IA
```

---

## 📁 ESTRUCTURA DE ARCHIVOS

### Panel de Control
```
frontend/src/
├── pages/
│   └── UnifiedDashboard.tsx
└── components/
    ├── kpi/
    │   ├── NewExecutiveKPIDashboard.tsx
    │   ├── KPICard.tsx
    │   ├── tabs/
    │   │   └── EstadosTiemposTab.tsx
    │   └── utils/
    │       └── kpiAnalysis.ts
    ├── stability/
    │   └── BlackSpotsTab.tsx
    ├── speed/
    │   └── SpeedAnalysisTab.tsx
    └── sessions/
        ├── SessionsAndRoutesView.tsx
        └── DailyTimelineContainer.tsx
```

### Formación
```
frontend/src/
├── components/
│   └── formacion/
│       ├── FormacionLayout.tsx
│       ├── SaveCaseStudyModal.tsx
│       ├── EvaluateSessionModal.tsx
│       └── SharedRouteMap.tsx
└── pages/
    └── formacion/
        ├── VisorOperativoPage.tsx
        ├── ComparisonPage.tsx
        ├── EstudiantesPage.tsx
        ├── EvaluacionPage.tsx
        ├── CasosEstudioPage.tsx
        └── SubidaManualPage.tsx
```

---

## 🔌 ENDPOINTS PRINCIPALES

### Panel de Control
- `GET /api/kpis/summary` - KPIs ejecutivos
- `GET /api/hotspots/critical-points` - Puntos negros
- `GET /api/hotspots/ranking` - Ranking de zonas
- `GET /api/speed/violations` - Violaciones de velocidad
- `GET /api/telemetry-v2/sessions` - Sesiones (paginado)

### Sesiones
- `GET /api/sessions/timeline` - Timeline operativo
- `GET /api/sessions/daily-summary` - Resumen diario

### Formación
- `GET /api/evaluations` - Lista de evaluaciones
- `POST /api/evaluations` - Crear evaluación
- `GET /api/students` - Lista de estudiantes
- `POST /api/case-studies` - Guardar caso de estudio

---

## ✅ VERIFICACIÓN

**Todas las páginas principales están:**
- ✅ Implementadas
- ✅ Conectadas con APIs
- ✅ Funcionales
- ✅ Documentadas

**Total de páginas en uso activo:** 10

---

**Última actualización:** 15 de Enero, 2026
