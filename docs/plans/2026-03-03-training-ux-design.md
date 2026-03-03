# Diseño UX Training — Evolución MUI + tokens

**Fecha:** 2026-03-03  
**Estado:** Validado  
**Enfoque:** Evolución incremental (MUI + tokens), sin nuevas dependencias.

---

## 1. Alcance y arquitectura

### 1.1 Objetivo
Mejorar densidad, espaciado y jerarquía visual del módulo Training para lograr calidad similar en móvil (390×844), tablet (768×1024) y desktop (1440×900).

### 1.2 Tokens unificados
- **Fusionar** `designTokens.ts` y `studentsListTokens.ts` en un único sistema.
- **Ubicación:** `frontend/src/pages/training/designTokens.ts`.
- Eliminar `studentsListTokens.ts` tras migrar referencias.

### 1.3 Breakpoints
| Token | Valor | Uso |
|-------|-------|-----|
| xs | 390px | Móvil |
| sm | 640px | Móvil grande |
| md | 768px | Tablet |
| lg | 1024px | Desktop pequeño |
| xl | 1440px | Desktop |

### 1.4 Restricciones
- Solo tokens y estilos; no tocar lógica ni API.
- Sin scroll horizontal.
- Touch targets mínimos 44×44px en móvil/tablet.

---

## 2. Densidad y espaciado

### 2.1 Touch targets
- Botones, chips, enlaces interactivos: **min-height 44px** en móvil/tablet.
- Ya aplicado en botones principales; extender a filtros y acciones secundarias.

### 2.2 Header principal
- **Actual:** 28px fijo (`.training-header-bar`).
- **Objetivo:** 40px.
- Cambio en `training-layout.css` y `TrainingHeader.tsx` (minHeight/height).

### 2.3 Barra de filtros
- **Actual:** 24px fijo (`.training-filters-bar`).
- **Objetivo:** 44px (touch-friendly).
- Inputs dentro: min-height 44px (no 20px).

### 2.4 Espaciado de cards y tablas
- Cards: padding según breakpoint (xs: 12px, md: 16px, xl: 24px).
- Tablas: filas min-height 44px en móvil/tablet; 36px en desktop.

### 2.5 Conflictos a corregir
- `training-layout.css` líneas 147–161: inputs en filtros con `min-height: 20px` → **44px**.
- PageHeader: botón "Volver" ya con minHeight 44; mantener.

---

## 3. Jerarquía visual

### 3.1 Tipografía
- **Fuente:** Plus Jakarta Sans (ya en designTokens).
- **Escala:**
  - h1: 1.5rem / 600 (títulos de página).
  - h2: 1.25rem / 600 (secciones).
  - h3: 1.125rem / 600 (subtítulos).
  - body: 0.9rem / 400.
  - caption: 0.8rem / 500.

### 3.2 Colores
- **Primario:** `#0d47a1` (mantener).
- **Fondo página:** `#faf9f8` (blanco roto).
- **Tablas:** 
  - Opción A (actual designTokens): header azul sólido `#0d47a1`, texto blanco.
  - Opción B (studentsListTokens): header blanco, borde azul, texto azul.
- **Decisión:** Unificar en **Opción A** (header azul sólido) para consistencia con resto del módulo.

### 3.3 Cards y Paper
- Borde: `1px solid rgba(0,0,0,0.06)`.
- Sombra: `0 4px 12px rgba(0,0,0,0.08)`.
- Sin border-radius (mantener 0).

### 3.4 Modales
- `maxHeight: 70vh` para evitar overflow en móvil.
- Scroll interno cuando el contenido exceda.

---

## 4. Refactor CSS (training-layout.css)

### 4.1 Cambios obligatorios
| Selector | Actual | Nuevo |
|----------|--------|-------|
| `.training-header-bar` | height: 28px | height: 40px, min-height: 40px |
| `.training-filters-bar` | height: 24px | height: 44px, min-height: 44px |
| `.training-filters-bar .MuiOutlinedInput-root` | min-height: 20px | min-height: 44px |
| `.training-filters-bar .MuiInputBase-root` | height: 20px | min-height: 44px |
| `.training-filters-bar .MuiFormControl-root` | min-height: 20px | min-height: 44px |
| `.training-page-header .MuiButton-root` | min-height: 24px | min-height: 44px |

### 4.2 Ajustes de altura en contenedores
- `.training-table-container`: `calc(100dvh - 84px)` (header 40 + filtros 44).
- `.training-table-container-with-page-header`: `calc(100dvh - 40px)`.
- `.training-table-container-with-action-bar`: `calc(100dvh - 68px)` (header 40 + barra 28).
- `.training-body-full`: `calc(100dvh - 40px)`.

### 4.3 Inputs en filtros
- Padding: `8px 12px` (no 2px 6px).
- Font-size: `0.875rem` (no 0.7rem).

---

## 5. Errores y pruebas

### 5.1 Verificaciones pre-implementación
- [ ] `designTokens.ts` incluye todos los valores de `studentsListTokens`.
- [ ] No hay referencias a `studentsListTokens` tras la fusión.

### 5.2 Verificaciones post-implementación
- [ ] Header 40px en móvil, tablet y desktop.
- [ ] Barra de filtros 44px; inputs tocables.
- [ ] Sin scroll horizontal en 390px.
- [ ] Modales con scroll interno cuando sea necesario.
- [ ] `tsc` sin errores en frontend.

### 5.3 Responsive
- Probar en viewports: 390×844, 768×1024, 1440×900.
- Touch targets visibles y utilizables en móvil.

---

## 6. Plan de implementación

### Fase 1 — Tokens
1. Añadir a `designTokens.ts`: breakpoints, `bgPage`, `headerBg`, `headerBorder`, `headerColor` (para compatibilidad durante migración).
2. Migrar `StudentsListPage` y cualquier otro uso de `studentsListTokens` a `designTokens`.
3. Eliminar `studentsListTokens.ts`.

### Fase 2 — CSS
1. Actualizar `training-layout.css` según sección 4.
2. Ajustar `TrainingHeader.tsx`: minHeight/height 40.

### Fase 3 — Componentes
1. Revisar PageHeader, filtros y tablas para usar tokens unificados.
2. Asegurar minHeight 44 en todos los controles interactivos de filtros.

### Fase 4 — Validación
1. Ejecutar checklist sección 5.
2. Prueba manual en los tres viewports.

---

## Referencias
- `frontend/src/pages/training/designTokens.ts`
- `frontend/src/pages/training/studentsListTokens.ts` (a eliminar)
- `frontend/src/styles/training-layout.css`
- `frontend/src/pages/training/layout/TrainingHeader.tsx`
- `frontend/src/pages/training/instructor/StudentsListPage.tsx`
