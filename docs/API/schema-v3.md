# Esquema JSON v3.0.0 – Reporte Geocercas + Rotativo + GPS

## 1. Visión general

- **Versión:** `schemaVersion = "3.0.0"`
- **Objeto raíz:** describe el diagnóstico completo de un vehículo tras procesar geocercas, rotativo y GPS.
- **Propósito:** alimentar backend (`/api/stability/sessions`, `/api/stability/insights`) y frontend (vista de diagnóstico y tabs ejecutivos) con métricas **sin estimaciones**.

## 2. Campos de primer nivel

| Campo                      | Tipo      | Descripción                                                                                         |
|---------------------------|-----------|-----------------------------------------------------------------------------------------------------|
| `schemaVersion`           | string    | Versión del contrato (`"3.0.0"`).                                                                   |
| `generadoEn`              | string    | Fecha/hora local (`Europe/Madrid`) de generación.                                                   |
| `vehicleId`               | string    | Identificador del vehículo (fallback `desconocido`).                                                |
| `vehicleName`             | string    | Alias; puede coincidir con el ID.                                                                   |
| `rotativoMeasuredRatio`   | number    | Cobertura global de rotativo medida (0–1).                                                          |
| `rotativoMeasuredRatioByKey` | object | Cobertura por clave (API friendly): `{ "2": number, "3": number, "otros": number }`.                |
| `offlineDurationMaxMin`   | number    | Hueco GPS máximo (minutos). No se estima distancia: hueco real.                                     |
| `offlineEventsCount`      | number    | Número de eventos GPS críticos (duración ≥15 min) en todo el vehículo.                              |
| `resumen`                 | array     | Métricas globales por clave (`clave1`, `clave2`, `clave3`, `clave5`, `sin_clasificar`).              |
| `geocercas`               | array     | Estadísticas por geocerca (duración, distancia, distribución de claves).                           |
| `segmentos`               | array     | Segmentos continuos clasificados (clave, geocerca, sesión, duración, distancia).                    |
| `samples`                 | array     | Registros combinados GPS+rotativo (sin estimar distancias).                                         |
| `rotativoRaw` / `rotativoIntervals` | array | Trazas originales del rotativo e intervalos reconstruidos.                                         |
| `gpsRaw` / `gpsIntervals` | array     | GPS original e intervalos detectados (incluye `gapMs`).                                             |
| `sessions`                | array     | Reporte detallado por sesión (véase §3).                                                            |
| `insights`                | array     | Hallazgos globales (véase §4).                                                                      |
| `artifacts`               | object    | Rutas relativas a Excel/HTML/JSON auxiliares (opcional).                                            |

## 3. Estructura de `sessions[]`

Cada elemento incluye:

| Campo                            | Tipo     | Descripción                                                                                 |
|---------------------------------|----------|---------------------------------------------------------------------------------------------|
| `sessionId`                     | string   | Identificador (o `"unknown"`).                                                              |
| `startTimestamp` / `endTimestamp` | string | Intervalo en hora local.                                                                    |
| `totalSamples` / `totalDistanceKm` / `totalDurationSeconds` | number | Magnitudes totales.                                   |
| `keyMetrics`                    | object   | Métricas por clave (`samples`, `distanceKm`, `durationSeconds`, `rotativoOnSamples`, `rotativoMissingSamples`, `averageSpeedKmh`, `rotativoMeasuredRatio`). |
| `sinClasificarRatio`            | number   | Porcentaje de muestras sin clasificar.                                                      |
| `rotativoMissingSamples`/`rotativoMissingRatio` | number | Ausencia real de rotativo.                                                                  |
| `gpsGapCount` / `gpsGapCriticalCount` | number | Huecos GPS >5 min y ≥15 min en la sesión.                                                    |
| `maxGpsGapSeconds`              | number   | Hueco máximo (segundos).                                                                    |
| `rotativoOnGapWarnCount` / `rotativoOnGapCriticalCount` | number | Huecos GPS con rotativo ON (warn/crit).                                                     |
| `rotativoOnGapMaxSeconds`       | number   | Máximo hueco con rotativo ON.                                                               |
| `rotativoMeasuredRatio`         | number   | Cobertura real de rotativo en la sesión.                                                    |
| `rotativoMeasuredRatioByKey`    | object   | Cobertura por clave (mismo formato que en raíz).                                            |
| `clave2ToClave3DistanceRatio`   | number\|null | Relación entre km en clave 2 y clave 3 (`Infinity` si clave 3=0 y clave 2>0).            |
| `insights`                      | array    | Insight específicos de la sesión (misma estructura que en raíz).                            |

## 4. `insights[]`

Cada insight comparte esta estructura:

```jsonc
{
  "severity": "critical | warn | info",
  "code": "ROTATIVO_COVERAGE_LOW",
  "message": "Texto legible",
  "sessionId": "opc, cuando aplica",
  "context": { ... métricas complementarias ... }
}
```

### Códigos relevantes en v3

- `ROTATIVO_COVERAGE_LOW` (warn/critical según <0.8 / <0.6).
- `ROTATIVO_ON_GPS_GAPS` (warn/critical, huecos con rotativo ON).
- `DEVICE_OFFLINE_LONG` (critical, hueco global >24 h). Contexto:
  ```jsonc
  { "maxGapMin": number, "offlineEventsCount": number }
  ```
- `GPS_GAPS_DETECTED`, `VEHICLE_GPS_DISTANCE_ESTIMATED` (diagnóstico de huecos).
- `LOW_EMERGENCY_DISTANCE_RATIO`, `CLAVE3_DISTANCE_NON_ZERO`, etc. (mismas reglas que v2).

## 5. Notas de integridad

- **Sin estimaciones de distancia:** `distanceFromPrevKm` queda en cero en huecos amplios; los insights muestran la grieta.
- **Cobertura CAN:** se considera “medido” únicamente cuando `rotativoConfidence = "measured"`. Los ratios se calculan con esa métrica.
- **Tiempos locales:** todos los timestamps se entregan formateados `dd/MM/yyyy HH:mm:ss` (zona `Europe/Madrid`).

## 6. Uso recomendado

1. **Backend**: mapear directamente a DTOs de `/api/stability/sessions` y `/api/stability/insights`. Mantener `schemaVersion` para compatibilidad futura.
2. **Frontend**: emplear `rotativoMeasuredRatioByKey`, `offlineDurationMaxMin` y `offlineEventsCount` en la vista “Diagnóstico de adquisición” (barras tipo batería + badges WARN/CRIT).
3. **Monitorización**: usar `DEVICE_OFFLINE_LONG` para generar tickets automáticos y `ROTATIVO_COVERAGE_LOW` para priorizar mantenimiento de sensores.


