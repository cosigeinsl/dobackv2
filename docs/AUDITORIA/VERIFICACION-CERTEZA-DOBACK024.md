# Verificación de certeza: conclusión DOBACK024

**Objetivo:** Determinar el grado de certeza para comunicar al jefe/cliente que el vehículo 11.11 tiene un sensor defectuoso, no un error de software.

---

## 1. Resumen para comunicar

**No se puede afirmar con certeza absoluta al 100%.** La evidencia apunta con fuerza a fallo del sensor, pero quedan puntos que no pueden cerrarse sin acceso a especificación del fabricante y verificación en BD. La formulación recomendada es:

> "La evidencia en datos y código apunta de forma fuerte a un fallo del canal sensorial (sensor o montaje) frente a un bug de software. La conclusión queda sujeta a confirmación con especificación del dispositivo y/o verificación física del equipo."

---

## 2. Lo que SÍ tenemos certeza alta

| Afirmación | Certeza | Evidencia |
|------------|---------|-----------|
| Los cálculos del reporte son correctos; no hay error de sumas/conteos | **ALTA** | Verificación SQL documentada; coinciden PDF y BD |
| La metodología es la misma para todos los vehículos | **ALTA** | Código revisado: mismo `EventDetectorWithGPS`, mismo lente, mismo parser; **no hay rama `if (vehicleId === 11.11)`** en el detector |
| El parser trata a todos los archivos igual (roll = valores[6] sin escala) | **ALTA** | `RobustStabilityParser.ts`: mismo flujo para todos; ax/ay/az usan /100, roll/pitch/yaw se usan tal cual |
| Valores de roll del orden 100–128° son físicamente imposibles para un camión | **ALTA** | Un vehículo volcaría antes de ~45°; 128° no es posible |
| El 11.11 tiene 12× más incidencias/hora que el 41.11 en el periodo analizado | **ALTA** | Documentado en informe con SQL |
| Solo el DOBACK024 tiene lecturas con \|roll\| > 100.000 | **ALTA** | Informe + SQL `auditoria:doback024-multi`: 1844 vs 0 en resto CMadrid (§8) |
| El SI > 1 (p. ej. 1,174) contradice la definición 0–1 del índice | **ALTA** | Indica corrupción de datos de entrada |

---

## 3. Lo que tenemos certeza MEDIA (recomendable verificar)

| Afirmación | Certeza | Qué falta |
|------------|---------|-----------|
| No hay `VehicleConfiguration` especial que inflé incidentes solo para el 11.11 | **ALTA** | Verificado 23/03: existe suavizado que **reduce** incidentes, no los infla (§6) |
| Las cifras de stddev(SI), conteos de roll extremo, etc. son correctas | **ALTA** | Replicado con `auditoria:doback024-multi` (§8) |
| La causa es sensor/hardware y no un bug selectivo | **MEDIA–ALTA** | Hipótesis coherente con datos y código; no hay prueba definitiva sin spec del dispositivo |
| Otros DOBACK (023, 027, 028) no muestran el mismo patrón extremo | **ALTA** | Replicado en producción: solo 024 tiene \|roll\|>100k y máximo roll extremo (§8) |

---

## 4. Lo que NO podemos afirmar sin más datos

| Afirmación | Certeza |
|------------|---------|
| El campo roll del firmware está en la misma unidad que el resto de dispositivos | **NO DETERMINABLE** sin spec del fabricante |
| No hay bug en la ingesta que corrompa datos solo de archivos DOBACK024 | **NO DETERMINABLE** sin análisis de archivos crudos y layout |
| El "valor verdadero" de incidencias del 11.11 es ~6–7/h | **ESTIMACIÓN**; asume que el resto de la flota es referencia |

---

## 5. Qué desmentiría nuestra conclusión

1. **Especificación del fabricante** que indique otra unidad para roll (y que al convertir, las anomalías desaparezcan).
2. **Bug demostrado** en ingesta que corrompa solo archivos del 024.
3. **VehicleConfiguration** con umbrales o reglas distintas solo para el 11.11 que multipliquen eventos.
4. **Reparación física del sensor** y nuevos datos crudos alineados con el resto de la flota sin cambiar software.

---

## 6. Comprobaciones recomendadas antes de comunicar

1. **Verificar en BD** que no hay config especial para el 11.11 — ✅ **EJECUTADO 23/03/2026**
   - SÍ existe VehicleConfiguration para el 11.11.
   - Contiene `stabilityThresholds: { siSmoothingWindow: 5 }` (suavizado EMA).
   - **Conclusión:** Esta config **reduce** incidentes (suavizado), **no los infla**. Fue creada el 19/03/2026 como mitigación. No explica las incidencias elevadas; las corrige.

2. **Unificar cifras** del informe: 5.546 (PDF) vs 5.681 (SQL) y explicar el pequeño delta (~2,4%).

3. **Evitar** afirmar que ">45° es imposible" de forma genérica; sí decir que **valores del orden de decenas de miles en la magnitud almacenada como grados** son imposibles.

4. **Si existe documentación** del dispositivo Doback sobre el campo roll (unidad, rango, saturación), revisarla para cerrar la duda de unidades.

---

## 7. Conclusión final

| Nivel | Afirmación |
|-------|------------|
| **Con alta confianza** | El pipeline aplica la misma lógica a todos los vehículos; no hay bug selectivo visible en código. Las cifras del informe son coherentes con la BD. Los valores de roll extremo del 024 son físicamente imposibles. |
| **Con confianza razonable** | La causa más probable es fallo del sensor (o montaje/cableado), no un error de software que afecte solo al 11.11. |
| **No podemos garantizar** | Certeza absoluta al 100% sin spec del fabricante y/o verificación física del equipo. |

**Recomendación:** Comunicar la conclusión como **hipótesis dominante apoyada en evidencia**, dejando claro que la revisión física del dispositivo es la forma definitiva de confirmarla.

---

## 8. Auditoría “desde cero” (ejecución 2026-03-23)

Scripts: ver [RUNBOOK-SQL-VERIFICACION-DOBACK024.md](RUNBOOK-SQL-VERIFICACION-DOBACK024.md). Periodo SQL: 2025-10-01 .. 2026-03-02, org CMadrid.

### 8.1 Multi-dispositivo (`auditoria:doback024-multi`)

| identifier | total meds | \|roll\|>10k | \|roll\|>100k | max\|roll\| | stddev_si | si<0.50 |
|------------|------------|--------------|---------------|------------|-----------|---------|
| DOBACK023  | 451.021    | 0            | 0             | 69,89      | 0,0692    | 1.893   |
| DOBACK024  | 12.686.823 | 9.678        | **1.844**     | **128.774,84** | 0,3477 | 86.839 |
| DOBACK027  | 4.230.538  | 1.507        | 0             | 37.797,41  | 0,0759    | 21.605  |
| DOBACK028  | 10.461.722 | 1.447        | 0             | 29.501,26  | 0,0514    | 4.680   |

**Conclusión:** Solo el 024 acumula lecturas \|roll\|>100.000 y el máximo absoluto; stddev(SI) del 024 es ~6,8× el del 028.

### 8.2 Parser streaming — proxy tamaño (`auditoria:doback024-streaming`)

Umbral: >60.000 mediciones/sesión.

| identifier | sessions | sesiones > umbral | max_meds/sesión | p50   | p90   |
|------------|----------|-------------------|-----------------|-------|-------|
| DOBACK023  | 31       | 2                 | 65.180          | 7.329 | 32.004 |
| DOBACK024  | 479      | 27                | 119.349         | 21.509 | 49.010 |
| DOBACK027  | 176      | 9                 | 102.240         | 19.489 | 46.909 |
| DOBACK028  | 427      | 23                | 113.720         | 21.255 | 46.831 |

**Conclusión:** 024 y 028 tienen patrones muy similares (p50/p90, % sesiones grandes). La rama streaming vs memoria del parser **no explica** por qué solo el 024 tiene roll >100k: **SI y roll se parsean igual** en ambas ramas; la diferencia está en los valores crudos.

### 8.3 Duración de sesiones (`auditoria:doback024-sesiones`)

| identifier | sessions | avg_h | max_h | max_same_day_UTC |
|------------|----------|-------|-------|------------------|
| DOBACK024  | 484      | 0,93  | 4,59  | 8                |
| DOBACK028  | 436      | 0,91  | 6,56  | 8                |

**Conclusión:** No hay patrón de “muchas más sesiones cortas” en 024 que explique solo a él el pico de incidencias.

### 8.4 Ratio GPS ±5s (`auditoria:doback024-gps`, 10 sesiones recientes c/u)

| Vehículo   | pct muestras con GPS en ventana |
|------------|----------------------------------|
| DOBACK024  | **72,63%**                       |
| DOBACK028  | **73,19%**                       |

**Conclusión:** Misma magnitud; **no** se sostiene que el 11.11 tenga muchas más muestras “sin GPS” que el 41.11 en la muestra analizada.

### 8.5 Entorno ingesta (`auditoria:doback024-entorno`)

- `allowedVehicles`: `[]` → todos permitidos; DOBACK024 no excluido.
- `DRIFT_CORRECTION_ENABLED`: no definido → **false** (sin corrección de drift al roll en ingesta).

### 8.6 Trazabilidad crudo (`auditoria:doback024-trazabilidad`)

- Dos sesiones recientes del 024: **sin filas en `ArchivoSubido`** (ingesta por job/carpeta, no upload manual con registro).
- Primeras mediciones en BD coherentes con SI/roll/ax esperables del parser.
- Comparación byte-a-byte con `.txt` en disco: opcional vía `DATOS_DOBACK_BASE` en `.env`.

### 8.7 Matiz técnico: parser >10 MB

En `RobustStabilityParser`, ramas **streaming** vs **en memoria** difieren en **gx/gy/gz** y **accmag**, no en **roll** ni **SI**. Cualquier análisis que use solo SI/roll para episodios no queda invalidado por esta bifurcación.

---

## 9. Matriz hipótesis alternativas (post auditoría)

| Hipótesis | Verificación | Resultado |
|-----------|--------------|-----------|
| Bug software solo 11.11 | Código + SQL multi-dispositivo | **Descartada** como principal: misma lógica; 024 es outlier en datos crudos |
| Config que infla incidentes | VehicleConfiguration + allowedVehicles | **Descartada**: suavizado reduce; lista vehículos vacía |
| 11.11 con menos GPS → más `estabilidadSinGPS` distinto | Ratio SQL 024 vs 028 | **No apoyada** en muestra (~73% vs ~73%) |
| Parser streaming solo en 024 distinto | Distribución sesiones 024 vs 028 | **No explica** roll/SI anómalo |
| Sesiones/duración distintas | Script sesiones | **Similar** a 028 |
| Unidad roll firmware distinta | — | **No determinable** sin spec |
| Corrupción ingesta solo 024 | Trazabilidad parcial | **No cerrada** sin archivo crudo completo |

---

## 10. Enlaces

- Runbook SQL y comandos: [RUNBOOK-SQL-VERIFICACION-DOBACK024.md](RUNBOOK-SQL-VERIFICACION-DOBACK024.md)
- Informe técnico cliente: [INFORME-SENSOR-DOBACK024-2026-03-19.md](INFORME-SENSOR-DOBACK024-2026-03-19.md)
