# Plan: Corregir errores ESLint restantes en el frontend

**Objetivo:** Eliminar los ~248 errores de ESLint que siguen apareciendo en el frontend (solo errores, no warnings) para que `npm run lint` pueda pasar con `--max-warnings` o sin fallos por error.

**Fuente:** Salida de `npm run lint` en `frontend/` (lint-errors.txt). Solo se listan y planifican **errores**; los warnings (no-explicit-any, no-unused-vars, exhaustive-deps, etc.) quedan fuera de este plan.

---

## Resumen por tipo de error

| Regla | Cantidad aprox. | Acción |
|-------|-----------------|--------|
| `react-hooks/rules-of-hooks` | ~20 | Mover hooks antes de cualquier `return` |
| `@typescript-eslint/no-inferrable-types` | ~15 | Quitar anotaciones de tipo inferibles |
| `react/no-unescaped-entities` | ~18 | Escapar `"` con `&quot;` o usar `{'"'}` |
| `no-extra-boolean-cast` | 5 | Quitar `Boolean(...)` redundante |
| `@typescript-eslint/no-empty-function` | ~10 | Sustituir `() => {}` por `() => { /* noop */ }` o desactivar en tests |
| `react/jsx-no-comment-textnodes` | 2 | Comentarios en JSX dentro de `{/* */}` |
| `react/jsx-no-undef` | 1 | Importar o definir `LocalizationProvider` |
| `react/display-name` | 4 | Añadir `displayName` a componentes |
| `@typescript-eslint/ban-ts-comment` | 1 | Sustituir `@ts-ignore` por alternativa |
| `prefer-const` | 1 | Cambiar `let` a `const` |

---

## Fase 1: rules-of-hooks (prioridad alta)

Los hooks deben ejecutarse siempre en el mismo orden; no puede haber un `return` antes de ningún hook.

### 1.1 `frontend/src/components/Dashboard/EstadosYTiemposTab.tsx`
- **Líneas:** 382 (useCallback), 531 (useEffect).
- **Acción:** Localizar el early return que está antes de estos hooks. Mover la condición “no datos / loading” al final del componente: primero todos los hooks, luego un único `return` que decida entre “estado vacío” y contenido principal.

### 1.2 `frontend/src/components/StabilityEventDetailModal.tsx`
- **Línea:** 170 (useMemo).
- **Acción:** Mismo patrón: eliminar early return previo y hacer que el useMemo se ejecute siempre; la rama “sin datos” en el return final.

### 1.3 `frontend/src/components/VehicleInfoPanel.tsx`
- **Líneas:** 23 (useState), 26 (useGeocoding), 33 (useEffect).
- **Acción:** Quitar el early return que está antes de estos hooks; llamar siempre a useState, useGeocoding y useEffect; decidir en el return final qué renderizar.

### 1.4 `frontend/src/components/admin/AutomatedReportsManagement.tsx`
- **Líneas:** 96–110 (varios useState), 116 (useEffect).
- **Acción:** Eliminar el early return anterior a estos hooks; colocar todos los useState y el useEffect al inicio; un solo return con condicional al final.

---

## Fase 2: no-inferrable-types

Quitar anotaciones de tipo cuando el tipo se infiere del literal.

| Archivo | Línea(s) | Cambio |
|---------|----------|--------|
| `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx` | 130 | Quitar `: number` (o el tipo que sea) del literal. |
| `frontend/src/components/RealTimeData.tsx` | 77 | Parámetro con default string: quitar `: string`. |
| `frontend/src/components/RealTimeSensors.tsx` | 28, 35–39, 65 | Quitar anotaciones `: number` en parámetros con valor numérico. |
| `frontend/src/utils/formatters.ts` | 214, 227 | Quitar anotación numérica inferible. |
| `frontend/src/utils/stabilometre/BeepEngine.ts` | 28, 29, 31 | Quitar `: boolean` en variables inicializadas con `true`/`false`. |

---

## Fase 3: react/no-unescaped-entities

Sustituir comillas dobles `"` dentro de texto JSX por entidad o expresión.

| Archivo | Líneas | Acción |
|---------|--------|--------|
| `frontend/src/components/I18nTest.tsx` | 20–26 (varias columnas) | En cada string con `"`, usar `&quot;` o `{'"'}`. |
| `frontend/src/components/filters/GlobalFiltersBar.tsx` | 969 (2 errores), 1006 (2 errores) | Escapar las `"` en el texto de la línea 969 y 1006. |

---

## Fase 4: no-extra-boolean-cast

Eliminar llamadas redundantes a `Boolean(...)` cuando el valor ya es booleano o está en condición.

| Archivo | Líneas |
|---------|--------|
| `frontend/src/components/Navigation.tsx` | 831, 832, 834, 976, 978 |

Revisar cada línea: si es algo como `Boolean(x)` donde `x` ya es boolean, usar `x` directamente; si es en condición, simplificar.

---

## Fase 5: no-empty-function

Sustituir funciones vacías `() => {}` por implementación mínima o excepción en tests.

| Archivo | Líneas | Sugerencia |
|---------|--------|------------|
| `frontend/src/components/StabilityComparison.tsx` | 496, 497, 514, 515 | Añadir cuerpo `{ /* noop */ }` o, si son props de librería, usar `undefined` si la API lo permite. |
| `frontend/src/components/__tests__/TelemetryKPIGrid.test.tsx` | 166 | En test, `() => {}` o `jest.fn()`; si el linter lo marca, `() => { /* mock */ }` o desactivar regla en el bloque. |
| `frontend/src/components/debug/TimelineScrubber.tsx` | 266–271 | Callbacks vacíos: `() => { /* noop */ }` o asignar a variable con comentario eslint-disable-next-line para esa regla si son intencionales. |

---

## Fase 6: react/jsx-no-comment-textnodes y react/jsx-no-undef

### 6.1 `frontend/src/components/__tests__/TelemetryKPIGrid.test.tsx`
- **Líneas 22, 24:** `react/jsx-no-comment-textnodes` — Los comentarios en hijos del tag deben ir en `{/* comentario */}`.
- **Línea 23:** `react/jsx-no-undef` — `LocalizationProvider` no está definido. Importar desde `@mui/x-date-pickers` (o el paquete que use el proyecto) o desde el wrapper de fechas que corresponda.

---

## Fase 7: react/display-name

Asignar `displayName` a componentes que se usan en árboles de React DevTools o que ESLint marca.

| Archivo | Línea |
|---------|--------|
| `frontend/src/components/debug/RealtimeStats.tsx` | 34 |
| `frontend/src/components/debug/StabilometreHUD.tsx` | 39 |
| `frontend/src/components/debug/TimelineScrubber.tsx` | 87 |
| `frontend/src/components/debug/UpcomingEvents.tsx` | 43 |

En cada caso, el número de línea suele ser el del componente anónimo (p. ej. función sin nombre). Añadir después de la definición: `NombreComponente.displayName = 'NombreComponente';` o usar nombre de función en lugar de arrow anónima.

---

## Fase 8: Otros errores puntuales

### 8.1 `@typescript-eslint/ban-ts-comment`
- **Archivo:** `frontend/src/components/events/GestorEventos.tsx` — Línea 277.
- **Acción:** Sustituir `// @ts-ignore` por tipo correcto, `// @ts-expect-error` con comentario, o refactor para que no haga falta.

### 8.2 `prefer-const`
- **Archivo:** `frontend/src/components/debug/OperationalTimelinePlayer.tsx` — Línea 765.
- **Acción:** Cambiar `let nextIdx` a `const nextIdx` si no se reasigna.

---

## Orden de ejecución recomendado

1. **Fase 1** (rules-of-hooks): EstadosYTiemposTab, StabilityEventDetailModal, VehicleInfoPanel, AutomatedReportsManagement.
2. **Fase 2** (no-inferrable-types): KPIsTab, RealTimeData, RealTimeSensors, formatters, BeepEngine.
3. **Fase 3** (no-unescaped-entities): I18nTest, GlobalFiltersBar.
4. **Fase 4** (no-extra-boolean-cast): Navigation.
5. **Fase 5** (no-empty-function): StabilityComparison, TelemetryKPIGrid.test, TimelineScrubber.
6. **Fase 6** (jsx comment + undef): TelemetryKPIGrid.test.
7. **Fase 7** (display-name): RealtimeStats, StabilometreHUD, TimelineScrubber, UpcomingEvents.
8. **Fase 8** (ban-ts-comment, prefer-const): GestorEventos, OperationalTimelinePlayer.

Tras cada fase (o al final), ejecutar en `frontend/`:

```powershell
npm run lint
```

hasta que no queden errores. Opcional: usar `eslint --fix` para los que sean auto-fixable (p. ej. parte de no-inferrable-types y prefer-const).

---

## Notas

- **Warnings:** Este plan no incluye corrección de warnings (no-explicit-any, no-unused-vars, exhaustive-deps, no-non-null-assertion, etc.). Se pueden abordar en un plan aparte.
- **Un archivo por turno:** Según las reglas del proyecto, conviene hacer los cambios de un archivo en un solo diff cuando sea posible.
- **Tests:** En archivos de test, si alguna regla es molesta (p. ej. no-empty-function en mocks), se puede usar `// eslint-disable-next-line` para esa línea o bloque en lugar de cambiar la lógica del test.
