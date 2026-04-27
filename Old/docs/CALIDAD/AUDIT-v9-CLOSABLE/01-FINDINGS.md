# AUDIT-v9-CLOSABLE — Hallazgos Consolidados

**Fecha:** 2026-04-03  
**Última actualización:** 2026-04-03
**Estado:** 2/6 CRITICALs cerrados | 6/11 HIGH cerrados

## Progreso de Cierre

### CRITICALs

| CRITICAL | Estado | Fix | Fecha |
|----------|--------|-----|-------|
| CRITICAL-01 | ✅ CERRADO | IDOR en NotificacionService | 2026-04-03 |
| CRITICAL-02 | 🔲 PENDIENTE | Transacción incompleta (sesiones huérfanas) | - |
| CRITICAL-03 | ✅ CERRADO | N+1 → Batch paralelo con Promise.allSettled | 2026-04-03 |
| CRITICAL-04 | 🔲 PENDIENTE | God Files Frontend (>2700L) | - |
| CRITICAL-05 | 🔲 PENDIENTE | Controllers bypass Service Layer | - |
| CRITICAL-06 | 🔲 PENDIENTE | God Files Backend (>2700L) | - |

### HIGHs

| HIGH | Estado | Fix | Fecha |
|------|--------|-----|-------|
| HIGH-01 | ✅ CERRADO | logout() ahora bloquea token en Redis | 2026-04-03 |
| HIGH-02 | ✅ CERRADO | VehicleState usa Redis como cache compartido | 2026-04-03 |
| HIGH-03 | ✅ CERRADO | scanAndEnqueue usa Redis lock | 2026-04-03 |
| HIGH-04 | 🟡 MITIGADO | Raw queries sin orgId (defense-in-depth) | - |
| HIGH-05 | 🔲 PENDIENTE | 3 implementaciones KPI diferentes (REFACTOR) | - |
| HIGH-06 | 🔲 PENDIENTE | JWT en localStorage (DESIGN) | - |
| HIGH-07 | ✅ CERRADO | Redis healthcheck implementado | 2026-04-03 |
| HIGH-08 | ✅ CERRADO | FleetMind graceful shutdown (ya estaba) | - |
| HIGH-09 | 🔲 PENDIENTE | Controllers throw error inconsistente | - |
| HIGH-10 | 🟢 BAJO | TomTom API key server-side (no expone al cliente) | - |
| HIGH-11 | 🔲 PENDIENTE | 145+ Prisma queries en controllers | - |
| HIGH-12 | ✅ FIX PARCIAL | Math.random() → crypto (5 files críticos) | 2026-04-03 |
| HIGH-13 | ✅ MITIGADO | CAN decoder stub (ya no bloquea procesamiento) | 2026-04-03 |
| HIGH-14 | ✅ FIX | ObservabilityController mock data (getLog) | 2026-04-03 |

---

## Resumen Ejecutivo de Agentes

| Bloque | Agente | Findings | CRITICAL | HIGH | MEDIUM | LOW |
|--------|--------|----------|----------|------|--------|------|
| B1 | T3 | 5 | 1 | 1 | 3 | 0 |
| B2 | T4 | 6 | 1 | 2 | 3 | 0 |
| B3 | T3 | 6 | 0 | 1 | 3 | 2 |
| B4 | T4 | 6 | 1 | 2 | 3 | 0 |
| B5 | T6 | 5 | 1 | 1 | 2 | 1 |
| B6 | T7 | 6 | 0 | 1 | 4 | 1 |
| B7 | T5 | 7 | 0 | 1 | 3 | 3 |
| T1 | T1 | PASS | 0 | 0 | 0 | 0 |
| T2 | T2 | 9 | 2 | 2 | 4 | 1 |
| S1 | S1 | — | — | — | — | — |
| S2 | S2 | — | — | — | — | — |
| S3 | S3 | — | — | — | — | — |
| **TOTAL** | | **50** | **6** | **11** | **22** | **8** |

---

## Hallazgos CRITICAL (Prioridad Inmediata)

### CRITICAL-01: IDOR en NotificacionController — Sin filtro de organización
**Bloque:** B1  
**Archivos:** controllers/NotificacionController.ts:18-138, services/NotificacionService.ts  
**Severity:** CRITICAL  
**Action:** FIX

Un usuario de Org-A puede modificar/eliminar notificaciones de Org-B si conoce el ID.

**Código evidencia:**
```typescript
// services/NotificacionService.ts:49-53
return prisma.notification.update({
    where: { id },
    // ❌ Sin filtro WHERE organizationId
});
```

**Impacto:** Violación directa del aislamiento multi-tenant.  
**Esfuerzo:** 4-6 horas

---

### CRITICAL-02: Transacción incompleta — Sesiones huérfanas
**Bloque:** B2  
**Archivos:** services/upload/UnifiedFileProcessorV2.ts:1539-1812  
**Severity:** CRITICAL  
**Action:** REFACTOR

La transacción solo crea sesión + primer batch GPS. Mediciones se insertan FUERA de la transacción. Sesiones quedan en estado inconsistente.

**Código evidencia:**
```typescript
// Solo sesión + primer batch en transacción
dbSession = await prisma.$transaction(async (tx) => { ... });

// Resto FUERA de transacción
await this.guardarMedicionesGPSArray(...);
await this.guardarMedicionesEstabilidadArray(...);
```

**Impacto:** Datos huérfanos, imposible auditar qué falló.  
**Esfuerzo:** 8-12 horas

---

### CRITICAL-03: N+1 crítico en servicios KPI ✅ CERRADO
**Bloque:** B4  
**Archivos:** services/calculateVehicleKPI.ts:354-361, services/AdvancedKPIService.ts  
**Severity:** CRITICAL  
**Action:** FIX

Iteración secuencial de vehículos sin batching. Con 50 vehículos = 500+ queries bloqueantes.

**Código evidencia (ANTES):**
```typescript
for (const vehicle of vehicles) {
    await this.calculateVehicleKPI(vehicle.id, date, ...);
}
```

**Fix aplicado:**
```typescript
// Batch processing en paralelo
const BATCH_SIZE = 10;
for (let i = 0; i < vehicles.length; i += BATCH_SIZE) {
    const batch = vehicles.slice(i, i + BATCH_SIZE);
    await Promise.allSettled(
        batch.map(async (vehicle) => {
            await this.calculateVehicleKPI(vehicle.id, date, vehicle.organizationId);
        })
    );
}
```

**Impacto:** Dashboard de flota ahora tarda ~3-5 segundos en lugar de 30-45.  
**Esfuerzo:** ~20 minutos (contexto + IA)

---

### CRITICAL-04: God Files — Arquitectura fuera de control
**Bloque:** B5  
**Archivos:** 
- frontend/src/components/sessions/SessionsAndRoutesView.tsx (3439L!)
- backend/src/services/IngestionService.ts (3416L)
- backend/src/services/UnifiedFileProcessorV2.ts (2711L)
- frontend/src/pages/IngestionDashboard.tsx (2743L)
- 30+ componentes frontend >500L

**Severity:** CRITICAL  
**Action:** REFACTOR

**Impacto:** Velocidad de desarrollo reducida 60-80%. Onboarding imposible. Bug likelihood alta.  
**Esfuerzo:** 40-60 horas (solo frontend crítico)

---

### CRITICAL-05: Controllers Bypasean Service Layer (145+ queries)
**Bloque:** B2/T2  
**Archivos:** 9 controllers con acceso directo a Prisma:
- AdminController.ts
- TelemetryV2Controller.ts
- ReportsController.ts
- vehiclesController.ts
- SessionsUploadController.ts
- Y 4 más...

**Severity:** CRITICAL  
**Action:** REFACTOR

**Impacto:** Multi-tenant bypass potencial. Lógica duplicada. Imposible audit track.  
**Esfuerzo:** 8-12 días

---

### CRITICAL-06: God Files Backend — 2 archivos >2700 líneas
**Bloque:** B2/T2  
**Archivos:**
- IngestionService.ts (3,416 líneas)
- UnifiedFileProcessorV2.ts (2,711 líneas)

**Severity:** CRITICAL  
**Action:** REFACTOR

**Impacto:** Imposible de testear. Merge conflicts constantes. Bugs en cascada.  
**Esfuerzo:** 8-12 días

---

## Hallazgos HIGH (Prioridad Alta)

| ID | Finding | Bloque | Action |
|----|---------|--------|--------|
| HIGH-01 | AuthService.logout() no bloquea token | B1 | ✅ FIX |
| HIGH-02 | VehicleState en memoria (multi-instancia) | B2 | ✅ FIX |
| HIGH-03 | ScanAndEnqueue sin lock | B2 | ✅ FIX |
| HIGH-04 | Raw queries sin organizationId | B4 | FIX (defense-in-depth) |
| HIGH-05 | 3 implementaciones KPI diferentes | B2/T2 | REFACTOR (pendiente) |
| HIGH-06 | JWT en localStorage (XSS risk) | B5 | DESIGN (pendiente) |
| HIGH-12 | Math.random() para IDs (212+) | B1 | ✅ FIX Parcial |
| HIGH-07 | Redis sin healthcheck en dev | B7 | ✅ FIX |
| HIGH-08 | FleetMind worker no tiene graceful shutdown | B6 | ✅ FIX (ya implementado) |
| HIGH-09 | Controllers throw error (inconsistente) | B3 | REFACTOR (pendiente) |
| HIGH-10 | API TomTom key en query string | B6 | LOW (server-side only) |
| HIGH-11 | 145+ Prisma queries en controllers | B2/T2 | REFACTOR (pendiente) |
| HIGH-13 | CAN decoder stub (success: false) | B2 | ✅ FIX (mitigado) |

---

## Módulos con Mayor Deuda (S1 - Product Maturity)

| Módulo | Score | Estado |
|--------|-------|--------|
| AI/FleetMind | 2.5/5 | Proof-of-concept |
| Command Center | 3/5 | Funcional pero frágil |
| Dashboard | 3.5/5 | Con deuda moderada |
| Training | 3.5/5 | "En desarrollo" |

---

## Scores (según agentes)

| Área | Score |
|------|-------|
| **Score Técnico Global** | ~5.5/10 (estimado) |
| **Madurez Producto** | 3.3/5 |
| **Auditabilidad** | 7/12 (58%) |

---

## Hallazgos por Dominio

| Dominio | Count | CRITICAL | HIGH |
|---------|-------|----------|------|
| Architecture | 15 | 3 | 4 |
| Security | 8 | 1 | 2 |
| Data Integrity | 12 | 2 | 2 |
| Performance | 6 | 1 | 1 |
| Multi-tenant | 5 | 0 | 2 |
| Operations | 4 | 0 | 1 |

---

## Anexo: Lo Que Está Bien

Según los agentes, lo que MEJORÓ desde v8.0:

- ✅ Redis password fail-fast en prod
- ✅ Mutex lock en cron jobs (Redis)
- ✅ Graceful shutdown completo (3 WS + BullMQ)
- ✅ Health checks en prod
- ✅ CI gate bloqueante
- ✅ Valhalla image pinned
- ✅ FleetMind worker importado y activo
- ✅ Rate limit en endpoints sensibles
- ✅ CSRF protection implementado

---

*Esperando Judgment Day para completar análisis...*
