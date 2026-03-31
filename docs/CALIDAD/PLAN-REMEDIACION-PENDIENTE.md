# Plan de Remediación Pendiente — DobackSoft V3

> Generado: 2026-03-31 | Auditoría: `docs/CALIDAD/AUDITORIA-FORENSE-COMPLETA.md`
> Estado: 8/8 CRITICALs cerrados, 28+ findings cerrados, -24K dead code eliminado
> Score estimado: 3.2 → ~5.5/10

---

## Lo que YA se hizo (Sprints 1-3 parcial)

| Sprint | Commits | Findings cerrados |
|--------|---------|-------------------|
| Sprint 1 | `430595dd` | C1, C2, C3, C6, H12, M1 |
| Sprint 2 quick | `20a76941` | H1, H3, H4, H5, H6, H7, H10 |
| Sprint 2 heavy | `7db4a300` | C4, C7, C8 |
| Sprint 2 final | `a046c3b2` | C5 |
| Sprint 3 cleanup | `3f9567e7` | H15, H18, H19, M7 (4 dup indexes), M8 (dup folders) |

---

## Lo que QUEDA (ordenado por impacto)

### Prioridad 1 — Testing (32h) — Score: Testing 3→7/10

Sin tests, cualquier fix futuro puede romper algo. Esta es la inversión más rentable.

| # | Tarea | Horas | Archivo(s) clave | Notas |
|---|-------|-------|------------------|-------|
| T1 | Tests para IngestionService (H8) | 12h | `services/IngestionService.ts` (3394L) | Core pipeline. Happy path: scanAndEnqueue + processPendingJobs. Edge: archivos corruptos, permisos, org inválida. Mockear fs + prisma. |
| T2 | Tests para controllers críticos (H9 parcial) | 8h | `DashboardController`, `KpiController`, `PDFEngineController`, `IngestionController`, `OrganizationController` | Solo los 5 más críticos. Supertest + prisma mock. |
| T3 | Test de token revocation (C7 verify) | 2h | `TokenBlocklistService.ts`, `middleware/auth.ts` | Verificar que logout invalida tokens. Mock Redis. |
| T4 | Test de multi-tenant isolation E2E | 4h | `middleware/requireOrg.ts` | Crear 2 orgs en test, verificar que org A no ve datos de org B en sesiones, KPIs, vehículos. |
| T5 | Fix Playwright headless for CI | 2h | `frontend/playwright.config.ts` | Cambiar `headless: false` → `headless: !!process.env.CI` en el config principal. |
| T6 | Vitest coverage threshold 60→80% | 1h | `frontend/vitest.config.ts` | Subir threshold a 80%. |
| T7 | Habilitar guardrails como blocking en CI | 3h | `.github/workflows/guardrails.yml` | Quitar `continue-on-error: true` de los jobs que ya pasan. |

### Prioridad 2 — Consolidación de servicios (40h) — Score: Architecture 5→7/10

El codebase tiene ~15-20K líneas redundantes en 9 clusters de servicios duplicados. Esta es deuda técnica pura.

| # | Cluster | Archivos | Líneas estimadas | Acción |
|---|---------|----------|-----------------|--------|
| S1 | **KPI Calculators** (8 servicios) | `kpiCalculator`, `OperationalKeyCalculator`, `KPICalculationService`, `AdvancedKPICalculationService`, `calculateVehicleKPI`, `kpiService`, `keyCalculatorBackup`, `AdvancedKPIService` | ~6,100L → ~1,500L | Consolidar en `KPICalculationService` único. Eliminar `keyCalculatorBackup` (importado activamente). `CONSOLIDACION-SERVICIOS.md` ya documenta el plan. |
| S2 | **Event Detectors** (6 servicios) | `eventDetector` (deprecated), `eventDetectorV2` (deprecated), `EventDetectorWithGPS`, `EventService`, `EventoService` (stub), `GestorDeEventoService` | ~6,100L → ~2,000L | Mantener solo `EventDetectorWithGPS` + `EventService`. |
| S3 | **Alert Services** (6) | `AlertService`, `intelligentAlertsService`, `UnifiedAlertsService`, `alertEscalationService`, `performanceAlertService`, `pushNotificationService` | ~4,100L → ~1,500L | Unificar en `AlertService` + `AlertEscalationService`. |
| S4 | **Data Processors** (7) | `dataProcessor` (stub), `IndependentDataProcessor`, `SmartDataProcessor`, `OptimalDataProcessor`, `BulkProcessingService`, `UnifiedFileProcessor`, `UnifiedFileProcessorV2` | ~4,000L → ~1,500L | Solo mantener `UnifiedFileProcessorV2`. |
| S5 | **AI Services** (3) | `AIService` (1378L, no llama OpenAI), `AdvancedAIService` (833L, tampoco), `OpenAIResponsesService` | ~3,000L → ~800L | Eliminar `AIService` y `AdvancedAIService` — son rule engines, no AI. Renombrar si la UI los necesita. |
| S6 | **haversineDistance** (9 copias) | `geo.ts`, `kpisTime.ts`, `hotspots.ts`, `sessions.routes.ts`, `kpiCalculator.ts`, + 4 scripts | ~560L → ~10L | Centralizar en `utils/geo.ts`, importar en todos los demás. |

**Estrategia de ejecución**: Un cluster por sesión. Empezar por S6 (haversine, 30min) y S5 (AI services, 4h) que son los más seguros. S1 (KPIs) es el más grande y requiere verificación con datos reales.

### Prioridad 3 — TypeScript strict (16h) — Score: Code Quality +1

| # | Tarea | Horas | Notas |
|---|-------|-------|-------|
| TS1 | Habilitar `noImplicitAny` incremental | 8h | Usar `// @ts-expect-error` en los ~170 usos de `: any` existentes, luego habilitar la flag. Prevenir nuevos `any`. |
| TS2 | Habilitar `strict: true` completo | 8h | Después de TS1. Corregir errores restantes (null checks, etc). |

### Prioridad 4 — DevOps hardening (9h)

| # | Tarea | Horas | Notas |
|---|-------|-------|-------|
| D1 | Rotar POSTGRES_PASSWORD a GitHub secrets | 0.5h | `gh secret set POSTGRES_PASSWORD` + actualizar `deploy.yml` |
| D2 | Fix git identity (TU_NOMBRE) | 0.5h | `git config user.name "Antonio Hermoso"` + `git config user.email "..."` |
| D3 | Quitar `continue-on-error` de CI lint | 1h | `.github/workflows/ci.yml` — hacer lint blocking |
| D4 | Resolver 3 migration rollbacks en deploy | 2h | `deploy.yml` — las 3 `migrate resolve --rolled-back` indican drift de schema |
| D5 | Fix Prisma version mismatch (H11) | 1h | Alinear `@prisma/client` y `prisma` CLI a la misma versión major |
| D6 | Proteger rama main (branch protection) | 1h | Requerir PR + CI pass para merge a main |
| D7 | Prohibir commits desde root@VPS | 1h | Configurar pre-receive hook o GitHub branch protection |
| D8 | Fix `gpt-5` hardcoded (M15) | 2h | Reemplazar por variable de entorno `OPENAI_MODEL` en `OpenAIResponsesService.ts` |

### Prioridad 5 — Data integrity fixes (6h)

| # | Tarea | Horas | Notas |
|---|-------|-------|-------|
| DI1 | Flag GPS interpolated points (M4) | 2h | Agregar campo `isInterpolated` a `GpsMeasurement`, marcar puntos sintéticos |
| DI2 | Fix usciclo6-8 zeroed at write (M5) | 1h | `UnifiedFileProcessorV2.ts:2166-2168` — usar valores parseados en lugar de 0 |
| DI3 | Uncomment data cleanup cron (H17) | 1h | `cron/index.ts` — implementar el `deleteMany` para alertas resueltas >6 meses |
| DI4 | Fix dedupeKey nullable en stability_events | 2h | Hacer `dedupeKey` required o generar uno automático si ausente |

### Prioridad 6 — Frontend improvements (12h)

| # | Tarea | Horas | Notas |
|---|-------|-------|-------|
| F1 | Migrar fetch hooks a React Query | 8h | 35 hooks con `useEffect+fetch+useState` → `useQuery`/`useMutation` |
| F2 | Eliminar Formik, estandarizar react-hook-form (M9) | 2h | 4 archivos usan Formik (Register, IncidentForm, FormField, FormValidation) |
| F3 | Eliminar stabilityStore fetch hardcodeado | 1h | `store/stabilityStore.ts` — usar capa `api/stability.ts` |
| F4 | Unificar AuthContext + EnhancedAuthContext | 1h | 2 contextos de auth duplicados |

---

## Cronograma sugerido

| Semana | Foco | Items | Horas |
|--------|------|-------|-------|
| 1 | Testing core | T1, T3, T4 | 18h |
| 2 | Testing + DevOps | T2, T5, T6, T7, D1-D5 | 19h |
| 3 | Consolidación safe | S6, S5, S3 | 12h |
| 4 | Consolidación heavy | S1, S2 | 16h |
| 5 | TypeScript strict | TS1, TS2 | 16h |
| 6 | Data + Frontend | DI1-DI4, F1-F4, D6-D8 | 21h |

**Total restante: ~102 horas (~13 días developer, ~6 semanas a medio tiempo)**

---

## Métricas de éxito

| Métrica | Actual | Target |
|---------|--------|--------|
| Audit score | ~5.5/10 | 7.5/10 |
| CRITICALs abiertos | 0 | 0 |
| HIGHs abiertos | ~8 | 0 |
| Test coverage (backend) | ~15% | 60% |
| Test coverage (frontend) | ~5% | 40% |
| Dead code (líneas) | ~15K | <2K |
| `: any` count | ~170 | <20 |
| Service files | ~184 | ~80 |

---

## Cómo usar este plan

1. Cada sesión, elegí un bloque del cronograma
2. Abrí con "seguí con [T1]" o "consolidar S1"
3. Al cerrar cada item, marcalo como done
4. Re-auditar después de semana 4 para medir progreso real
