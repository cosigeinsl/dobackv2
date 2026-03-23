# Documento técnico: DOBACK024 (11.11) — Problema, evidencia y solución sobre datos históricos

**Versión:** 1.0  
**Fecha:** marzo 2026  
**Alcance:** Organización CMadrid · Vehículo interno **11.11** · Dispositivo **DOBACK024**  
**Periodo analizado:** 01/10/2025 – 01/03/2026 (y SQL de verificación hasta 02/03/2026)

Este documento unifica el **diagnóstico técnico**, la **evidencia reproducible** y la **solución aplicable a datos ya almacenados** (históricos), sin sustituir la revisión física del equipo.

---

## 1. Resumen ejecutivo (una página)

| Pregunta | Respuesta técnica breve |
|----------|-------------------------|
| ¿El software calcula mal? | **No.** Misma cadena de procesamiento para todos los vehículos; conteos del informe coherentes con la base de datos. |
| ¿Por qué el 11.11 tiene tantas incidencias? | Porque las **mediciones de estabilidad** que llegan del dispositivo DOBACK024 son **anómalas** (variabilidad extrema del SI y valores de roll físicamente imposibles). El motor de episodios reacciona correctamente a esas entradas. |
| ¿Es culpa de la conducción? | **No** como explicación principal: el 41.11 (DOBACK028) tiene uso comparable y tasas ~12× inferiores; la evidencia apunta al **canal sensorial** (sensor / montaje / cableado / firmware del dispositivo). |
| ¿Qué hacer con datos **históricos**? | **No** se reescriben los archivos crudos ni las filas de `StabilityMeasurement`. Se **regeneran** `stability_events` (y derivados: segmentos si aplica, violaciones, KPIs) aplicando en la detección un **filtro de roll imposible** y **suavizado EMA del SI** solo cuando la sesión cumple el patrón de anomalía (o según configuración del vehículo). |
| ¿Solución definitiva? | **Revisión física** del DOBACK024 y sustitución o reparación si el patrón persiste. El software solo **mitiga** la señal defectuosa. |

**Grado de certeza:** la conclusión “fallo del canal sensorial frente a bug selectivo de aplicación” es **muy sólida** con la evidencia actual; **no** equivale a certeza matemática al 100% sin especificación del fabricante del campo `roll` y sin inspección del hardware.

---

## 2. Definición del problema

### 2.1 Síntoma observable

- El vehículo **11.11** concentra la mayor parte de las incidencias de estabilidad del informe organizacional (~78% en el periodo auditado).
- Tasa aproximada **~12,6 incidencias/hora** frente a **~1,1 inc/h** del **41.11** (DOBACK028), con horas de conducción similares.
- Se estima que un **subconjunto grande** del total de incidencias atribuibles al 11.11 en ese periodo es **espurio** respecto a la dinámica real del vehículo (ruido y valores imposibles en la señal).

### 2.2 Naturaleza del fallo (técnico)

1. **Índice de estabilidad (SI)**  
   El SI llega ya calculado desde el firmware del dispositivo. En el 024 la **dispersión** del SI es mucho mayor que en el resto de la flota comparable, lo que produce **cruces frecuentes** del umbral de episodio (típicamente SI < 0,50).

2. **Roll (inclinación lateral)**  
   Aparecen valores cuyo orden de magnitud **no es compatible** con la física de un camión en servicio (volcado antes de ~45°). En la base de datos, solo el DOBACK024 presenta un patrón masivo de **|roll| > 100.000** (véase §4).

3. **Coherencia multi-fuente**  
   Velocidad y claves operativas (GPS/CAN agregados en el flujo habitual) **no** explican por sí solos el desfase; el desajuste está acotado al **vector estabilidad** del 024.

---

## 3. Cadena de procesamiento (verificación de imparcialidad del software)

Orden conceptual: **archivo ESTABILIDAD** → `RobustStabilityParser` → `StabilityMeasurement` → correlación temporal (`DataCorrelationService`) → `EventDetectorWithGPS` (`buildEpisodes`, lente por organización) → `stability_events`.

**Comprobaciones realizadas (código + auditoría SQL marzo 2026):**

- No existe rama lógica del tipo “si vehicleId = 11.11 entonces…” en el detector de episodios ni en el parser por identificador de dispositivo.
- `UPLOAD_CONFIG.allowedVehicles` por defecto es **lista vacía** → todos los DOBACK\* permitidos; DOBACK024 no excluido.
- `DRIFT_CORRECTION_ENABLED` no activo en el entorno auditado → no altera roll en ingesta de forma global.
- **Parser >10 MB:** existen dos ramas (streaming vs memoria) con **diferencias en gx/gy/gz y accmag**; **SI y roll** se interpretan **igual** en ambas. La distribución de “tamaño de sesión” (proxy de archivo grande) es **muy similar** entre DOBACK024 y DOBACK028 → la bifurcación del parser **no explica** el outlier exclusivo del 024 en roll extremo.
- Ratio de muestras de estabilidad con GPS válido en ventana ±5 s (muestra de sesiones): **~73%** tanto en 024 como en 028 → **no** se sostiene que el 11.11 esté sistemáticamente “sin GPS” frente al 41.11 en la muestra analizada.

**Conclusión de esta sección:** el sesgo masivo de incidencias **no** se atribuye a un tratamiento software diferenciado por vehículo.

---

## 4. Evidencia cuantitativa (CMadrid, SQL reproducible)

Periodo de la tabla siguiente: **2025-10-01 ≤ startTime < 2026-03-02**, sesiones no TRAINING.  
Comando de réplica: `npm run auditoria:doback024-multi` (desde `backend/`).  
Detalle en `docs/AUDITORIA/RUNBOOK-SQL-VERIFICACION-DOBACK024.md`.

| Dispositivo | Vehículo | Mediciones totales | \|roll\| > 10.000 | \|roll\| > 100.000 | max(\|roll\|) | STDDEV_POP(SI) | Mediciones SI < 0,50 |
|-------------|----------|--------------------|-------------------|--------------------|---------------|----------------|----------------------|
| DOBACK023   | 41.21    | 451.021            | 0                 | 0                  | ~69,9         | ~0,069         | 1.893                |
| **DOBACK024** | **11.11** | **12.686.823** | **9.678**         | **1.844**          | **~128.775**  | **~0,348**     | **86.839**           |
| DOBACK027   | 11.30    | 4.230.538          | 1.507             | 0                  | ~37.797       | ~0,076         | 21.605               |
| DOBACK028   | 41.11    | 10.461.722         | 1.447             | 0                  | ~29.501       | ~0,051         | 4.680                |

**Lectura técnica:** solo el **024** combina (i) miles de lecturas con roll extremo, (ii) máximo absoluto fuera de rango físico razonable y (iii) desviación típica del SI del orden de **6–7×** la del 028. Eso es consistente con **señal corrupta o sensor/montaje en fallo**, no con “el algoritmo castiga al 11.11”.

---

## 5. Límites de certeza (honestidad técnica)

| Cerrado con alta confianza | No cerrable solo desde repositorio/BBDD |
|----------------------------|------------------------------------------|
| Misma lógica de aplicación para todos los vehículos | Unidad exacta del campo `roll` en el protocolo firmware sin documentación del fabricante |
| Outlier estadístico fuerte y exclusivo del 024 en roll > 100k | Demostración formal línea-a-línea archivo `.txt` → fila BD para todas las sesiones (parcial sin `DATOS_DOBACK_BASE` o archivos en disco) |
| Coherencia informe ↔ SQL (pequeño delta temporal en conteos del 11.11) | “Número verdadero” de incidencias reales del 11.11 (solo **estimación** tras mitigación, calibrada frente al resto de la flota) |

Formulación recomendable ante terceros: **hipótesis dominante = fallo del canal sensorial**, sujeta a confirmación en taller y a spec del dispositivo.

---

## 6. Solución a datos históricos: qué se hace y qué no

### 6.1 Qué **no** cambia

- Las tablas de **mediciones crudas** (`StabilityMeasurement`) **no** se reescriben con valores “inventados”.
- Los archivos originales en disco (si se conservan) **no** se modifican.

La corrección opera en el **momento de generar episodios y eventos**, alineado con el principio: *corregir en la capa de interpretación, no falsificar el histórico bruto almacenado*.

### 6.2 Qué **sí** cambia al recalcular

Al ejecutar de nuevo el detector sobre sesiones ya existentes:

1. **Detección por sesión** de patrón anómalo (muestra de hasta 10.000 mediciones):  
   - `stddev(SI) > 0,12`, **o**  
   - recuento de `|roll| > 10.000°` por encima de umbral, **o**  
   - `max(|roll|) > 50.000°`.  
   *(Umbrales documentados en `SISTEMA-CORRECCION-SENSOR-ANOMALO.md`.)*

2. Si corresponde (y no está anulado por configuración):
   - **Filtro:** eliminar de la secuencia usada para episodios las mediciones con **|roll| > 1000°** (valores imposibles como inclinación).
   - **Suavizado:** aplicar **EMA** al SI con ventana por defecto **7** sobre la secuencia resultante.

3. **Construcción de episodios** (`buildEpisodes`) con el lente de la organización; persistencia en `stability_events` (y cadena posterior de KPIs / violaciones según scripts de regeneración).

**Overrides** en `VehicleConfiguration.stabilityThresholds` (JSON):

- `sensorAnomalyMitigation`: `auto` | `always` | `never`
- `siSmoothingWindow`: p. ej. `5` o `7` (suavizado adicional o forzado según prioridad documentada en código)

**Efecto esperado (validación previa en muestra de sesiones del 11.11):** reducción del orden de **~30%** en episodios con EMA(7) y tasa aproximada **~6–7 inc/h** frente a **~9–10 inc/h** en análisis RAW de muestra — en línea con el rango del resto de la flota (la tasa exacta post-recálculo global depende de todas las sesiones).

### 6.3 Cómo aplicar la solución a **todo** el histórico del vehículo

Desde la raíz del repositorio (PowerShell), **solo sesiones del 11.11**:

```powershell
.\scripts\recalcular-incidencias-y-kpis.ps1 `
  -OrgId "9d91c088-5941-40d7-8ff0-7bcd104fd563" `
  -VehicleId "8d4b386b-1a6e-4365-a46b-cb5ba5c90c47"
```

Esto encadena regeneración de datos de sesión (eventos de estabilidad, etc.), violaciones y KPIs para ese `vehicleId`.

**UUID del 11.11:** `8d4b386b-1a6e-4365-a46b-cb5ba5c90c47` (CMadrid; verificar en entornos distintos).

### 6.4 Qué significa “solución” para el cliente en informes históricos

- Los **informes PDF/exports generados antes** del recálculo reflejan la tasa **sin** mitigación (o con la mitigación vigente en esa fecha).
- Tras el recálculo, **nuevas consultas e informes** sobre el mismo periodo mostrarán **menos** incidencias de estabilidad para el 11.11, más **comparables** con el resto de vehículos.
- La **interpretación** sigue siendo: mitigación de señal defectuosa; **no** sustituye informe de taller.

---

## 7. Recomendaciones operativas

1. **Mantenimiento:** inspección del DOBACK024 (conector, fijación, humedad, alimentación), calibración según procedimiento del fabricante, sustitución si el patrón continúa en datos nuevos.
2. **Proceso interno:** revisión periódica multi-vehículo (p. ej. mensual) de tasas inc/h y de outliers en `max(|roll|)` y `STDDEV_POP(si)` por `identifier`, para detectar sensores degradados antes de meses de acumulación.
3. **Auditoría repetible:** usar los scripts bajo `npm run auditoria:doback024-*` y el runbook SQL citado abajo.

---

## 8. Referencias del repositorio

| Documento / artefacto | Contenido |
|----------------------|-----------|
| `docs/AUDITORIA/INFORME-SENSOR-DOBACK024-2026-03-19.md` | Informe de auditoría ampliado (PDF vs SQL, objeciones) |
| `docs/AUDITORIA/VERIFICACION-CERTEZA-DOBACK024.md` | Niveles de certeza y matriz de hipótesis |
| `docs/AUDITORIA/RUNBOOK-SQL-VERIFICACION-DOBACK024.md` | Comandos y SQL de verificación independiente |
| `docs/AUDITORIA/SISTEMA-CORRECCION-SENSOR-ANOMALO.md` | Diseño detección + EMA + overrides |
| `docs/AUDITORIA/COMPARATIVA-SOLUCIONES-SENSOR-ANOMALO.md` | Alternativas descartadas (umbral adaptativo, etc.) |
| `backend/src/services/EventDetectorWithGPS.ts` | Implementación: `filterRollImpossible`, `applySISmoothing`, `buildEpisodes`, `detectSensorAnomaly` |
| `backend/src/services/parsers/RobustStabilityParser.ts` | Parseo de campos; nota ramas >10 MB |
| `scripts/recalcular-incidencias-y-kpis.ps1` | Recálculo vehículo / org |

---

## 9. Control de versiones del documento

| Versión | Fecha       | Cambio |
|---------|-------------|--------|
| 1.0     | marzo 2026  | Documento único problema + solución datos históricos + evidencia SQL |

---

*Elaborado para uso interno y remisión a cliente en anexo técnico. La parte comercial resumida sigue siendo coherente con `RESUMEN-INFORME-DOBACK024-CLIENTE-V2.md`.*
