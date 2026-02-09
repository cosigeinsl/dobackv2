# Sistema de diseño — DobackSoft (StabilSafe V3)

**Última revisión:** 2026-02-08

Documento de referencia para mantener consistencia visual en Panel de Control, Formación y Login. Usar en nuevas pantallas y al tocar componentes existentes.

---

## 1. Tokens globales

| Token | Valor | Uso |
|-------|--------|-----|
| **Base / superficie** | `#f8fafc` (slate-50) | Fondo de página en todas las vistas |
| **Tarjeta borde** | `#f1f5f9` (slate-100) o `border-slate-100` | Bordes de cards y bloques |
| **Tarjeta sombra** | `0 1px 3px rgba(0,0,0,0.06)` | Sombra estándar de tarjetas |
| **Barra sombra** | `0 1px 2px rgba(0,0,0,0.04)` | Barras de filtros / contexto |
| **Cabecera de bloque** | Fondo `#1e3a8a`, texto blanco, `uppercase tracking-wide` | Títulos de sección tipo “KPIs”, “Filtros” |

---

## 2. PANEL_UI (Panel de Control)

Definido en `KPIsTab.tsx` y reutilizado conceptualmente en el resto de tabs:

- **headerBg:** `#1e3a8a`
- **headerText:** `text-white`
- **headerTitle:** `text-sm font-semibold uppercase tracking-wide text-white`
- **cardWrapper:** `rounded-lg overflow-hidden flex flex-col bg-white border border-slate-100 shadow-[0_1px_3px_rgba(0,0,0,0.06)]`
- **barBorder / barBg / barRadius / barShadow:** barra de contexto con borde ligero y sombra suave

Todas las pestañas del dashboard comparten el contenedor: `w-full min-h-0 bg-slate-50 p-0 m-0` (definido en `UnifiedDashboard.tsx` como `TAB_PANEL_CONTAINER_CLASS`).

---

## 3. Páginas alineadas

| Ruta | Archivo principal | Base | Tarjetas / bloques |
|------|-------------------|------|--------------------|
| `/login` | `Login.tsx` | `#f8fafc` | Paper: border `#f1f5f9`, boxShadow suave, bg blanco |
| `/dashboard` (tab 0) | `UnifiedDashboard` → `KPIsTab` | `bg-slate-50` | PANEL_UI |
| `/dashboard/puntos-negros` | `BlackSpotsTab.tsx` | `min-h-full bg-slate-50 p-6` | `border-slate-100`, `shadow-[0_1px_3px...]` |
| `/dashboard/velocidad` | `SpeedAnalysisTab.tsx` | `min-h-full bg-slate-50 p-6` | Idem |
| `/dashboard/sesiones` | `SessionsSimpleView.tsx` | `min-h-full bg-slate-50 p-6` | Idem |
| `/formacion/visor` | `VisorFormacionPage.tsx` | `min-h-full w-full bg-slate-50 p-6 m-0` | Contenido en `SessionsAndRoutesView` (bloques con borde/sombra suave) |
| `/formacion/casos` | `CasosEstudioPage.tsx` | `bgcolor: '#f8fafc'` | Papers estadísticas: elevation 0, borde suave, hover sutil |
| `/formacion/comparador` | `ComparisonPage.tsx` | `bgcolor: '#f8fafc'` | Selectores A/B: blanco, borderLeft 4px color, sombra suave |
| `/formacion/subida-manual` | `SubidaManualPage.tsx` | `bgcolor: '#f8fafc'` | Card principal + Papers tipo archivo: elevation 0, borde 1px, sombra suave |
| Modo mantenimiento | `MaintenanceModePage.tsx` | `#f8fafc` | Tarjeta única: cabecera #1e3a8a "Estado del sistema", cuerpo blanco, borde #f1f5f9, sombra 0 1px 3px; icono slate; botón con estados hover/focus/disabled |

---

## 4. Patrones reutilizables

### Estados vacíos
- Contenedor tipo card: `rounded-lg border border-slate-100 bg-white p-6 shadow-[0_1px_3px_rgba(0,0,0,0.06)]`
- Icono grande (ej. MapIcon) + título “Sin datos” / “Sin sesiones” / “No hay eventos” (font-semibold text-slate-700) + texto secundario (text-slate-500 text-xs)

### Tarjetas clicables (hover)
- Añadir: `hover:-translate-y-0.5` y opcionalmente `transition-all duration-200`
- Aplicado en: KPICard (cuando `onClick`), ítems ranking en SessionsSimpleView, BlackSpotsTab, SpeedAnalysisTab

### Comparador (selectores A/B)
- Fondo blanco, `borderLeft: '4px solid #2563eb'` (A) / `#10b981` (B), misma sombra suave que el sistema

---

## 5. Configuración y reglas

- **URLs:** Siempre `frontend/src/config/api.ts`; no hardcodear paths.
- **Logging:** `logger` de `utils/logger`; no `console.log`.
- **organizationId:** Incluir en requests y filtros según corresponda.

Este archivo debe actualizarse cuando se añadan nuevas páginas al flujo manager/dashboard/formación o se definan nuevos tokens compartidos.
