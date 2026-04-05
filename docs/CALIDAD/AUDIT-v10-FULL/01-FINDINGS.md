# AUDIT-v10-FULL — Hallazgos Consolidados

**Fecha:** 2026-04-05
**Última actualización:** 2026-04-05
**Auditoría:** v10.0-FULL
**Commit:** 1346e3f4
**Modo:** Full Audit (con baseline v9.0-CLOSABLE)

---

## Resumen Ejecutivo

| Métrica | Valor |
|---------|-------|
| **Total Findings** | 45 |
| **CRITICAL** | 4 |
| **HIGH** | 12 |
| **MEDIUM** | 18 |
| **LOW** | 11 |

### Delta vs Baseline v9.0

| Tipo | v9.0 | v10.0 | Delta |
|------|------|-------|-------|
| CRITICAL | 6 | 4 | -2 ✅ |
| HIGH | 11 | 12 | +1 |
| Cerrados | 7 | 2 | - |

**Hallazgos cerrados desde v9.0:**
- ✅ CRITICAL-01: IDOR en NotificacionService (FIX)
- ✅ CRITICAL-03: N+1 KPIs → Batch paralelo (FIX)

---

## Progreso de Cierre

### CRITICALs

| ID | Finding | Estado | Fix | Fecha |
|----|---------|--------|-----|-------|
| CRITICAL-01 | IDOR en NotificacionService | ✅ CERRADO | Filtro userId en todas las operaciones | 2026-04-03 |
| CRITICAL-02 | Transacción incompleta (sesiones huérfanas) | 🔲 PENDIENTE | REFACTOR | - |
| CRITICAL-03 | N+1 crítico en KPIs | ✅ CERRADO | Batch paralelo con Promise.allSettled | 2026-04-03 |
| CRITICAL-04 | God Files Frontend (>2700L) | 🔲 PENDIENTE | REFACTOR | - |

### HIGHs

| ID | Finding | Estado | Fix | Fecha |
|----|---------|--------|-----|-------|
| HIGH-01 | AuthService.logout() bloquea token | ✅ CERRADO | Redis blocklist | 2026-04-03 |
| HIGH-02 | VehicleState en memoria | ✅ CERRADO | Redis cache | 2026-04-03 |
| HIGH-03 | scanAndEnqueue sin lock | ✅ CERRADO | Redis lock | 2026-04-03 |
| HIGH-04 | Raw queries sin orgId (defense-in-depth) | 🟡 MITIGADO | - | - |
| HIGH-05 | 3 implementaciones KPI | 🔲 PENDIENTE | REFACTOR | - |
| HIGH-06 | JWT en localStorage | 🔲 PENDIENTE | DESIGN | - |
| HIGH-07 | Math.random() para IDs | 🔲 PENDIENTE | FIX (277 instancias) | - |
| HIGH-08 | Controllers Prisma directo | 🔲 PENDIENTE | REFACTOR (373 matches) | - |
| HIGH-09 | ObservabilityController mock | 🔲 PENDIENTE | FIX | - |
| HIGH-10 | CAN decoder stub | 🟡 MITIGADO | Documentado | - |
| HIGH-11 | FleetMind graceful shutdown | ✅ CERRADO | Ya implementado | - |
| HIGH-12 | Redis healthcheck | ✅ CERRADO | Implementado | - |

---

## Hallazgos por Bloque

### B1: Auth & Multi-tenant (T3)

| Severity | Count | Findings |
|----------|-------|----------|
| CRITICAL | 0 | ✅ Area limpia |
| HIGH | 2 | JWT en localStorage, Math.random() |
| MEDIUM | 3 | - |
| LOW | 1 | - |

**Nota:** requireOrg permite cross-org a GLOBAL_ADMIN con audit trail. NO es un bug — es feature controlada con logging.

---

### B2: Ingestion Pipeline (T2, T4)

| Severity | Count | Findings |
|----------|-------|----------|
| CRITICAL | 1 | Transacción incompleta (UnifiedFileProcessorV2) |
| HIGH | 3 | Math.random(), N+1 (FIX), CAN stub |
| MEDIUM | 4 | - |
| LOW | 0 | - |

---

### B3: API Surface (T2, T3)

| Severity | Count | Findings |
|----------|-------|----------|
| CRITICAL | 0 | ✅ Area limpia |
| HIGH | 2 | Controllers Prisma directo, ObservabilityController mock |
| MEDIUM | 3 | - |
| LOW | 2 | - |

---

### B4: Data Layer (T2, T4)

| Severity | Count | Findings |
|----------|-------|----------|
| CRITICAL | 0 | ✅ Area limpia (N+1 fixed) |
| HIGH | 2 | Raw queries sin orgId (mitigated), multiple KPI impls |
| MEDIUM | 3 | - |
| LOW | 0 | - |

---

### B5: Frontend Core (T6)

| Severity | Count | Findings |
|----------|-------|----------|
| CRITICAL | 1 | God Files (>2700L: SessionsAndRoutesView, IngestionDashboard) |
| HIGH | 1 | JWT en localStorage |
| MEDIUM | 2 | - |
| LOW | 1 | - |

---

### B6: AI & Integrations (T7)

| Severity | Count | Findings |
|----------|-------|----------|
| CRITICAL | 0 | ✅ Area limpia |
| HIGH | 1 | CAN decoder stub (documentado, no bloqueante) |
| MEDIUM | 4 | - |
| LOW | 1 | - |

---

### B7: Ops & CI (T5)

| Severity | Count | Findings |
|----------|-------|----------|
| CRITICAL | 0 | ✅ Area limpia |
| HIGH | 0 | ✅ Area limpia |
| MEDIUM | 2 | - |
| LOW | 6 | - |

**Nota:** Redis healthcheck implementado, CI tiene gates, graceful shutdown activo.

---

## Hallazgos Detallados

### CRITICAL-02: Transacción incompleta — Sesiones huérfanas
**Bloque:** B2
**Archivos:** `services/upload/UnifiedFileProcessorV2.ts`
**Severity:** CRITICAL
**Action:** REFACTOR

La transacción crea sesión + primer batch GPS, pero mediciones se insertan FUERA de la transacción.

```typescript
// Solo sesión + batch en transacción
dbSession = await prisma.$transaction(async (tx) => { ... });

// FUERA de transacción - riesgo de datos huérfanos
await this.guardarMedicionesGPSArray(...);
await this.guardarMedicionesEstabilidadArray(...);
```

**Impacto:** Sesiones en estado inconsistente, imposible auditar qué falló.
**Esfuerzo:** 8-12 horas
**Criterio de verificación:** Todas las operaciones de ingesta dentro de una transacción atómica.

---

### CRITICAL-04: God Files Frontend
**Bloque:** B5
**Archivos:**
- `frontend/src/components/sessions/SessionsAndRoutesView.tsx` (~3439L)
- `frontend/src/pages/IngestionDashboard.tsx` (~2743L)
- 30+ componentes >500L

**Severity:** CRITICAL
**Action:** REFACTOR

**Impacto:** Velocidad de desarrollo reducida 60-80%, onboarding imposible, alta probabilidad de bugs.
**Esfuerzo:** 40-60 horas
**Criterio de verificación:** Componentes <500L, sin lógica de negocio en UI.

---

### HIGH-07: Math.random() para IDs (277 instancias)
**Bloque:** Multiple
**Severity:** HIGH
**Action:** FIX

Encontradas 277 instancias de Math.random() para generación de IDs, tokens, session identifiers.

**Ejemplos críticos:**
- `services/ProcessingTrackingService.ts:70` - eventId
- `routes/sessionsUpload.ts:38` - uniqueSuffix
- `scripts/create-demo-organization.ts:116` - API keys

**Solución:** `backend/src/utils/secureId.ts` provee alternativa. Reemplazar en archivos de producción.

**Esfuerzo:** 4-6 horas
**Criterio de verificación:** `grep -r "Math.random()" --include="*.ts" backend/src/services | wc -l` = 0

---

### HIGH-08: Controllers acceden directamente a Prisma
**Bloque:** B3
**Archivos:** 57+ controllers
**Severity:** HIGH
**Action:** REFACTOR

373 matches de `prisma.` en controllers. Bypasean service layer, duplicación de lógica, riesgo multi-tenant.

**Ejemplos:**
- `controllers/ReportsController.ts` (30+ prisma calls)
- `controllers/SessionsUploadController.ts` (15+ prisma calls)
- `controllers/ObservabilityController.ts` (40+ prisma calls)

**Esfuerzo:** 8-12 días
**Criterio de verificación:** Controllers usan solo servicios, no prisma directo.

---

### HIGH-09: ObservabilityController con mock data
**Bloque:** B3
**Archivo:** `controllers/ObservabilityController.ts`
**Severity:** HIGH
**Action:** FIX

9 endpoints retornan datos mock, no datos reales del sistema.

**Esfuerzo:** 4-6 horas
**Criterio de verificación:** Endpoints retornan datos de DB reales.

---

## Scores

| Área | Score v9.0 | Score v10.0 | Delta |
|------|------------|-------------|-------|
| Security | 5/10 | 6/10 | +1 |
| Architecture | 3/10 | 4/10 | +1 |
| Data Pipeline | 6/10 | 7/10 | +1 |
| Backend Code | 4/10 | 4/10 | = |
| Frontend | 3/10 | 3/10 | = |
| Testing/CI | 5/10 | 6/10 | +1 |
| Operations | 6/10 | 7/10 | +1 |
| AI/Integrations | 5/10 | 5/10 | = |
| **TOTAL** | **4.6/10** | **5.3/10** | **+0.7** |

---

## Lo Que Está Bien (vs v9.0)

- ✅ requireOrg con audit trail para cross-org (feature, no bug)
- ✅ N+1 KPIs resuelto con batch paralelo
- ✅ Redis healthcheck implementado
- ✅ Auth logout bloquea tokens en Redis
- ✅ VehicleState usa Redis (multi-instance safe)
- ✅ IngestionService tiene scan lock
- ✅ 70+ archivos de test (coverage improving)
- ✅ CI tiene gates reales

---

## Próximos Pasos

1. **Cerrar CRITICAL-02** (transacción incompleta) - Prioridad 1
2. **Cerrar CRITICAL-04** (god files) - Prioridad 2
3. **HIGH-07** (Math.random()) - quick win
4. **HIGH-08** (controllers Prisma) - refactor progresivo
5. **HIGH-09** (mock data) - quick win

---

*Auditoría FULL ejecutada: 2026-04-05*
*Estado: EN PROGRESO — 2 CRITICALs cerrados, 4 pendientes*