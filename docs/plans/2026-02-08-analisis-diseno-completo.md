# Análisis completo de diseño y rutas — Dashboard y Formación

**Fecha:** 2026-02-08  
**Objetivo:** Revisión end-to-end de rutas, sistema de diseño, consistencia visual y estado del repo tras las mejoras aplicadas.

---

## 1. Rutas y componentes (verificación en repo)

| Ruta | Componente real | Permiso / notas |
|------|------------------|-----------------|
| `/login` | `frontend/src/pages/Login.tsx` | Público |
| `/dashboard` | `UnifiedDashboard.tsx` → tab 0 → `KPIsTab` | `DASHBOARD_VIEW_MANAGER` |
| `/dashboard/puntos-negros` | `BlackSpotsTab.tsx` | `STABILITY_VIEW_BLACK_SPOTS` |
| `/dashboard/velocidad` | `SpeedAnalysisTab.tsx` | `STABILITY_VIEW_BLACK_SPOTS` |
| `/dashboard/sesiones` | `SessionsSimpleView.tsx` (vía UnifiedDashboard) | `SESSIONS_VIEW` |
| `/formacion/visor` | `VisorFormacionPage.tsx` → `SessionsAndRoutesView` | Menú Formación |
| `/formacion/casos` | `CasosEstudioPage.tsx` | `allowedRoles: [ADMIN]` en Navigation |
| `/formacion/comparador` | `ComparisonPage.tsx` | Menú Formación |
| `/formacion/subida-manual` | `SubidaManualPage.tsx` | Menú Formación |

Contenedor común de tabs: `TAB_PANEL_CONTAINER_CLASS = 'w-full min-h-0 bg-slate-50 p-0 m-0'` en `UnifiedDashboard.tsx`.

---

## 2. Sistema de diseño

- **Documento de referencia creado:** `frontend/.interface-design/system.md`
- **Base de superficie:** `#f8fafc` (slate-50) en todas las vistas revisadas.
- **Tarjetas:** borde `#f1f5f9` (slate-100), sombra `0 1px 3px rgba(0,0,0,0.06)`.
- **Cabeceras de bloque (panel):** fondo `#1e3a8a`, texto blanco, `uppercase tracking-wide` (PANEL_UI en `KPIsTab.tsx`).

---

## 3. Estado por página (tras análisis)

### Login (`Login.tsx`)
- Fondo: `#f8fafc`. ✅
- Paper del formulario: `elevation={0}`, `border: '1px solid #f1f5f9'`, `boxShadow: '0 1px 3px rgba(0,0,0,0.06)'`, `bgcolor: '#ffffff'`. ✅

### Panel de Control (KPIsTab)
- Contenedor: `bg-slate-50`, PANEL_UI con cardWrapper, barBorder, barShadow. ✅

### Puntos negros (`BlackSpotsTab.tsx`)
- Contenedor: `min-h-full bg-slate-50 p-6`. ✅
- Filtros y bloques: `rounded-lg border border-slate-100 bg-white` + sombra suave. ✅
- Ranking: ítems con `hover:-translate-y-0.5`. ✅
- Estado vacío (sin datos): card + icono + “Sin datos” + texto secundario. ✅

### Velocidad (`SpeedAnalysisTab.tsx`)
- Contenedor: `min-h-full bg-slate-50 p-6`. ✅
- Bloques mapa/estadísticas/ranking: mismo criterio de borde y sombra. ✅
- Estado vacío “Sin excesos de velocidad” y “Sin tramos críticos”: patrón unificado. ✅
- Ranking e ítems del modal de incidencias: `hover:-translate-y-0.5` + `duration-200`. ✅

### Sesiones (`SessionsSimpleView.tsx`)
- Contenedor: `min-h-full bg-slate-50 p-6`. ✅
- Barra “Sesiones del día”, mapa y ranking: bordes y sombras del sistema. ✅
- Estados vacíos (mapa, ranking, “Sin sesiones”): mismo patrón. ✅
- Ítems del ranking: `hover:-translate-y-0.5`. ✅

### Formación — Visor (`VisorFormacionPage.tsx`)
- Contenedor: `min-h-full w-full bg-slate-50 p-6 m-0`. ✅
- Contenido en `SessionsAndRoutesView`; bloque “Exportar Word” con estilo de panel (borde/sombra suave). ✅

### Formación — Casos (`CasosEstudioPage.tsx`)
- Base: `bgcolor: '#f8fafc'`. ✅
- Cuatro Papers de estadísticas: elevation 0, borde suave, colores semánticos suaves, hover con sombra + `translateY(-1px)`. ✅

### Formación — Comparador (`ComparisonPage.tsx`)
- Base: `bgcolor: '#f8fafc'`. ✅
- Selectores Sesión A y B: fondo blanco, `borderLeft` 4px (azul/verde), sombra suave. ✅

### Formación — Subida manual (`SubidaManualPage.tsx`)
- Base: `bgcolor: '#f8fafc'`. ✅
- Card principal y Papers de tipo de archivo (Estabilidad/GPS/Rotativo): `elevation={0}`, borde `1px solid` (sin archivo `#f1f5f9`, con archivo `${color}99`), `boxShadow: '0 1px 3px rgba(0,0,0,0.06)'`, hover `translateY(-1px)` y sombra un poco más marcada. ✅

---

## 4. API y configuración

- **Formación reports:** `FORMATION_REPORT_ENDPOINTS.GENERATE` en `frontend/src/config/api.ts`; `useFormacionReport.ts` lo usa. ✅ (Recomendación del plan ya aplicada.)
- Hotspots: URLs construidas con base de `API_CONFIG` en hooks; organizationId vía headers/query. ✅

---

## 5. Resumen de consistencia

| Área | Base | Tarjetas/bloques | Estados vacíos | Hover tarjetas |
|------|------|------------------|----------------|-----------------|
| Login | #f8fafc | Paper borde/sombra | N/A | N/A |
| Dashboard (todos los tabs) | bg-slate-50 | PANEL_UI / border-slate-100 + sombra | Unificado | KPICard, rankings |
| Formación (visor, casos, comparador, subida) | #f8fafc / bg-slate-50 | Mismo criterio | N/A donde aplica | Casos, Subida manual |

---

## 6. Próximos pasos sugeridos (opcionales)

- **DASH-PN-007 (plan 2026-02-08):** Añadir `sessionId` al payload de critical-points y botón “Abrir en visor” en Puntos Negros; documentado en `docs/plans/2026-02-08-dashboard-formacion-verificaciones-diseno.md`.
- Mantener nuevas pantallas alineadas con `frontend/.interface-design/system.md`.

---

*Análisis realizado contra el estado actual del código; system.md creado para anclar decisiones de diseño.*
