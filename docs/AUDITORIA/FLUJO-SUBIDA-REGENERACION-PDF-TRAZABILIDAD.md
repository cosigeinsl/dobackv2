# Trazabilidad: subida → `stability_events` → regeneración → PDF (fichas vehículos)

**Objetivo:** Dejar auditado por qué el PDF de incidencias puede **no cambiar** tras “recalcular”, y cuál es el flujo real en código.

**Conclusión anticipada:** El PDF de **Reportes unificados → ficha por vehículo** **solo lee** filas en `stability_events` (por `timestamp` del evento y org/vehículo). **No** recalcula estabilidad al generar el PDF. Si el número del PDF no baja, o **no se regeneraron** esas filas en la **misma base de datos** que usa el API, o se ejecutó solo **`recalcular:kpis`** (KPIs diarios), o faltó **`--force`** en Fase 2.

---

## 1. Flujo en cadena (resumen)

```
Archivo EST / GPS / CAN
    → Parser / ingesta
    → StabilityMeasurement (crudo, no se reescribe con la mitigación)
    → Segmentos operativos (operational_state_segments)
    → EventDetectorWithGPS.detectarYGuardarEventos(sessionId)
         → correlación (DataCorrelationService)
         → [mitigación] filterRollImpossible + EMA si aplica
         → buildEpisodes → INSERT/UPSERT stability_events (dedupeKey)
    → (Violaciones, KPIs, etc.)

PDF POST /api/reports/org-vehicles-incidents-pdf
    → generateVehicleFichaReport
         → SQL COUNT sobre stability_events JOIN Session
    → PDFExportService.generateOrgVehiclesFichaPDF(datos ya agregados)
```

**No hay caché de conteos de estabilidad** en la ruta del PDF: cada petición consulta la BD.

---

## 2. Subida (upload) — qué código corre

| Componente | Rol |
|------------|-----|
| `UploadPostProcessor` / `UnifiedFileProcessorV2` | Tras medidas y segmentos, llama **`EventDetectorWithGPS.detectarYGuardarEventos`** |
| `AutoSessionProcessor`, `BulkProcessingService`, rutas de ingesta | Mismo detector canónico |

**Importante:** En subida **no** se borra `stability_events` antes de detectar. Se usa **`INSERT ... ON CONFLICT (session_id, dedupeKey) DO UPDATE`**. El `dedupeKey` incluye `sessionId`, instantes de episodio, tipo primario y **`DETECTOR_VERSION`** (constante en `EventDetectorWithGPS.ts`).

---

## 3. Regeneración — script PowerShell y fases

`scripts/recalcular-incidencias-y-kpis.ps1`:

1. **Fase 1 (crítica para estabilidad):** `npm run regenerar:datos-sesiones` con **`--force`** y, si aplica, **`--vehicle-id`**.  
   - Con **`--force`**, por cada sesión: **`stability_events.deleteMany({ session_id })`** y luego **`detectarYGuardarEventos`**.  
   - **Sin `--force`**, no se borran eventos viejos: pueden quedar filas **obsoletas** o mezcla inconsistente; el total del PDF puede **no reflejar** solo el algoritmo nuevo.

2. **Fase 2:** violaciones de velocidad.

3. **Fase 3:** `npm run recalcular:kpis` → **`AdvancedVehicleKPI`** (panel, KPIs diarios). **No reescribe** `stability_events`.

**Si solo ejecutas `npm run recalcular:kpis`**, los números de **estabilidad del PDF no cambian** (salvo que otro proceso haya tocado `stability_events`).

---

## 4. Por qué el PDF puede verse “igual que antes”

| Causa | Comprobación |
|--------|----------------|
| **Solo KPIs, sin `regenerar:datos-sesiones` con `--force`** | Log solo muestra `[AdvancedKPI]` sin bloque “Fase 2: Regenerando eventos…” |
| **`DATABASE_URL` distinta** entre script (`ts-node` + `.env`) y API (`iniciar.ps1`) | Comparar `echo $env:DATABASE_URL` / contenido `.env` en la misma máquina que el API |
| **PDF antiguo en disco** (mismo nombre o abriendo copia vieja) | Generar de nuevo y comparar con `npm run auditoria:conteo-pdf-1111` en `backend/` |
| **Rango de fechas distinto** (Madrid vs UTC mental) | El informe usa `parseDateRangeForFilter` (días en **Europe/Madrid** si `from`/`to` son `YYYY-MM-DD`) |
| **Regeneración sin `--force`** | Ver advertencia en log del script (desde cambio en `regenerar-datos-sesiones.ts`) |
| **Mitigación no reduce tanto el número de episodios** | Posible si tras EMA siguen muchos cruces de umbral; no implica fallo del PDF |

---

## 5. PDF — código que cuenta

- **Ruta:** `POST /api/reports/org-vehicles-incidents-pdf` → `generateVehicleFichaReport` (`VehicleReportFichaService.ts`).
- **Estabilidad:** `queryStabilityBySeverity` → `FROM stability_events` + `JOIN Session` + filtros `organizationId`, `vehicleId`, `timestamp` en rango.
- **`skipRecalculation` del body:** afecta **solo** a duración de excesos de velocidad (método G), **no** a estabilidad.

---

## 6. Verificación recomendada (misma BD que el API)

Desde `backend/`:

```bash
npm run auditoria:conteo-pdf-1111
```

Cuenta eventos del 11.11 con el **mismo** criterio de fechas que el PDF (CMadrid + rango fijado en el script).

Tras un `recalcular-incidencias-y-kpis.ps1` completo con `--force`, el log de Fase 2 incluye líneas:

- `[Auditoría Fase 2] stability_events en BD ANTES de regenerar: …`
- `[Auditoría Fase 2] stability_events en BD DESPUÉS de regenerar: …`

Si **ANTES** y **DESPUÉS** son iguales y hubo errores/timeout en sesiones, revisar el bloque de errores al final del script.

---

## 7. dedupeKey y versiones del detector

- Los eventos se upsertean por `(session_id, dedupeKey)`.
- Si el algoritmo cambia pero los **límites de episodio** (timestamps + tipo primario) coinciden con los antiguos, el **número de filas** puede ser similar tras un `--force` (sustitución 1:1).
- Si **no** hay `--force`, episodios que “desaparecen” con el nuevo algoritmo **no borran** sus filas antiguas → inflación o totales incoherentes.

**Recomendación operativa:** siempre **`--force`** en regeneración masiva tras cambios en `EventDetectorWithGPS`.

---

## 8. Referencias de código

| Pieza | Archivo |
|-------|---------|
| Detector + mitigación | `backend/src/services/EventDetectorWithGPS.ts` |
| Guardado `ON CONFLICT` | mismo archivo (~`$executeRaw` hacia `stability_events`) |
| Regeneración sesiones | `backend/src/scripts/regenerar-datos-sesiones.ts` |
| PowerShell orquestador | `scripts/recalcular-incidencias-y-kpis.ps1` |
| KPIs (no sustituye Fase 2) | `backend/scripts/recalculate-all-kpis.ts` |
| PDF fichas | `backend/src/routes/reports.ts`, `VehicleReportFichaService.ts`, `PDFExportService.ts` |
| Conteo tipo PDF (11.11) | `backend/scripts/auditoria/verificacion-conteo-eventos-rango-pdf.ts` |

---

*Documento de auditoría interna; alinear con `DOCUMENTO-TECNICO-DOBACK024-PROBLEMA-Y-SOLUCION-DATOS-HISTORICOS.md`.*
