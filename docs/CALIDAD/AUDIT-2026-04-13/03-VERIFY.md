# S3 — Verify Report

**Fecha:** 2026-04-13  
**Agente:** S3 — Verify  
**Auditoría:** 2026-04-13

## Resumen Ejecutivo

| Estado | Count |
|--------|-------|
| CLOSED | 0 |
| STILL-OPEN | 5 |
| PARTIAL | 0 |

## Verificación Detallada

### M-001: Login no valida formato email/contraseña
- **Archivo:** `backend/src/controllers/auth.ts`
- **Estado:** STILL-OPEN
- **Evidencia:** Existe un esquema de validación zod (`loginSchema`) en líneas 18-21 que valida email y longitud mínima de contraseña, pero **no se usa** en el método `login` (líneas 30-68). El método toma `email` y `password` directamente del body sin validar.
- **Acción requerida:** Aplicar la validación del esquema antes de llamar al servicio auth.

### M-002: Script dev con API key hardcodeada
- **Archivo:** `backend/src/scripts/create-dev-organization.ts`
- **Estado:** STILL-OPEN
- **Evidencia:** Línea 15: `const DEV_ORG_API_KEY = 'dev-org-key';` hardcodeada. Línea 18: `const DEV_ADMIN_PASSWORD = process.env.DEV_ADMIN_PASSWORD ?? 'admin123';` con fallback hardcodeado.
- **Acción requerida:** Mover API key y contraseña a variables de entorno sin fallback hardcodeado.

### M-003: 15 servicios KPI consolidar a 1
- **Archivos:** Múltiples archivos relacionados con KPI dispersos en `backend/src/`
- **Estado:** STILL-OPEN
- **Evidencia:** Se encontraron 21 archivos relacionados con KPI (ver `glob` results). Incluyen: `kpiCalculator.ts`, `KPICacheService.ts`, `speedAnalyzer.ts`, `keyCalculator.ts`, múltiples scripts de auditoría, rutas (`kpis.ts`, `kpis-temp.ts`, `kpiRoutes.ts`, `kpiCalculation.ts`), y utilidades (`kpisTime.ts`). No hay un directorio centralizado `services/kpi/`.
- **Acción requerida:** Consolidar la lógica de KPI en un módulo centralizado y eliminar duplicación.

### M-004: Dashboard ejecutivo parcial (score 2/5)
- **Archivos:** `frontend/src/components/executive/ExecutiveDashboard.tsx` y widgets asociados
- **Estado:** STILL-OPEN
- **Evidencia:** El dashboard está estructurado con widgets (`CriticalAlertsWidget`, `FleetHealthWidget`, `AIPredictionsWidget`, `ROIWidget`). Sin embargo, `CriticalAlertsWidget` contiene una función `getMockAlerts()` (líneas 69-109) que devuelve datos de ejemplo hardcodeados. El widget intenta cargar datos reales de `/api/alerts/critical` pero tiene fallback a datos mock.
- **Acción requerida:** Implementar endpoints reales para todos los widgets y eliminar datos mock.

### M-005: Archivos training no se guardan en `uploads/training/`
- **Archivos:** `backend/src/controllers/training/uploadController.ts`, `backend/src/services/upload/UnifiedFileProcessorV2.ts`
- **Estado:** STILL-OPEN
- **Evidencia:** El controlador de upload usa `multer.memoryStorage()` (línea 81 de `training.ts`), lo que significa que los archivos se procesan en memoria y no se guardan en disco. El procesador `unifiedFileProcessorV2` no guarda archivos en `uploads/training/`.
- **Acción requerida:** Configurar multer para guardar archivos en `uploads/training/` o documentar que el diseño intencional es procesar en memoria.

## Recomendación Final

- [ ] Todos los MEDIUM cerrados → auditoría puede pasar a CLOSED
- [x] Algunos MEDIUM aún OPEN → requiere Sprint 1
- [ ] Críticos encontrados → escalar

**Todos los hallazgos MEDIUM siguen abiertos.** Se requiere un Sprint de remediación para cerrar estos hallazgos.

## Score Actualizado

| Área | Score anterior | Score verificado | Cambio |
|------|----------------|------------------|--------|
| Security | 8/10 | 7/10 | -1 (M-001, M-002) |
| Architecture | 7/10 | 6/10 | -1 (M-003) |
| Frontend | 6/10 | 6/10 | 0 (M-004) |
| Operations | 7/10 | 7/10 | 0 |
| **TOTAL** | **6.7/10** | **6.5/10** | **-0.2**