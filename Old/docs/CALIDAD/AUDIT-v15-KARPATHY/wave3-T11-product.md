# T11: Product Experience — v15-KARPATHY
**Agente:** T11 — Product Experience (Capa 4 Producto)
**Ciclo:** v15-KARPATHY
**Fecha:** 2026-04-17T02:49:17
**Scope:** B5 (Frontend Core) + Responsive / Admin Panel / Navigation / UX flows / MUI+Tailwind

---

## Contrato del agente — T11

**Objetivo:** Determinar si la app DobackSoft V3 es utilizable en los 3 viewports del cliente real (mobile 375px / laptop 1512px / desktop 1920px). ¿Hay layouts rotos, tablas sin scroll visible, modales fuera de pantalla, o flujos críticos bloqueados?

**Evidencia revisada:**
- Playwright ejecutado en `2026-04-17T02:49:17` con `npx playwright test --config=playwright.audit.config.ts`
- 3 viewports definidos en spec: mobile (375×812), laptop14 (1512×982), desktop (1920×1080)
- Screenshots generados en `tests/e2e/screenshots/` (login-mobile.png, login-laptop14.png, login-desktop.png)
- Screenshots de failures en `test-results/` (18 directorios de runs)
- Código: `frontend/src/pages/Login.tsx` (280 LOC)
- Código: `frontend/src/components/Navigation.tsx` (1,353 LOC) — full read
- Código: `frontend/src/components/sessions/EventsSummaryTab.tsx` líneas 340-360
- Código: `frontend/src/pages/UnifiedAdmin.tsx` líneas 315-370
- Código: `frontend/src/routes.tsx` líneas 604-612 (data-consistency guard)
- Código: `frontend/src/components/Header.tsx` (legacy, no usado)
- Static: grep de `overflow-x-auto`, hardcoded heights, `grid-cols-*`, `!important`, `truncate`, mock data
- T6 report (`wave2-T6-frontend.md`) — cross-refs absorbidos

**Preguntas que este agente responde:**
1. ¿Los 3 viewports tienen horizontal overflow en la login page?
2. ¿El flujo login → dashboard → data visible funciona en Playwright?
3. ¿T11-01 (EventsSummaryTab h-500 responsive), T11-06 (delete confirmation), T11-07 (/data-consistency role guard) siguen cerrados?
4. ¿Hay layouts rotos en componentes críticos verificables con análisis estático?
5. ¿El selector Playwright `input[type="email"]` encuentra el campo del formulario de login?
6. ¿Hay conflictos MUI + Tailwind con `!important` en producción?

**Criterios de cierre:**
- [x] Bloque "Contrato del agente" al inicio
- [x] Declaración explícita del modo Playwright (ejecutado, con timestamp y resultado)
- [x] Verificación de T11-01, T11-06, T11-07
- [x] Findings con 4 ejes
- [x] Inferencias marcadas con `INFERENCIA:`
- [x] Hallazgos fuera de scope derivados, no reportados como propios

**Lo que este agente NO responde:** Performance de carga, accesibilidad WCAG completa, animaciones, internacionalización avanzada, calidad de datos en dashboard (scope T10), seguridad de endpoints (scope T3).

---

## Modo de ejecución

**Playwright fue ejecutado en:** `2026-04-17T02:49:17`

**Comando:**
```
npx playwright test --config=playwright.audit.config.ts
```

**Resultado general:**
- 19 tests ejecutados
- 3 PASS (todos los tests de login page sin auth)
- 16 FAIL (todos los tests que requieren `login()` helper)

**Causa raíz del fallo masivo:** El helper `login()` usa el selector `input[type="email"], input[name="email"]`. El componente `Login.tsx` (el que sirve `/login`) usa MUI `TextField` sin `type="email"` explícito en el campo de correo — el input subyacente renderiza como `<input type="text">` (MUI TextField no pasa `type` al input nativo a menos que se especifique en `inputProps`). El selector falla con timeout en los 3 viewports.

**Resultado por viewport y test:**

| Test | mobile (375x812) | laptop14 (1512x982) | desktop (1920x1080) |
|------|-----------------|---------------------|---------------------|
| login page — no horizontal overflow | PASS | PASS | PASS |
| dashboard renders — no horizontal overflow | FAIL (auth) | FAIL (auth) | FAIL (auth) |
| navigation is usable | FAIL (auth) | FAIL (auth) | FAIL (auth) |
| admin page requires ADMIN role | — | FAIL (auth) | — |
| all admin tabs are clickable | — | FAIL (auth) | — |
| vehicle delete calls API | — | FAIL (auth) | — |
| admin menu has links to all critical pages | — | FAIL (auth) | — |
| dashboard shows real data | — | FAIL (auth) | — |
| snapshot: dashboard | — | FAIL (auth) | — |
| snapshot: vehicles | — | FAIL (auth) | — |
| snapshot: stability | — | FAIL (auth) | — |
| snapshot: admin | — | FAIL (auth) | — |
| snapshot: geofences | — | FAIL (auth) | — |

**Viewports testeados:** mobile 375×812, laptop14 1512×982, desktop 1920×1080

---

## Resultados Playwright — PASS (evidencia directa)

### Login page — 3 viewports: CLEAN

Los 3 screenshots de login (`tests/e2e/screenshots/login-{viewport}.png`) verificados visualmente:

- **Mobile (375×812):** formulario centrado, no hay overflow horizontal, campos visibles, botón "INICIAR SESIÓN" accesible. PASS.
- **Laptop14 (1512×982):** Card centrada con `max-width: sm`, espaciado correcto, no overflow. PASS.
- **Desktop (1920×1080):** Idéntico al laptop, Card centrada, no overflow. PASS.

El test `scrollWidth <= clientWidth + 5` pasa en los 3 viewports — la login page no tiene problemas responsive.

---

## FINDING-T11-01: Playwright `login()` helper — selector `input[type="email"]` no matchea el MUI TextField del login

**Severity:** HIGH
**Domain:** operations (testing)
**Action:** FIX
**Classification:** problema real
**Viewport affected:** ALL
**Files:** `tests/e2e/product-audit.spec.ts` (línea 30), `frontend/src/pages/Login.tsx` (líneas 200-222)
**Block:** B5 (Frontend Core)
**Mode:** Playwright (evidencia directa de 16 FAIL en 3 viewports)

### Qué está mal

El helper `login()` del spec usa el selector:
```ts
await page.fill('input[type="email"], input[name="email"]', ADMIN_EMAIL);
```

El `Login.tsx` que sirve `/login` usa MUI `TextField` para el campo de email:
```tsx
// Login.tsx:200-222
<TextField
    fullWidth
    label="Correo electrónico"
    autoComplete="off"
    value={loginData.email}
    onChange={handleEmailChange}
    // ... NO tiene type="email" ni inputProps={{ name: "email" }}
/>
```

MUI TextField sin `type` explícito renderiza `<input type="text">`. El selector `input[type="email"]` no encuentra el campo. El fallback `input[name="email"]` tampoco lo encuentra (no hay `name` ni en `inputProps`). Playwright espera 30 segundos y falla con timeout.

### Evidencia (screenshot + error)

```
Error: page.fill: Test timeout of 30000ms exceeded.
Call log:
  - waiting for locator('input[type="email"], input[name="email"]')

# test-results/product-audit-Responsive-m-ce987-without-horizontal-overflow/test-failed-1.png
# → Login page visible, email field visible, pero selector no lo encuentra
```

El screenshot `test-failed-1.png` muestra la login page renderizada correctamente (no hay layout issue), el campo tiene foco visual — confirma que el problema es el selector, no el rendering.

### Root cause

El `Login.tsx` canónico (servido en `/login`) usa MUI TextField. El spec fue escrito esperando `<input type="email">` estándar HTML. El spec no se actualizó cuando se migró al `Login.tsx` con MUI.

### Impacto de negocio

**16 de 19 tests de Playwright fallan** — toda la cobertura E2E post-login es BLIND. RISK-09 (0 E2E tests reales) sigue activo en la práctica: los tests existen pero no pueden ejecutarse sin credenciales configuradas. Ningún regresión en dashboard, admin, navigation, ni flujos de datos es detectada automáticamente.

### Solución propuesta

**Opción A (recomendada): Añadir `inputProps` al TextField:**
```tsx
// Login.tsx:200-222 — añadir inputProps
<TextField
    fullWidth
    label="Correo electrónico"
    inputProps={{ type: 'email', name: 'email' }}
    // ... resto igual
/>
```
Esto hace que el input nativo tenga `type="email"` y `name="email"` — el selector Playwright funciona sin cambios.

**Opción B: Añadir `data-testid` y actualizar el spec:**
```tsx
// Login.tsx
<TextField inputProps={{ 'data-testid': 'email-input' }} />
// spec
await page.fill('[data-testid="email-input"]', ADMIN_EMAIL);
```

**Para que el spec también pueda ejecutarse:** configurar `TEST_ADMIN_PASSWORD` como env var o en un `.env.test` local. El spec actual usa `ADMIN_PASSWORD = ''` cuando no está configurado — incluso con el selector corregido, la autenticación fallaría con password vacío.

### Criterio de verificación

```
npx playwright test --config=playwright.audit.config.ts
```
Retorna ≥ 15 PASS (los que requieren auth correcta con password configurado). El login page test sigue PASS en los 3 viewports.

### Esfuerzo estimado

1-2 horas. `Login.tsx` (1 change) + `playwright.audit.config.ts` / `.env.test` para configurar credenciales.

---

## Verificación v14 Closures

### T11-01 — EventsSummaryTab `h-500` responsive: CONFIRMED CLOSED

**Evidencia:**
```tsx
// EventsSummaryTab.tsx:343
className={`${isFullscreen ? 'fixed inset-0 z-[9999]' : 'h-[300px] lg:h-[500px]'} rounded-lg border border-slate-300 overflow-hidden`}
```

La altura hardcodeada `h-[500px]` fue reemplazada por `h-[300px] lg:h-[500px]`. En laptop 1366px (< lg breakpoint que suele ser 1024px en Tailwind), el mapa usa `h-[300px]`, luego crece a `h-[500px]` en viewports mayores. El mismo patrón se aplicó en `SpeedAnalysisTab.tsx:1252` y `BlackSpotsTab.tsx:1633`. **CERRADO.**

### T11-06 — Delete confirmation dialogs: CONFIRMED CLOSED

**Evidencia:**
```tsx
// UnifiedAdmin.tsx:315-327 — handleDeleteUser
if (!window.confirm('¿Seguro que querés eliminar este usuario? Esta acción no se puede deshacer.')) {
    return;
}

// UnifiedAdmin.tsx:358-369 — handleDeleteVehicle  
if (!window.confirm('¿Seguro que querés eliminar este vehículo? Esta acción no se puede deshacer.')) {
    return;
}
```

Ambas operaciones destructivas tienen confirmación antes de llamar a la API. **CERRADO.**

Nota: se usa `window.confirm()` nativo (navegador) en lugar de un Dialog MUI. Funcionalmente correcto — es método estándar de confirmación. La UX podría ser más consistente con el resto de la app (MUI Dialog), pero eso sería REFACTOR cosmético, no FIX urgente.

### T11-07 — `/data-consistency` role guard: CONFIRMED CLOSED

**Evidencia:**
```tsx
// routes.tsx:606-612
<Route path="/data-consistency" element={
    <ProtectedRoute allowedRoles={['ADMIN']}>
        <Suspense fallback={<PageLoadingSpinner />}>
            <DataConsistencyChecker />
        </Suspense>
    </ProtectedRoute>
} />
```

La ruta `/data-consistency` tiene `allowedRoles={['ADMIN']}`. Un MANAGER o VIEWER que intente acceder directamente a esa URL es redirigido por `ProtectedRoute` a `/dashboard`. **CERRADO.**

---

## Análisis Estático — Capa 4 (fallback parcial para lo que Playwright no ejecutó)

> Nota: todos los findings de esta sección son `INFERENCIA` por ser análisis estático. El runtime no fue observado directamente para estas páginas.

### B.1 Responsive — Hardcoded heights

**Resultado:** No hay `min-h-[6XX/7XX/8XX/9XX]px` ni `h-[6XX/7XX/8XX/9XX]px` con altura hardcodeada problemática en `frontend/src/`. El patrón `h-[300px] lg:h-[500px]` encontrado en EventsSummaryTab, SpeedAnalysisTab y BlackSpotsTab es el patrón responsivo correcto.

**0 nuevos findings en hardcoded heights.**

### B.2 Typography — Tamaño de fuente pequeño

El grep de `text-xs|font-size: [8-11]px` devuelve 30 archivos. `text-xs` en Tailwind 4 es `0.75rem` (12px) — el límite mínimo de legibilidad. Los archivos que usan `text-xs` son en su mayoría badges, labels secundarios e indicadores de estado — no texto principal de formularios ni tablas de datos críticos.

**0 findings de legibilidad CRITICAL.** El uso de `text-xs` en badges es `detalle cosmético`, fuera del scope según la regla crítica de T11 (reportar lo que ROMPE, no lo que "podría mejorarse").

### B.3 UI Library conflicts — MUI + Tailwind

No se encontró uso de `!important` en ningún archivo `.css`, `.scss`, `.tsx`, `.ts` del frontend (grep vacío).

Los archivos que usan `sx={}` de MUI: 50+ archivos. Los archivos que usan `overflow-x-auto` de Tailwind en components: 11 archivos (Table.tsx, Modal.tsx, ObservabilityPage.tsx, EstadosTiemposTab.tsx, NewExecutiveKPIDashboard.tsx, KPIDocumentationTab.tsx, ComparisonModal.tsx, TVWallOverlay.tsx, KPIsTab.tsx, GeofencesReportTab.tsx, ExecutiveDashboard/index.tsx).

El uso de `overflow-x-auto` en tablas de datos (NewExecutiveKPIDashboard, KPIsTab, GeofencesReportTab) es el patrón correcto para tablas anchas — el usuario puede scrollear horizontalmente para ver columnas ocultas. No hay evidencia de conflicto con `sx` de MUI que cause pérdida de padding o layout break.

**0 findings de conflicto MUI/Tailwind basados en evidencia directa.** (RISK-04 activo pero sin new finding.)

### B.4 Navigation completeness

**Evidencia directa del código de Navigation.tsx:**

La navegación tiene 3 modos:
1. **ADMIN:** `navCategories` (14 categorías con ~60+ ítems)
2. **MANAGER (CMA / Formación):** `dashboardTabs` (19 ítems, incluye formacion, estabilidad, telemetría)
3. **DEMO/Formación:** mismo `dashboardTabs`

Rutas críticas verificadas en `navCategories` ADMIN:
- `/dashboard` → sí (categoría 'panel')
- `/vehicles` → sí (categoría 'analisis')
- `/estabilidad` → NO está en categorías. La ruta usada es `/stability` (categoría 'analisis'). El spec busca `/estabilidad` en `admin menu` — INFERENCIA: si el link en el menú usa `/stability` pero el spec busca `/estabilidad`, el navigation test habría fallado también por este motivo (además del fallo de auth).
- `/admin` → sí (categoría 'sistema')
- `/admin/ingestion` → sí (categoría 'admin-ingestion')
- `/admin/mission-control` → NO encontrado en ninguna categoría de navCategories. El spec lo busca como critical path.

INFERENCIA: El path `/admin/mission-control` no aparece en `navCategories` de Navigation.tsx. Si el test de "admin menu has links to all critical pages" hubiera podido ejecutarse (sin el fallo de auth), habría reportado `MISSING in navigation: /admin/mission-control` para el ADMIN. El spec imprime `console.warn` en estos casos pero no falla el test (es informativo). No es un FAIL de Playwright.

Cross-ref: T9 (Functional Completeness) debe verificar si `/admin/mission-control` es una ruta activa o fue renombrada/consolidada.

### B.5 UX Flows — páginas críticas

| Página | Loading state | Error state | Empty state | Delete confirm |
|--------|--------------|-------------|-------------|----------------|
| `/dashboard` (UnifiedDashboard.tsx) | ✅ Skeleton via OptimizedLoadingSpinner | INFERENCIA: Suspense boundary | INFERENCIA: no verificado | N/A |
| `/vehicles` (UnifiedVehicles.tsx) | INFERENCIA: no verificado directamente | INFERENCIA | INFERENCIA | INFERENCIA |
| `/admin` (UnifiedAdmin.tsx) | ✅ `isLoading` state observable en código | ✅ `setError()` pattern | INFERENCIA | ✅ `window.confirm()` CERRADO |
| `/geofences` (GeofencesManager.tsx) | INFERENCIA | INFERENCIA | INFERENCIA | INFERENCIA |
| `/reports` | INFERENCIA | INFERENCIA | INFERENCIA | N/A |

`UnifiedDashboard.tsx` tiene `<Suspense fallback={<OptimizedLoadingSpinner variant="skeleton">}>` para cada tab — loading state correcto. `UnifiedAdmin.tsx` tiene pattern `error`/`success` state con `setError()`/`setSuccess()`.

**0 findings de UX flow** basados en evidencia directa. Las páginas marcadas INFERENCIA requieren verificación runtime.

### B.6 Accessibility quick-scan

Grep de `<img ` retorna 0 resultados — no hay `<img>` tags en el frontend (MUI usa SVG para iconos, Leaflet gestiona tiles internamente).

Grep de `<button[^>]*>\s*<(svg|Icon)` no es ejecutable directamente con las herramientas disponibles (los MUI IconButton usan JSX, no SVG inline estándar).

INFERENCIA: Los `IconButton` de MUI para notificaciones, perfil de usuario y menú móvil en Navigation.tsx usan MUI's Tooltip wrapper (visible en código: `<Tooltip>` importado y usado en líneas 400+). Los tooltips proveen context para screen readers. No se detectan icon-only buttons sin labeling.

**0 findings de accesibilidad básica con evidencia directa.**

---

## Header.tsx — Cross-ref T6 verificado

T6 reportó `Header.tsx:34` con `{t('ultimo_analisis_05032025')}` y `{t('doback003_sesion_2_activa')}` como datos hardcodeados.

**Verificación:** `Header.tsx` no tiene ningún `import` activo desde ningún componente de la app (grep de `import.*Header` en `frontend/src` retorna 0 coincidencias con `components/Header`). El componente es **dead code** — no se renderiza en producción. El issue de T6 es válido arquitecturalmente (debt) pero no impacta UX real.

**Cross-ref para T6:** Confirmar que `Header.tsx` puede eliminarse. Si se elimina, el issue de T6 sobre la fecha hardcodeada desaparece.

---

## Findings Summary — ordenados por severity

| ID | Título | Severity | Domain | Action | Classification | Viewport |
|----|--------|----------|--------|--------|----------------|---------|
| T11-01 | Playwright login() helper — selector type="email" no matchea MUI TextField | HIGH | operations (testing) | FIX | problema real | ALL |

**Closures verificados:**
- T11-01 (v14, EventsSummaryTab h-500 responsive) → **CONFIRMED CLOSED** — `h-[300px] lg:h-[500px]` aplicado
- T11-06 (v14, delete confirmation dialogs) → **CONFIRMED CLOSED** — `window.confirm()` en user y vehicle delete
- T11-07 (v14, /data-consistency role guard) → **CONFIRMED CLOSED** — `allowedRoles={['ADMIN']}` en route

**0 findings nuevos de layout / responsive / MUI+Tailwind / typography** basados en evidencia directa.

**Inferencias declaradas:**
- INFERENCIA: `/admin/mission-control` no aparece en `navCategories` de Navigation.tsx — Cross-ref T9
- INFERENCIA: Empty/error states en `/vehicles`, `/geofences`, `/reports` no verificados en runtime
- INFERENCIA: `window.confirm()` en deletes funciona pero no es consistente con el MUI Dialog del resto de la app

---

## RISK Register — Actualizaciones

| ID | Estado anterior | Cambio |
|----|----------------|--------|
| RISK-09 | Active — 0 real E2E tests | **AGRAVADO**: Los 16 tests que requieren auth siguen CIEGOS por el selector incorrecto del helper `login()`. El spec existe pero no ejecuta. La corrección de T11-01 (1-2 horas) es prerequisito para que RISK-09 pueda mitigarse. |

---

## Cross-refs para otros agentes

- **T6:** `Header.tsx` es dead code. Si se elimina, el issue de fechas hardcodeadas desaparece.
- **T9 (Functional Completeness):** Verificar si `/admin/mission-control` existe como ruta activa o fue consolidada — no aparece en la navegación de ADMIN.
- **T5 (Testing & CI):** El fix de T11-01 (`inputProps: { type: 'email', name: 'email' }` en Login.tsx + configuración de credenciales en `.env.test`) es el prerequisito para que RISK-09 baje de criticidad. Sin esto, el `product-audit.spec.ts` es structurally broken.

---

*T11 — Product Experience — v15-KARPATHY — 2026-04-17*
