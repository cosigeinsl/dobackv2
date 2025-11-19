# Validación Completa de KPIs - Octubre 2025 DOBACK028

**Fecha de validación:** 2025-11-18T18:06:36.596Z
**Vehículo:** DOBACK028
**Período:** 2025-10-01 a 2025-10-31
**Sesiones:** 140

## Resumen

Validación completada: 5 OK, 3 WARNING, 0 ERROR

## Issues Encontrados

- Distancia Total (km): Diferencia 81.70 (2.83%)
- Horas de Conducción: Diferencia 0.67 (1.88%)
- Salidas de Emergencia: Diferencia 6.00 (0.00%)

## KPIs Validados

### Distancia Total (km)

| Fuente | Valor |
|--------|-------|
| Datos Crudos | 2968.20 km |
| Endpoint | 2886.50 km |
| Base de Datos | 2721.65 km |
| Diferencia | 81.70 km (2.83%) |
| Estado | ⚠️ WARNING |
| Notas | Calculado desde GPS con filtros: Madrid, satélites>=4, saltos<=10km, rebotes excluidos |

### Horas de Conducción

| Fuente | Valor |
|--------|-------|
| Datos Crudos | 34.83 h |
| Endpoint | 35.50 h |
| Base de Datos | 34.83 h |
| Diferencia | 0.67 h (1.88%) |
| Estado | ⚠️ WARNING |
| Notas | Calculado desde claves operacionales 2+3+5 (tiempo fuera de parque) |

### Velocidad Promedio (km/h)

| Fuente | Valor |
|--------|-------|
| Datos Crudos | 85.22 km/h |
| Endpoint | 81.20 km/h |
| Base de Datos | 85.22 km/h |
| Diferencia | 4.02 km/h (4.95%) |
| Estado | ✅ OK |
| Notas | Fórmula: distancia / horas de conducción |

### Porcentaje Rotativo (%)

| Fuente | Valor |
|--------|-------|
| Datos Crudos | 57.04% |
| Endpoint | 56.90% |
| Base de Datos | 57.04% |
| Diferencia | 0.14% (0.24%) |
| Estado | ✅ OK |
| Notas | Calculado desde rotativoMeasurement sobre tiempo fuera de parque |

### Salidas de Emergencia

| Fuente | Valor |
|--------|-------|
| Datos Crudos | 293 |
| Endpoint | 299 |
| Base de Datos | 293 |
| Diferencia | 6 |
| Estado | ⚠️ WARNING |
| Notas | Transiciones clave 1 → clave 2 |

### Eventos de Estabilidad

#### Eventos Graves

| Fuente | Valor |
|--------|-------|
| Datos Crudos | 0 |
| Endpoint | 0 |
| Base de Datos | 0 |
| Diferencia | 0 |
| Estado | ✅ OK |
| Notas | Desde stability_events con severity GRAVE/CRITICAL |

#### Eventos Moderados

| Fuente | Valor |
|--------|-------|
| Datos Crudos | 0 |
| Endpoint | 0 |
| Base de Datos | 0 |
| Diferencia | 0 |
| Estado | ✅ OK |
| Notas | Desde stability_events con severity MODERADA |

#### Eventos Leves

| Fuente | Valor |
|--------|-------|
| Datos Crudos | 34 |
| Endpoint | 34 |
| Base de Datos | 34 |
| Diferencia | 0 |
| Estado | ✅ OK |
| Notas | Desde stability_events con severity LEVE |

