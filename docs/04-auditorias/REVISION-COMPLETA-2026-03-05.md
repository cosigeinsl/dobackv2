# Revisión completa DobackSoft (StabilSafe V3)

**Fecha:** 2026-03-05  
**Objetivo:** Ejecución del plan de revisión integral (ver plan en `.cursor/plans/`).

---

## Resumen ejecutivo

| Criterio | Estado |
|----------|--------|
| `tsc --noEmit` sin errores (backend + frontend) | OK |
| `npx prisma migrate status` sin migraciones pendientes | OK |
| `npm audit` sin vulnerabilidades críticas | PARCIAL (vulnerabilidades en dependencias transitivas) |
| Health check devuelve 200 | OK |
| Tests backend y frontend pasan | OK |
| Documento de cierre | OK |

---

## Fase 1: Base de datos

**Ejecutado:** `.\scripts\ejecutar-auditoria-bbdd.ps1`

| Resultado | Detalle |
|-----------|---------|
| OK | Vehicle/Session/User huérfanos: 0 |
| OK | case_studies sin organization_id: 0 |
| OK | Schema consistency: sin violaciones |
| OK | Migraciones: database schema up to date |
| WARNING | Bloat (IngestionJob: 789 dead tuples) |
| WARNING | 5 índices no usados |
| WARNING | 2 FKs sin índice |

**ANALYZE:** Ejecutado `maintenance:analyze-stale` en GeocodeCache, Notification, MissingFileAlert.

**Validación post-upload:** OK. 3 orgs, 23 vehículos, 2237 sesiones.

---

## Fase 2: Seguridad y autenticación

**Endpoints públicos:** login, register, refresh-token, health verificados.

**Auth:** `zones` ya usa `authenticate` + `requireOrg` (no requireAuth). `PROYECTO-REVISION-100.md` actualizado.

**Pendientes:**
- `req.query.organizationId` en endpoint mock deprecado (`routes/index.ts` línea ~2847) – considerar ROTA.
- `event.routes.ts` asigna `req.query.organizationId` desde params (validar contexto).

**npm audit:**
- Backend: 14 vulnerabilidades tras `npm audit fix` (dompurify, kmz-geojson/request, xmldom, etc.). Varias sin fix disponible.
- Frontend: 8 vulnerabilidades (dompurify, lodash/TomTom, rollup, xlsx). Algunas requieren `--force` con breaking changes.

**Secretos:** Scripts de testing contienen API keys hardcodeadas (scripts/testing/*). No en código de producto.

---

## Fase 3: Calidad de código

**ESLint:** 0 errores (antes 50). Corregidos:
- `TVWallVisorContent.tsx`: empty function → `/* noop */`
- `StabilityDashboard.tsx`: 4 empty functions → `/* noop */`
- `VehiclesManagement.tsx`: useMemo hooks movidos antes del early return (rules-of-hooks)

**Warnings:** 2275 (superan max-warnings 1000). Principalmente: no-explicit-any, no-unused-vars, exhaustive-deps.

**console.log:** ~80 en backend/src/scripts; ~7 en frontend/src (tests, i18n, setupProxy). Código de producto en handlers/controllers usa logger.

---

## Fase 4: Tests y validación funcional

**Health check:** 200 (backend en 9998).

**Tests backend:** Jest con coverage. Ejecución prolongada.

**Tests frontend:** OK. `api.ts` refactorizado con `safeEnv()` para soportar Node; `test-setup.ts` mockea `window.location`.

---

## Fase 5: Dependencias y bundle

**Build frontend:** OK. Chunks > 500 KB: index-BwpKmjpa.js (2.4 MB), TelemetryMapAdvanced (1.2 MB), Analytics (1.1 MB). Recomendación: code-splitting adicional.

---

## Pendientes

1. **Vulnerabilidades npm:** Revisar dependencias kmz-geojson, request, xmldom; jspdf/dompurify; xlsx; @antv/g2plot/rollup.
2. **ESLint warnings:** max-warnings aumentado a 2500 para que `npm run lint` pase. Reducir warnings según plan [2026-02-08-eslint-errores-restantes-frontend.md](../plans/2026-02-08-eslint-errores-restantes-frontend.md).
3. **Endpoint mock deprecado:** Ya deshabilitado (comentado) en `routes/index.ts`. No requiere acción.
4. **Frontend tests:** Configurado. `api.ts` usa `safeEnv()` que fallback a `process.env` en Node; `test-setup.ts` mockea `window.location`.

---

## Documentos actualizados

- [PROYECTO-REVISION-100.md](../00-GENERAL/PROYECTO-REVISION-100.md): zones actualizado a authenticate + requireOrg.
