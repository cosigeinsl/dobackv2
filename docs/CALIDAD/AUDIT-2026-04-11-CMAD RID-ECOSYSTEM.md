# AUDITORÍA DOBACKSOFT — CMadrid + Ecosistema
## Fecha: 2026-04-11 | Estado: EN PROGRESO

---

## RESUMEN EJECUTIVO

| Componente | Estado | Score | Hallazgos |
|------------|--------|-------|-----------|
| **CMadrid (Org Principal)** | 🟡 Funcional con gaps | 4.8/10 | 8 activos |
| **DobackSoft Backend** | 🟢 Sólido | 6.5/10 | 12 activos |
| **DobackSoft Frontend** | 🟢 Operativo | 7/10 | 3 activos |
| **Pipeline/Ingesta** | 🟡 Parcial | 4/10 | 6 activos |
| **Infraestructura** | 🟢 Estable | 7/10 | 0 activos |

---

## 1. CMAD RID — ANÁLISIS DETALLADO

### 1.1 Flota de Vehículos

**Total:** 8 vehículos en CMadrid (orgId: `9d91c088-5941-40d7-8ff0-7bcd104fd563`)

| Vehículo | Identifier | Estado | Sesiones | Último Dato |
|----------|------------|--------|----------|-------------|
| DOBACK023 | 41.21 | ACTIVE | 56 | ✅ Activo |
| DOBACK024 | 11.11 | ACTIVE | 34 | ✅ Activo |
| DOBACK000 | Vehículo DOBACK000 | ACTIVE | 1 | ⚠️ Demo |
| DOBACK028 | 41.11 | ACTIVE | 0 | ❌ Sin datos |
| DOBACK026 | Vehículo DOBACK026 | ACTIVE | 0 | ❌ Sin datos |
| DOBACK025 | 11.21 | ACTIVE | 0 | ❌ Sin datos |
| DOBACK022 | 41.30 | ACTIVE | 0 | ❌ Sin datos |
| DOBACK027 | 11.30 | ACTIVE | 0 | ❌ Sin datos |

**Diagnóstico:** 6/8 vehículos sin subir datos → 75% de la flota offline.

### 1.2 Pipeline de Ingesta

**Estado verificado:**
- Valhalla: ✅ Activo (puerto 8002, recoverado hoy)
- Redis: ✅ Activo (puerto 6379, cola BullMQ vacía)
- DB: ✅ Estable (101 tablas, integridad referencial OK)

**Hallazgos del Pipeline:**

| # | Finding | Severity | Action |
|---|---------|----------|--------|
| P1 | 12/15 vehículos sin jobs de ingestas en cola | HIGH | INVESTIGATE |
| P2 | Última sesión procesada: 02 Oct 2025 (para vehículos inactivos) | MEDIUM | FIX |
| P3 | Sin jobs PENDING en cola Redis (cola vacía) | MEDIUM | FIX |
| P4 | FTP folder watcher no detecta archivos nuevos | HIGH | FIX |

### 1.3 Datos Procesados

**Sesiones por vehículo (CMadrid):**
- DOBACK023: 56 sesiones
- DOBACK024: 34 sesiones
- DOBACK000: 1 sesión (demo)
- Resto: 0 sesiones

**KPIs calculados:** Solo para vehículos con datos.

---

## 2. SEGURIDAD & MULTI-TENANT

### 2.1 Auth & Routes

**Endpoints analizados:** 103 archivos de rutas (~792 rutas)

| Categoría | Cantidad | Estado |
|-----------|----------|--------|
| Con `authenticate` middleware | 98 archivos | ✅ Protegido |
| Con `requireOrg` | ~40 rutas críticas | ✅ Aislamiento OK |
| Públicos permitidos (AGENTS.md) | 8 rutas | ✅ Documentado |

**Rutas públicas verificadas:**
- `POST /api/auth/login`
- `POST /api/auth/register`
- `POST /api/auth/refresh-token`
- `GET /health`
- `GET /api/health`
- `GET /api/training/health`
- `POST /api/training/auth/start`
- `POST /api/training/auth/rfid`
- `GET /api/system/maintenance-mode`

### 2.2 Multi-tenant Isolation

**Verificación de queries Prisma:**
- ✅ organizationId presente en modelos principales (Vehicle, Session, Geofence, Alert, etc.)
- ✅ Middleware requireOrg asigna req.orgId correctamente
- ✅ Controllers usan req.orgId para filtrado (no req.query.organizationId)

### 2.3 Hallazgos de Seguridad

| # | Finding | Severity | Domain | Action |
|---|---------|----------|--------|--------|
| S1 | 88 console.log en código (no scripts) | LOW | architecture | REFACTOR |
| S2 | 152 usages de `any` en scripts de auditoría | MEDIUM | architecture | FIX |
| S3 | 5 God files >2000 líneas (speedAnalyzer, PDFExport, FormacionReport, EventDetector, ReportsController) | MEDIUM | architecture | DESIGN |

---

## 3. PIPELINE & DATA INTEGRITY

### 3.1 Ingestion Flow

```
FTP Vehicle → /datos_doback/{vehicle}/ → FileWatcher → IngestionService
    → BullMQ Jobs → UnifiedFileProcessorV2 → Prisma DB
```

**Puntos de fallo identificados:**

1. **FileWatcher** - No está corriendo (no hay container systemd activo)
2. **BullMQ Jobs** - Cola vacía → no hay procesamiento automático
3. **UnifiedFileProcessorV2** - Requiere activación manual

### 3.2 Calidad de Datos

| Métrica | Valor | Estado |
|---------|-------|--------|
| GPS fix rate | 99.98% (88,122/88,142) | ✅ |
| Speed violations resueltas | 93% (Madrid) | ✅ |
| Session integrity | Sin corrupciones | ✅ |

---

## 4. ARQUITECTURA

### 4.1 Stack

| Componente | Versión | Estado |
|------------|---------|--------|
| Node.js | 20 | ✅ |
| Express | 4 | ✅ |
| TypeScript | 5.8 | ✅ |
| Prisma | 6 | ✅ |
| PostgreSQL | 17 + PostGIS | ✅ |
| Redis | 7 | ✅ |
| Valhalla | 3.5.1 | ✅ Recovered |

### 4.2 Codebase

| Métrica | Valor |
|---------|-------|
| Backend TS archivos | 872 |
| Frontend TSX/TS | 767 |
| Modelos Prisma | 92 |
| Controladores | 57+ |
| Servicios | 150+ |
| Rutas | 100+ |

---

## 5. SERVICIOS ACTIVOS

### 5.1 Docker Containers

| Servicio | Puerto | Estado |
|----------|--------|--------|
| dobacksoft-db-dev | 5434 | ✅ Up (healthy) |
| dobacksoft-redis-dev | 6379 | ✅ Up (healthy) |
| dobacksoft-valhalla-dev | 8002 | ✅ Up (recoverado) |
| Backend API | 9998 | ✅ Up (200 OK) |
| Frontend | 5174 | ✅ Up (200 OK) |
| cosigein-core-api | 8000 | ✅ Up (healthy) |
| cosigein-core-ui | 8501 | ✅ Up |

---

## 6. PRIORIDADES DE REMEDIACIÓN

### Inmediato (Sprint 1)

| # | Finding | Effort | Impacto |
|---|---------|--------|---------|
| 1 | Investigar por qué 6 vehículos no suben datos (FTP/SIM física) | 4h | Alto |
| 2 | Activar FileWatcher para auto-ingesta | 2h | Alto |
| 3 | Script de reprocesamiento para vehículos offline | 3h | Medio |

### Corto plazo (Sprint 2)

| # | Finding | Effort | Impacto |
|---|---------|--------|---------|
| 4 | God files decomposition (5 archivos >2000L) | 8-12 días | Medio |
| 5 | Consolidar 15 servicios KPI a 1 | 3-4 días | Medio |
| 6 | Completar dashboard ejecutivo | 2-3 días | Alto |

### Medio plazo

| # | Finding | Effort | Impacto |
|---|---------|--------|---------|
| 7 | Implementar WebSocket real-time | 15 días | Alto |
| 8 | Integración completa OSM (30 tiles) | 1 día | Medio |

---

## 7. SCORE CONSOLIDADO

```
Score = Σ (peso × score_área) / Σ pesos

Security          (peso 3)  → 6.5/10
Architecture      (peso 2)  → 4.2/10
Data Pipeline     (peso 2)  → 4.0/10
Backend Code      (peso 1)  → 5.5/10
Frontend          (peso 1)  → 7.0/10
Testing/CI        (peso 1)  → 5.0/10
Operations        (peso 1)  → 7.0/10
AI/Integrations   (peso 1)  → 5.5/10
─────────────────────────────────────
SCORE TÉCNICO     → 5.3/10
```

---

## 8. PRÓXIMOS PASOS

1. **Verificar físicamente** los 6 vehículos sin datos (SIM, FTP, conexión)
2. **Activar FileWatcher** o crear script de scan manual
3. **Revisar logs de FTP** en servidor producción
4. **Completar análisis** de la auditoría (B2-B7)

---

*Auditoría en progreso — Última actualización: 2026-04-11 05:30*