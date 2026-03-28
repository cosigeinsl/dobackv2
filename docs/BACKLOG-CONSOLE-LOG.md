# Backlog: Migrar console.log a logger en frontend

**Origen:** Auditoría laboratorio 2026-03-11
**Actualizado:** Auditoría 2026-03-28
**Prioridad:** ~~Alta~~ CERRADO
**Estado:** RESUELTO

---

## Estado actual (auditoría 2026-03-28)

La deuda fue liquidada. El frontend tiene un Logger utility bien integrado (20+ archivos lo usan).

Archivos con `console.*` restantes:
- `frontend/src/config/logger.ts` — 4 bindings internos del logger (correcto, es el logger mismo)
- `frontend/src/diagnosticar-grafica.js` — script de diagnóstico standalone (ELIMINADO del repo)

ESLint `no-console` configurado como `warn`. No hay deuda activa.

---

## Problema original (2026-03-11)

AGENTS.md declaraba: "Logging con `logger` (nunca `console.log` en código de producto)". La auditoría de marzo 2026-03-11 detectó **~170 archivos** en `frontend/src/` con `console.log`. Estado en ese momento: **ROTA**.

---

## Objetivo

Eliminar `console.log` del frontend y sustituir por el logger del proyecto (o crear uno si no existe en frontend).

---

## Plan de acción

### Fase 1: Prevención (inmediato)

1. Configurar ESLint `no-console` en frontend (ver [Paso 3]).
2. Añadir excepciones documentadas solo para: `setupProxy.js`, `test-setup.ts`, scripts de diagnóstico (ej. `diagnosticar-grafica.js`).

### Fase 2: Migración gradual

1. **Inventariar:** Ejecutar `grep -r "console.log" frontend/src/` y clasificar por módulo.
2. **Priorizar:** Empezar por componentes de producto (no tests, no scripts).
3. **Patrón:** Crear o usar logger en frontend. Si no existe, evaluar:
   - `frontend/src/utils/logger.ts` (wrapper que en prod no hace nada o envía a servicio)
   - O usar `import { logger } from '@shared/logger'` si hay packages compartidos.
4. **Migrar por PRs atómicos:** Un módulo o carpeta por PR.

### Fase 3: Verificación

1. Ejecutar `npm run lint` sin `--max-warnings` alto para console.
2. Añadir guardrail en pre-commit si existe.

---

## Archivos con más ocurrencias (muestra auditoría)

- `SessionsAndRoutesView.tsx` (62)
- `BlackSpotsTab.tsx` (32)
- `DailyOperativeReportTab.tsx` (27)
- `SessionsSimpleView.tsx` (21)
- `IngestionDashboard.tsx` (18)
- `RouteMapComponent.tsx` (16)
- `FiltersContext.tsx` (13)
- `DataConsistencyChecker.tsx` (12)
- `ComparisonPage.tsx` (13)

---

## Criterios de cierre

- [x] 0 `console.log` en `frontend/src/` (excluyendo setupProxy, test-setup, diagnosticar_*)
- [x] ESLint `no-console` activo (configurado como `warn`)
- [x] CLAUDE.md y BACKLOG actualizados — deuda liquidada
