# Verificación del proyecto con Vercel React Best Practices

**Fecha:** 2025-02-08  
**Skill:** `vercel-react-best-practices`  
**Alcance:** Frontend React (Vite) – DobackSoft / StabilSafe V3

---

## Resumen ejecutivo

| Prioridad | Categoría              | Estado general | Acción recomendada |
|----------|------------------------|----------------|--------------------|
| 1 CRITICAL | Eliminating Waterfalls | ✅ Bien        | Mantener Promise.all donde aplique |
| 2 CRITICAL | Bundle Size            | ⚠️ Mejorable  | Imports directos MUI; diferir Chart.js en App |
| 3 HIGH     | Server-Side            | N/A            | Proyecto SPA (Vite), no RSC |
| 4 MEDIUM  | Client Data Fetching   | ✅ Bien        | React Query con dedup/cache |
| 5 MEDIUM  | Re-render Optimization | Sin auditar   | Revisar memo/useMemo en componentes pesados |
| 6 MEDIUM  | Rendering              | ⚠️ Menor       | 1 caso `count &&` en HeatmapView |
| 7 LOW     | JS Performance         | Sin auditar   | Opcional |
| 8 LOW     | Advanced Patterns      | Sin auditar   | Opcional |

---

## 1. Eliminating Waterfalls (CRITICAL) – ✅ Cumple

- **async-parallel:** En el proyecto se usa `Promise.all()` en múltiples sitios para operaciones independientes:
  - `useUnifiedDataLoader.ts`: clusters + ranking en paralelo (fallback puntos negros).
  - `useEmergencyDashboard.ts`, `MaintenanceManager.tsx`, `GestorEventos.tsx`, `Dashboard.tsx`, `SessionsSimpleView.tsx`, `OperationalKeysTab.tsx`, `AlertSystemManager.tsx`, `useDashboardParks.ts`, `useTelemetryDashboard.ts`, `ZonesManagement.tsx`, `VehiclesManagement.tsx`, etc.
- **async-suspense-boundaries:** Hay `Suspense` en `main.tsx` (i18n) y en rutas con `PageLoadingSpinner` como fallback para rutas lazy.

**Recomendación:** Mantener este patrón en cualquier nuevo código que haga varias peticiones independientes.

---

## 2. Bundle Size Optimization (CRITICAL) – ⚠️ Mejorable

### 2.1 Barrel imports (`bundle-barrel-imports`)

- **Problema:** Más de 170 archivos importan desde el barrel de MUI:
  - `from '@mui/material'`
  - `from '@mui/icons-material'`
- **Impacto:** En desarrollo, imports desde el barrel pueden ser hasta ~6x más lentos (especialmente icons). En producción el tree-shaking ayuda, pero el coste de análisis del barrel sigue existiendo.

**Recomendación (MUI):**

- Usar imports por ruta en lugar del barrel:
  - Correcto: `import Button from '@mui/material/Button';`
  - Evitar: `import { Button } from '@mui/material';`
- Opcional: regla ESLint `no-restricted-imports` para bloquear el barrel:
  ```json
  "no-restricted-imports": ["error", { "patterns": ["@mui/material", "@mui/icons-material"] }]
  ```

### 2.2 Carga de Chart.js en raíz (`bundle-defer-third-party`)

- **Problema:** En `App.tsx` se importan y registran al inicio:
  - `Chart` y `zoomPlugin` de `chart.js` / `chartjs-plugin-zoom`
- **Impacto:** Todo el código de Chart.js se carga antes de que el usuario abra una pantalla que use gráficos.

**Recomendación:**

- Registrar Chart.js y el plugin solo en el módulo/página que use gráficos (por ejemplo en el layout o página de Estabilidad/Telemetría), o usar `dynamic import` + `Chart.register(zoomPlugin)` cuando se monte el componente que usa el gráfico.
- Mantener el resto de la app libre de Chart hasta que sea necesario.

### 2.3 Dynamic imports / Lazy routes (`bundle-dynamic-imports`) – ✅ Bien

- En `routes.tsx` la mayoría de las páginas se cargan con `React.lazy()`:
  - GeofencesManager, UnifiedGeofences, AlertsManager, MaintenanceManager, RouteAnalysis, UnifiedDashboard, UnifiedEstabilidad, UnifiedTelemetria, UnifiedVehicles, UnifiedAI, UnifiedReports, UnifiedAdmin, UnifiedOperations, AdministrationPage, SystemDiagnostics, etc.
- Páginas con import estático (no lazy): Login, Register, ManagementDashboard, ObservabilityPage, SingleSessionUpload, Analytics, Events, KnowledgeBase, Perfil, Settings, UploadData, UploadPage, **AutomatedReportsPage**.
- Dentro de páginas: `UnifiedDashboard`, `UnifiedEstabilidad`, `UnifiedTelemetria`, `UnifiedOperations`, `DebugDailyAnalysis`, `StabilityComparison` usan `lazy()` para componentes pesados (tabs, mapas, gráficos).

**Recomendación:** Valorar convertir en lazy las páginas que hoy son import estático (por ejemplo AutomatedReportsPage, ObservabilityPage, Analytics, Events, etc.) si no son críticas para el primer paint.

### 2.4 Código condicional en `main.tsx` (`bundle-conditional`)

- **Problema:** Se ejecutan siempre al cargar la app:
  - `import './utils/createSuperAdmin';`
  - `import './utils/createTestOrganization';`
- **Impacto:** Si solo se usan en flujos de administración o desarrollo, aumentan el bundle inicial sin necesidad.

**Recomendación:** Cargar estos módulos solo cuando se entre en la ruta o rol que los use (dynamic import o lazy), o detrás de un feature flag.

### 2.5 Utilidad `bundleOptimizer.ts`

- Define `LAZY_COMPONENTS` que apuntan a rutas que **no existen** en el proyecto actual:
  - `../components/charts/ChartComponent`, `../components/charts/AdvancedChart`
  - `../components/reports/ReportGenerator`, `../components/reports/PDFViewer`
- No hay carpeta `components/charts/` ni `components/reports/` con esos nombres.
- **Recomendación:** O bien crear esos componentes y usarlos vía `loadComponentOnDemand`, o eliminar/ajustar las entradas en `LAZY_COMPONENTS` para que coincidan con componentes reales (por ejemplo componentes de `Dashboard`, `stability`, `export`, etc.) y así no dejar referencias rotas.

---

## 3. Client-Side Data Fetching – ✅ Cumple

- **client-swr-dedup:** Se usa **React Query** (`@tanstack/react-query`) con `QueryClient` en `main.tsx` y hooks como `useUnifiedDataLoader`, `useVehicles`, `useFilteredData`, `useNarratives`, `SessionsSimpleView`, `UnifiedAI`, etc. React Query proporciona dedup de peticiones y caché por queryKey, alineado con la buena práctica de no duplicar requests.

---

## 4. Rendering Performance – ⚠️ Un caso a corregir

### 4.1 Conditional rendering (`rendering-conditional-render`)

- **Regla:** Usar ternario explícito cuando la condición puede ser `0`, `NaN` u otro valor falsy que se renderice como texto.
- **Problema encontrado:** En `frontend/src/components/kpi/HeatmapView.tsx` (aprox. línea 32):
  - `{point.count && <p>Eventos: {point.count}</p>}`
  - Si `point.count === 0`, se renderiza el número `0` en pantalla.

**Recomendación:**

- Sustituir por: `{point.count > 0 ? <p>Eventos: {point.count}</p> : null}` (o equivalente que no renderice 0).

Otros usos de `&&` revisados (p. ej. `value === index && <Box>`, o condiciones sobre `loading`, `subtitle`, `description`) son seguros porque no son numéricos que se pinten como texto.

---

## 5. Tipos (barrel `types`)

- Hay imports desde el barrel `types` o `@/types` en varios archivos (stores, services, componentes). En TypeScript los tipos se eliminan en compilación, por lo que el impacto en bundle es nulo; el único coste puede ser tiempo de compilación/IDE. Opcional: importar desde `types/xxx` para mantener claridad y posiblemente mejorar tiempos en proyectos muy grandes.

---

## 6. Duplicación de providers

- En `main.tsx` se monta `AuthProvider` (junto con FiltersProvider, ThemeModeProvider) y dentro se renderiza `<App />`.
- En `App.tsx` se vuelve a montar `AuthProvider` (junto con PDFExportProvider, VehicleProvider, etc.).
- **Efecto:** El árbol real tiene dos `AuthProvider` anidados. Funcionalmente puede ser redundante o confuso. Recomendación: un único árbol de providers; por ejemplo, dejar un solo `AuthProvider` en `main.tsx` o en `App.tsx` y no duplicarlo.

---

## 7. Checklist de acciones recomendadas

| # | Acción | Prioridad | Estado |
|---|--------|-----------|--------|
| 1 | Sustituir `point.count &&` por ternario en HeatmapView | Media | ✅ Hecho |
| 2 | Mover registro de Chart.js/zoomPlugin fuera de `App.tsx` | Alta | ✅ Hecho (solo se cargan en StabilityChart/TelemetryChart) |
| 3 | Introducir imports directos de MUI (`@mui/material/Button`, etc.) y opcionalmente ESLint | Alta | ✅ Hecho |
| 4 | Convertir a lazy las páginas con import estático que no sean críticas (AutomatedReportsPage, etc.) | Media | ✅ Hecho |
| 5 | Cargar createSuperAdmin y createTestOrganization solo en DEV y de forma asíncrona | Baja | ✅ Hecho |
| 6 | Unificar AuthProvider (un solo lugar en el árbol) | Baja | ✅ Hecho (solo en main.tsx) |
| 7 | Ajustar o usar `LAZY_COMPONENTS` en bundleOptimizer.ts (rutas existentes o eliminar referencias a charts/reports inexistentes) | Baja | ✅ Hecho |

---

## 8. Migración MUI path imports – ✅ Completada

- **Regla ESLint:** En `frontend/.eslintrc.cjs` está activa `no-restricted-imports` (warn) para `@mui/material` e `@mui/icons-material`. Los imports usan path (ej. `import Box from '@mui/material/Box'`).
- **Archivos migrados:** Todos los archivos del frontend que usaban barrel de MUI (components, pages, contexts) han sido migrados a path imports.
- **Resto:** 0 archivos con barrel de `@mui/material` o `@mui/icons-material`.

## Referencia

- Skill: `vercel-react-best-practices` (Cursor).
- Categorías y reglas: ver `SKILL.md` y carpeta `rules/` de la skill.
- Guía MUI bundle: [Minimizing bundle size](https://mui.com/material-ui/guides/minimizing-bundle-size/).
