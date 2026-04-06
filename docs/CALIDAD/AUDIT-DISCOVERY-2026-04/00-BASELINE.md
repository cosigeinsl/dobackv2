# AUDIT-DISCOVERY-2026-04 — Baseline

## Commit
```
afec40f60f949e891362adc8c55d65d35b03c06b
```

## Fecha
2026-04-06

## Scope
Auditoría completa (Discovery) — B1 a B7

## Stack Detectado

| Componente | Versión |
|------------|---------|
| Node.js | v25.8.1 |
| npm | 11.11.0 |
| Express | (desde package.json) |
| Prisma | (desde package.json) |
| PostgreSQL | (PostGIS + pgvector) |
| Redis | 6379 |
| JWT | HS256 |

## Arquitectura General

### Flujo de Datos
```
Archivo → IngestionService → UnifiedFileProcessorV2 → 
→ SessionDetector → TemporalCorrelator → SessionValidator → 
→ ProcessorDataPersistence → BD (Prisma) → 
→ API → Frontend
```

### Módulos Principales

| Módulo | Archivos Clave | Estado |
|--------|----------------|--------|
| Auth & Multi-tenant | auth.ts, requireOrg.ts | ✅ Implementado |
| Ingestion Pipeline | IngestionService.ts, UnifiedFileProcessorV2.ts | ✅ Implementado |
| Validación | ProcessorValidation.ts, SessionValidator.ts | ✅ Implementado |
| Procesamiento | ProcessingTrackingService.ts | ✅ Implementado |
| Auditoría | AuditService.ts | ✅ Básico |
| Tracking | FileWatcherService | ✅ Implementado |

## Rutas Principales

### Protegidas (authenticate + requireOrg)
- `/api/users`
- `/api/vehicles`
- `/api/sessions`
- `/api/events`
- `/api/telemetry`
- `/api/kpis`
- `/api/dashboard`

### Públicas
- `/api/auth/login`
- `/api/auth/register`
- `/api/auth/refresh-token`
- `/api/health`
- `/api/training/*`

## Modelos Prisma Relevantes

| Modelo | Uso |
|--------|-----|
| Session | Sesiones de vehículos |
| GpsMeasurement | Datos GPS |
| StabilityMeasurement | Datos de estabilidad |
| RotativoMeasurement | Datos rotativo |
| CanMeasurement | Datos CAN |
| DataQualityMetrics | Métricas de calidad |
| ArchivoSubido | Archivos subidos |
| AdvancedVehicleKPI | KPIs calculados |
| AuditLog | Auditoría |

## Hallazgos Iniciales (pendiente evaluación agentes)

### Áreas identificadas como potencialmente problemáticas

1. **Middleware duplicated** — 50+ middlewares en `/middleware/`, posible duplicación
2. **Multi-tenant isolation** — Verificar que TODAS las queries usen req.orgId
3. **Pipeline tracking** — ProcessingTrackingService existe pero ¿se usa consistentemente?
4. **Secrets management** — Algunos archivos usan process.env directamente
5. **Test coverage** — Verificar coverage real

## Risk Register
(Inicial — vacío, se completa tras evaluación de agentes)

## Estado
⚠️ EN PROGRESO — Esperando resultados de agentes T1-T7
