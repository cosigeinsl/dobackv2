# SSOT — Invariantes y contratos de dominio (DobackSoft V3)

**Versión:** 1.0  
**Estado:** fuente de verdad para reglas que el producto debe cumplir o explicitar como excepción documentada.  
**Relacionado:** [Pipeline y capas](../plans/2026-03-18-pipeline-capas-datos-dobacksoft.md), [Mapa de dominios](MAPA-DOMINIOS-OWNERSHIP-V3.md), [Matriz KPI](MATRIZ-KPI-CONSUMIDORES-V3.md).

---

## 1. Propósito

Este documento no describe **qué pantallas existen**, sino **qué debe cumplirse siempre** (o qué decisiones de negocio están pendientes de cerrar). Sirve para auditorías, onboarding y evitar divergencias entre módulos.

---

## 2. Multi-tenant

| ID | Invariante | Notas |
| -- | ---------- | ----- |
| MT-1 | Toda lectura/escritura de datos de negocio debe filtrar por la organización efectiva del request. | En HTTP: `req.orgId` tras `authenticate` + `requireOrg`. |
| MT-2 | Los handlers no deben usar `req.query.organizationId` ni `req.body.organizationId` para lógica de negocio. | Excepción única: middleware `requireOrg` (override ADMIN). |
| MT-3 | Consultas `$queryRaw` / `$executeRaw` que toquen tablas multi-tenant deben incluir filtro por `organizationId` (o subconsulta acotada a org). | Auditar periódicamente (workers incluidos). |

**Estado de cumplimiento:** asumido como objetivo; la verificación al 100% requiere auditoría de código (grep + revisión manual de rutas legacy).

---

## 3. Sesión (`Session`)

| ID | Invariante / pregunta abierta | Estado |
| -- | ----------------------------- | ------ |
| SE-1 | Una **sesión** es el contenedor temporal de un periodo de trabajo de un **vehículo** en una **organización**, con `startTime` / `endTime` y tipo. | Definición canónica en Prisma `Session`. |
| SE-2 | ¿Puede existir sesión **sin** GPS? | **Producto:** sí, según tipo de archivo y flujo; la calidad se refleja en `DataQualityMetrics` y estados de job. |
| SE-3 | ¿Puede existir sesión **sin** CAN? | **Producto:** sí; ingesta puede completar con GPS + estabilidad + rotativo; CAN opcional según flota. |
| SE-4 | ¿Puede existir sesión **sin** estabilidad? | Depende del tipo de sesión y archivos subidos; el procesador debe persistir qué capas faltan (metadatos / calidad). |
| SE-5 | Unicidad lógica: no duplicar la misma sesión “misma org + vehículo + ventana” sin criterio de deduplicación explícito. | Revisar reglas en `UnifiedFileProcessorV2` / detección de sesión. |

---

## 4. Jerarquía temporal y fuentes (GPS / CAN / estabilidad / rotativo)

| ID | Regla |
| -- | ----- |
| TM-1 | Cada medición lleva **timestamp**; la correlación temporal entre streams se hace en ventanas definidas en parsers / `TemporalCorrelator` (no asumir reloj perfectamente alineado). |
| TM-2 | **Fuente de verdad temporal** para “dónde estaba el vehículo” en mapa: **GPS normalizado** (`GpsMeasurement`), salvo map-matching explícito (Valhalla) que enriquece trayectoria. |
| TM-3 | **Estabilidad** y **rotativo** se interpretan en el marco temporal de sus propias series; eventos compuestos deben documentar qué stream disparó la detección. |
| TM-4 | **CAN** aporta estado vehículo (velocidad motor, ESP, etc.); no sustituye GPS para posición geográfica salvo integración explícita. |

**Acción pendiente:** si el negocio exige un orden estricto de precedencia en conflictos (ej. GPS vs CAN speed), documentarlo aquí en una tabla “conflicto → regla”.

---

## 5. Ficheros faltantes o incompletos

| ID | Invariante |
| -- | ---------- |
| FI-1 | Si faltan tipos de archivo esperados para un grupo vehículo+día, el job de ingesta puede quedar **PENDING** hasta completar el grupo (según `IngestionService`). |
| FI-2 | `MissingFileAlert` (y crons asociados) reflejan expectativas de cobertura diaria por vehículo. |
| FI-3 | El usuario debe ver en UI **estado claro** (error, bloqueo, calidad) alineado con API (`errorDetails`, `blockedReason` donde existan). |

---

## 6. Capas: fuente vs derivado vs snapshot

| Capa | Ejemplos | ¿Recomputable? |
| ---- | -------- | -------------- |
| Fuente (archivo) | Ficheros en disco, metadatos subida | No modificar en BD; nueva subida = nueva fuente. |
| Normalizado | `Session`, mediciones (`GpsMeasurement`, …) | Reprocesar puede **reemplazar** mediciones de esa sesión según script de regeneración. |
| Eventos | `stability_events`, eventos geocerca, etc. | **Recomputables** vía rutas de regeneración documentadas en pipeline. |
| KPI agregados | `AdvancedVehicleKPI`, `VehicleKPI`, `daily_kpi`, `ParkKPI` | **Recomputables**; riesgo de divergencia si distintos consumidores leen tablas distintas (ver matriz KPI). |
| Snapshot informe | PDF generado, filas en `InformeGenerado` | **Inmutable** salvo regeneración explícita del informe. |

| ID | Invariante |
| -- | ---------- |
| CD-1 | Tras **regeneración amplia**, las tablas derivadas afectadas deben quedar **consistentes** con la misma versión de reglas de cálculo ejecutada en el mismo `runRegeneration` (o documentar orden de scripts). |
| CD-2 | **Idempotencia:** repetir el mismo reprocesado con los mismos datos de entrada debe producir el mismo resultado lógico (salvo cambio de versión de algoritmo `calculationVersion` / lente). |

---

## 7. Ingesta (`IngestionJob`)

| ID | Invariante |
| -- | ---------- |
| IN-1 | Unicidad lógica de job por `(fileHash, organizationId)` (ver pipeline). |
| IN-2 | Transiciones válidas: PENDING → PROCESSING → COMPLETED | FAILED; reconciliación PENDING → COMPLETED en grupos ya completados. |
| IN-3 | Jobs en PROCESSING con proceso muerto (SIGKILL/OOM) pueden quedar colgados → requiere job de limpieza o intervención (riesgo documentado). |

---

## 8. Reprocesado y bloqueos

| ID | Invariante |
| -- | ---------- |
| RP-1 | `acquireRegenerationLock(orgId)` impide que la ingesta procese la misma org durante regeneración masiva. |
| RP-2 | El lock es **por proceso Node** (no distribuido entre réplicas múltiples). |
| RP-3 | Entradas de reprocesado documentadas: ver tabla en [pipeline-capas §3](../plans/2026-03-18-pipeline-capas-datos-dobacksoft.md). No invocar dos regeneraciones amplias concurrentes para la misma org sin coordinación. |

---

## 9. Cola de informes (BullMQ)

| ID | Invariante |
| -- | ---------- |
| RQ-1 | Cola `reports`; estados en BullMQ + opcionalmente `Report.status` en Prisma. |
| RQ-2 | Si Redis no está disponible, reportes programados degradan; health puede marcar `degraded`. |

---

## 10. Eventos: inmutabilidad vs recomputación

| ID | Invariante |
| -- | ---------- |
| EV-1 | Los eventos generados algorítmicamente desde mediciones son **recomputables**; borrar y regenerar es válido si el negocio lo acepta. |
| EV-2 | Acciones de usuario (ack de alerta, notas operativas) no deben perderse al regenerar eventos técnicos; si hay FK, diseñar migración o tabla de auditoría. |

---

## 11. Revisiones periódicas

- Tras cambios en parsers o umbrales de eventos: actualizar **TM-*** y **CD-*** si cambia el comportamiento.
- Tras nuevo consumidor de KPIs: actualizar [MATRIZ-KPI-CONSUMIDORES-V3.md](MATRIZ-KPI-CONSUMIDORES-V3.md).
- Tras nueva ruta de subida: actualizar [TAXONOMIA-API-V3.md](TAXONOMIA-API-V3.md).
- Auditoría tenant: [GUIA-AUDITORIA-TENANT-V3.md](GUIA-AUDITORIA-TENANT-V3.md).

---

*Última actualización: 2026-03-18. Mantener este documento acotado; el detalle de estados vive en pipeline-capas.*
