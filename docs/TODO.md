# TODO — DobackSoft (StabilSafe V3)

**Última actualización:** 2026-03-07  
**Fuentes:** TODOS-PENDIENTES-DETALLE, fitness-report, PROYECTO-REVISION-100

---

## 1. [Media] Configuración de Observabilidad

- **Archivo:** `backend/src/controllers/ObservabilityController.ts` (líneas 1237-1239)
- **Método:** `updateObservabilitySettings()`
- **Descripción:** Implementar validación, persistencia y aplicación en tiempo real de la configuración de observabilidad.
- **Requisitos:**
  1. Crear modelo `ObservabilitySettings` en `prisma/schema.prisma`
  2. Implementar validación de configuración (niveles de log, retención, etc.)
  3. Guardar configuración en base de datos
  4. Actualizar configuración del logger sin reiniciar
- **Referencia:** [docs/TODOS-PENDIENTES-DETALLE.md](TODOS-PENDIENTES-DETALLE.md)

---

## 2. [Media] Programación de reportes en BullMQ

- **Archivo:** `backend/src/controllers/ReportsController.ts` (líneas 157, 365)
- **Métodos:** `scheduleReport()`, `cancelReport()`
- **Descripción:** Sustituir los TODOs por integración real con BullMQ para programar y cancelar reportes.
- **Requisitos:**
  1. Instalar `bullmq` e `ioredis`
  2. Configurar Redis (variable `REDIS_URL`)
  3. Crear cola de trabajos y worker
  4. Integrar en ReportsController
- **Referencia:** [docs/TODOS-PENDIENTES-DETALLE.md](TODOS-PENDIENTES-DETALLE.md)

---

## 3. [Alta] Queries sin organizationId

- **Área:** `backend/src/services/*.ts`
- **Descripción:** Revisar y corregir 5-8 queries que podrían no filtrar correctamente por `organizationId` (multi-tenant).
- **Requisitos:** Auditoría manual de servicios, añadir `organizationId` donde falte.
- **Referencia:** [docs/CALIDAD/fitness-report.md](CALIDAD/fitness-report.md) — SEC-001

---

## 4. [Media] CSRF Protection

- **Archivo:** `backend/src/middleware/csrf.ts`
- **Descripción:** Implementar y activar middleware de protección CSRF.
- **Estimación:** 2-3 días
- **Referencia:** [docs/CALIDAD/fitness-report.md](CALIDAD/fitness-report.md) — SEC-003

---

## 5. [Media] Lazy loading de rutas

- **Archivo:** `frontend/src/App.tsx` (o equivalente de rutas)
- **Descripción:** Aplicar `React.lazy()` a ~30% de rutas que aún no lo usan.
- **Objetivo:** 100% de rutas con lazy loading.
- **Referencia:** [docs/CALIDAD/fitness-report.md](CALIDAD/fitness-report.md) — PERF-003

---

## 6. [Media] Bundle size > 300 KB

- **Archivos:** `frontend/src/pages/Dashboard.tsx` y otras vistas pesadas
- **Descripción:** Implementar code splitting para reducir bundle size. Objetivo: < 300 KB por vista.
- **Referencia:** [docs/CALIDAD/fitness-report.md](CALIDAD/fitness-report.md) — PERF-001

---

## 7. [Baja] Query N+1 en KPICalculator

- **Archivo:** `backend/src/services/KPICalculator.ts`
- **Descripción:** Optimizar 2 loops con queries detectados usando `include` en Prisma.
- **Referencia:** [docs/CALIDAD/fitness-report.md](CALIDAD/fitness-report.md) — PERF-004

---

## 8. [Baja] Validación tipo sesión en comparadores ✅ COMPLETADO

- **Archivo:** `StabilityController.ts`, `FormacionReportService.ts` (no existe `ComparisonService.ts`)
- **Descripción:** Añadir validación de tipo de sesión para comparadores.
- **Implementado:** Validación en `compareSessions` (StabilityController) y `gatherReportData` (FormacionReportService) — las sesiones a comparar deben ser del mismo tipo (ROUTINE, TRAINING, etc.).
- **Referencia:** [docs/CALIDAD/fitness-report.md](CALIDAD/fitness-report.md) — DOM-002

---

## 9. [Media] Migrar rutas legacy a authenticate + requireOrg ✅ COMPLETADO

- **Área:** Rutas que usan solo `authenticate` sin `requireOrg`
- **Descripción:** Migrar rutas pendientes al patrón auth oficial (authenticate + requireOrg).
- **Implementado:** Añadido `requireOrg` a: telemetry, mapRoutes, radar, events, mantenimientos, pdfExport (reemplazando organizationMiddleware), wordExport.
- **Referencia:** [docs/00-GENERAL/PROYECTO-REVISION-100.md](00-GENERAL/PROYECTO-REVISION-100.md), [AGENTS.md](../AGENTS.md)

---

## 10. [Baja] Mejoras Simulador de incendio ✅ COMPLETADO

- **Archivo:** `frontend/src/pages/training/TrainingFireRescueSimulatorPage.tsx`
- **Descripción:** Mejoras opcionales: responsive en móvil, persistencia de progreso, accesibilidad (controles alternativos).
- **Implementado:** Persistencia en localStorage (presupuesto, vehículos, mejoras, vehículo activo); controles táctiles (Acelerar, Frenar, Izq, Der) para móvil/accesibilidad; `aria-label` y `role="application"` en el teatro de operaciones; overflow auto para scroll en móvil.

---

## Resumen

| # | Área      | Prioridad |
|---|-----------|-----------|
| 1 | Backend   | Media     |
| 2 | Backend   | Media     |
| 3 | Seguridad | Alta      |
| 4 | Seguridad | Media     |
| 5 | Performance | Media   |
| 6 | Performance | Media   |
| 7 | Performance | Baja    |
| 8 | Dominio   | Baja      |
| 9 | Auth      | Media     |
| 10 | Simulador | Baja      |
