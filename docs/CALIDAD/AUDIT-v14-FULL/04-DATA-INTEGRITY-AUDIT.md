# AUDIT-v14-FULL — Data Integrity Audit (PDF Report Forensics)

**Fecha:** 2026-04-16 | **Commit:** `3c9f04a2` | **Origen:** Auditoría línea por línea del reporte PDF organizacional CMadrid (100 páginas)
**Rango auditado:** 01/10/2025 – 01/03/2026 | **Organización:** CMadrid (`9d91c088`)
**Tipo:** Auditoría de datos + pipeline fix + verificación en producción

---

## 1. Resumen Ejecutivo

Auditoría forense del reporte PDF organizacional generado desde producción para CMadrid. Se detectaron **7 hallazgos** (2 CRITICAL, 2 HIGH, 2 MEDIUM, 1 LOW). Un hallazgo adicional (DATA-08) fue inicialmente clasificado CRITICAL por error de análisis — ver nota de retractación.

**Score de integridad de datos pre-fix:** 4/10 (corregido desde 2/10; DATA-08 era error de análisis, no pérdida real de datos)
**Score de integridad de datos post-fix:** 7/10 (pendiente reingesta completa para baseline limpia)

---

## 2. Hallazgos del Reporte PDF

### FINDING-DATA-01: Violaciones de velocidad con speedLimit=0 y roadType=unknown
**Severity:** CRITICAL | **Domain:** data-integrity | **Status:** CERRADO
**Files:** `VehicleReportFichaService.ts`, `OrgVehiclesIncidentsReportLabService.ts`, `PDFExportDataService.ts`

Decenas de violaciones en TODOS los vehículos con `speedLimit=0` y `roadType=unknown`. Causa: Valhalla/OSM no resolvió el speed limit. Resultado: falsos positivos GRAVE (70 km/h con límite 0 = +70 km/h exceso).

**Fix:** 4 queries parchadas con filtros `CONFIRMED + speedLimit > 0 + roadType IS DISTINCT FROM 'unknown' + violationType IN (grave, moderada, leve)`. Alineado con los guards que `SpeedDurationMethodGService.ts` ya tenía.

**Deployed:** Commit `7734bbbe`, CI+deploy exitoso.

**Verificación:** PDF regenerado en producción — 692 violaciones, TODAS con límites reales (20-90 km/h). 0 con speedLimit=0.

---

### FINDING-DATA-02: Gap de 4 meses sin eventos de estabilidad en 0696MXZ (11.11)
**Severity:** CRITICAL | **Domain:** data-integrity | **Status:** CERRADO
**Periodo afectado:** Nov 2025 – Feb 2026

Vehículo 11.11 tenía 400 eventos legacy (Oct 1-22) y 36 EDWGPS_v2.1 (Marzo+). Nov, Dic, Ene, Feb = 0 eventos. Causa: EventDetectorWithGPS nunca se ejecutó para esas sesiones.

**Fix:** Regeneración ejecutada en producción. 379 sesiones procesadas, 3,872 eventos generados, 0 errores.

**Estado post-fix:** 6,985 eventos totales (antes: 436). Cobertura continua Sep 2025 – Abr 2026.

---

### FINDING-DATA-03: Tipos de evento legacy incompatibles con v2.1
**Severity:** HIGH | **Domain:** report-quality | **Status:** CERRADO
**Files:** `eventTypeCanonicalizer.ts`, `VehicleReportFichaService.ts`

Eventos legacy usaban formato `SEVERIDAD:TIPO` (ej: `MODERADA:DERIVA_PELIG`) incompatible con v2.1 canónico. Ilegible para el cliente.

**Fix:** Función `humanizeEventType()` añadida al canonicalizador. Maneja legacy (split en `:`) y compuestos (split en `,`). Labels abreviados en español: "Vuelco Lat. Izq.", "Vuelco Front. Crít.", etc.

**Fix adicional:** Los 400 eventos legacy de Oct fueron reemplazados por 1,374 eventos v2.1 vía regeneración (400 → 1,374, 3.4x más detección).

**Deployed:** Commits `5b99d34d` + `3c9f04a2`.

---

### FINDING-DATA-04: Sin velocidad en eventos legacy del 11.11
**Severity:** HIGH | **Domain:** data-integrity | **Status:** CERRADO (por regeneración)

Las 400 incidencias legacy no almacenaban `speed`. Después de la regeneración con v2.1, 750/1,374 (55%) tienen velocidad — consistente con la cobertura GPS del sensor.

---

### FINDING-DATA-05: Eventos sin GPS (~45% en todos los vehículos)
**Severity:** MEDIUM | **Domain:** sensor-limitation | **Status:** WON'T FIX (hardware)

~45% de los eventos de estabilidad no tienen lat/lon/velocidad. Consistente en TODOS los meses y vehículos. Causa: el acelerómetro detecta inestabilidad continuamente pero el GPS tiene cortes (túneles, arranque frío, cañón urbano).

El PDF muestra "—" para estos campos, que es el comportamiento correcto y honesto. Mejora futura posible: interpolación GPS desde el punto más cercano (columna `interpolatedGPS` ya existe en el schema).

---

### FINDING-DATA-06: Tipos v2.1 truncados en columna PDF
**Severity:** MEDIUM | **Domain:** report-quality | **Status:** CERRADO
**Files:** `TableRenderer.ts`, `VehicleFichaReport.ts`

`TableRenderer.ts:219` truncaba texto de celda a 60 caracteres. Columna "Tipo" solo 20% del ancho. Tipos como `VUELCO_LATERAL_IZQUIERDA` cortados a `VUELCO_LATERAL_I`.

**Fix:** Truncation aumentado 60→120 chars. Columna Tipo ensanchada 20%→24%. Humanización de labels resuelve la causa raíz (labels cortos: "Vuelco Lat. Izq.").

---

### FINDING-DATA-07: Boundary condition en filtro de fechas
**Severity:** LOW | **Domain:** report-logic | **Status:** NO ACTION (by design)

Reporte "01/10/2025 – 01/03/2026" incluye eventos del 01/03. `parseDateRangeForFilter` trata el `to` como inclusive del día completo. Comportamiento intencional y documentado.

---

## 3. Hallazgo DATA-08 — RETRACTADO

### FINDING-DATA-08: RETRACTADO — Error de análisis en mapeo carpeta→vehículo
**Severity:** N/A (retractado) | **Domain:** data-integrity | **Status:** CERRADO — Error de análisis
**Descubierto originalmente:** Durante verificación post-regeneración, comparando conteo de eventos por vehículo
**Retractado:** 2026-04-17 tras verificación del mapeo real en BD

**Claim original (INCORRECTO):** 84% de datos del vehículo 41.21 nunca ingiridos (130/155 días perdidos).

**Realidad verificada:** El pipeline usa el identificador de BD (`DOBACK###`), no el nombre de carpeta. Los identificadores son correctos. La confusión surgió al comparar la carpeta `doback028/` (155 fechas raw, pertenece a vehículo 41.11) contra el vehículo 41.21 (que usa DOBACK023, con solo 62 fechas raw). El dispositivo 41.21/DOBACK023 sencillamente tiene menos uploads — no hay pérdida de datos.

| Vehículo | Identifier (BD) | Fechas raw reales | Nota |
|----------|----------------|-------------------|------|
| 41.21 | DOBACK023 | 62 | Correcto — menos uploads, no pérdida |
| 41.11 | DOBACK028 | 155 | Correcto |
| 11.30 | DOBACK027 | 187 | Correcto |

**Acción correctiva:** La reingesta completa desde cero sigue siendo valiosa para garantizar cobertura total y establecer un baseline limpio, pero no corrige una pérdida masiva de datos — los identifiers en BD son correctos.

**Hallazgos adicionales de infraestructura (estos SÍ son válidos):**
- **Dos directorios de datos en VPS:** `/home/doback/datosDoback/` (activo, montado en container) y `/home/doback/datos_doback/` (legacy, NO montado). Solo `datosDoback` es visible para el backend.
- **Archivos mal ubicados:** `datos_doback/doback028/` contiene 52 archivos de DOBACK025 (CAN + ROTATIVO) en la carpeta equivocada. Consolidados.
- **Local vs VPS:** 0 sesiones en común (UUIDs completamente diferentes). Local tiene 1,446 sesiones, VPS tiene 1,167. Los datos fueron procesados independientemente en cada entorno.
- **Local sin archivos raw:** `backend/data/datosDoback/CMadrid/` está vacío. La BD local se pobló desde un procesamiento anterior separado.

---

## 4. Cambios Deployados

| Commit | Descripción | CI | Deploy |
|--------|-------------|:--:|:------:|
| `7734bbbe` | F2: filtros speedLimit>0 en 4 queries + --to-date en regenerar-datos-sesiones.ts | PASS | PASS |
| `5b99d34d` | F3/F6: humanizeEventType + columna Tipo ensanchada + truncation 120 | PASS | PASS |
| `3c9f04a2` | Fix: compound event types (comma-separated) en humanizeEventType | PASS | PASS |

---

## 5. Operaciones en Producción

| Operación | Sesiones | Eventos generados | Errores | Duración |
|-----------|----------|-------------------|---------|----------|
| Regeneración 11.11 Nov-Feb | 379 | 3,872 | 0 | ~30 min |
| Regeneración 11.11 Oct (legacy→v2.1) | 119 | 1,374 | 0 | ~10 min |
| Regeneración TODA la org (parcial, OOM) | 209/1,167 | 1,121 | 0 | Interrumpida |

**Nota:** La regeneración completa de la org se interrumpió por OOM (backend + Chromium + regen script > 2GB container limit). Requiere parar el backend para ejecutar con toda la RAM disponible.

---

## 6. Plan de Reingesta Integral (Pendiente)

### Fase 0 — Preparar entorno local
- `rsync` archivos raw VPS → local (`datosDoback/CMadrid/`)
- Verificar conteo de archivos idéntico en ambos lados

### Fase 1 — Limpieza + Reingesta completa (ambos entornos)
- Truncar datos derivados (sesiones, eventos, violaciones, KPIs)
- Re-ejecutar ingesta desde archivos raw
- VPS: parar backend para evitar OOM, ejecutar con toda la RAM

### Fase 2 — Post-procesamiento completo
- Segmentos operacionales (claves 0-5)
- Eventos de estabilidad (EventDetectorWithGPS)
- Violaciones de velocidad (SpeedViolationPostProcessor)
- Geocercas + KPIs

### Fase 3 — Verificación cruzada VPS ↔ Local
- Sesiones por vehículo/día (deben coincidir)
- Eventos por sesión (±5% tolerancia)
- Violaciones CONFIRMED (speedLimit > 0)
- Mediciones GPS, claves operativas, KPIs diarios

### Fase 4 — Verificación de producto
- PDF idéntico en ambos entornos
- Cero speedLimit=0, tipos humanizados, cobertura temporal completa
- Conteo archivos raw = días con sesiones

### Fase 5 — Consolidación
- Si coinciden → pipeline validado
- Si difieren → investigar causa específica
- Documentar baseline de integridad de datos

---

## 7. Score y Tracking

| Métrica | Pre-fix | Post-fix | Post-reingesta (estimado) |
|---------|---------|----------|--------------------------|
| Vehículos con cobertura >80% | 2/4 | 3/4 (11.11 + fix) | 4/4 |
| Falsos positivos velocidad | ~200 | 0 | 0 |
| Tipos legibles en PDF | 0% | 100% | 100% |
| Archivos raw procesados | ~80% | ~80% | 100% |
| Score integridad datos | 4/10 | 7/10 | 9/10 |

*Nota: Score pre-fix corregido de 2/10 a 4/10. DATA-08 (84% pérdida 41.21) era un error de análisis — los identifiers eran correctos y la cobertura real era mayor de lo reportado originalmente.*

---

**Próxima acción:** Ejecutar Plan de Reingesta Integral (Sección 6) en ambos entornos.
**Owner:** Antonio Hermoso | **Prioridad:** CRITICAL — los reportes al cliente dependen de datos completos.
