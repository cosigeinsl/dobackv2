# Análisis Exhaustivo de KPIs - Octubre 2025 DOBACK028

**Fecha de análisis:** 2025-11-18T18:27:03.401Z
**Vehículo:** DOBACK028
**Período:** 2025-10-01 a 2025-10-31

## Resumen Ejecutivo

- ✅ KPIs sin problemas: 9
- ⚠️ KPIs con advertencias: 2
- ❌ KPIs con errores: 0

## Análisis Detallado por KPI

### Distancia Total (km)

#### Fórmula
```
Σ Haversine(pi, pi+1) para puntos GPS consecutivos válidos
```

#### Filtros Aplicados
- Zona Madrid: 40.15°-40.8°N, -4.1°--3.3°E
- Satélites >= 4 o null
- Saltos <= 10 km entre puntos consecutivos
- Rebotes GPS (velocidad > 160 km/h) excluidos
- Puntos inválidos (lat=0, lon=0) excluidos

#### Fuente de Datos
gpsMeasurement (tabla GPS)

#### Cálculo Paso a Paso
1. Obtener 164640 puntos GPS de 140 sesiones
2. Filtrar puntos:
   - Inválidos: 0
   - Fuera de Madrid: 4854
   - Satélites insuficientes: 1833
   - Rebotes GPS: 115
   - Saltos >10km: 12
   - Válidos: 157838
3. Calcular distancia con Haversine entre puntos consecutivos válidos
4. Sumar todas las distancias: 2687.80 km

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 2687.80 |
| Endpoint | 2886.50 |
| Base de Datos | 2721.65 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | -198.70 | -6.88% |
| Raw vs BD | -33.85 | -1.24% |
| Endpoint vs BD | 164.85 | 6.06% |

#### Validación
⚠️ **Problemas detectados:**
- ⚠️ Diferencia >2% entre cálculo raw (2687.80 km) y endpoint (2886.50 km): -6.88%

---

### Horas de Conducción

#### Fórmula
```
Σ duración(segmentos con clave 2, 3, 5) recortados al rango de fechas
```

#### Filtros Aplicados
- Solo segmentos con clave 2 (Emergencia en movimiento), 3 (Emergencia parado), 5 (Fuera de parque sin rotativo)
- Segmentos recortados al rango de fechas (clipDurationToRange)
- Solo segmentos que se solapan con el período

#### Fuente de Datos
operational_state_segments (tabla de segmentos operacionales)

#### Cálculo Paso a Paso
1. Obtener 3373 segmentos operacionales
2. Filtrar solo claves 2, 3, 5 (tiempo fuera de parque)
3. Recortar duración de cada segmento al rango de fechas
4. Sumar duraciones:
   - Clave 2: 4.94 h
   - Clave 3: 17.06 h
   - Clave 5: 12.83 h
5. Total: 34.83 horas (125394 segundos)

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 34.83 |
| Endpoint | 35.50 |
| Base de Datos | 34.83 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | -0.67 | -1.88% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 0.67 | 1.92% |

#### Validación
✅ **✅ Horas promedio por día: 1.12 h/día (razonable)**

---

### Velocidad Promedio (km/h)

#### Fórmula
```
distancia_km / horas_conduccion
```

#### Filtros Aplicados
- Usa distancia calculada desde GPS con todos los filtros
- Usa horas de conducción desde segmentos (claves 2+3+5)

#### Fuente de Datos
Derivado de Distancia y Horas de Conducción

#### Cálculo Paso a Paso
1. Obtener distancia: 2687.80 km
2. Obtener horas de conducción: 34.83 h
3. Calcular: 2687.80 / 34.83 = 77.17 km/h

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 77.17 |
| Endpoint | 81.20 |
| Base de Datos | 77.17 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | -4.03 | -4.97% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 4.03 | 5.23% |

#### Validación
✅ **✅ Velocidad promedio: 77.17 km/h (razonable para vehículo de emergencia)**

---

### Porcentaje Rotativo (%)

#### Fórmula
```
(muestras_ON_fuera_parque × 15s) / tiempo_fuera_parque × 100
```

#### Filtros Aplicados
- Solo muestras con state === "1" o state === "2" (rotativo ON)
- Solo muestras dentro de segmentos fuera de parque (claves 2, 3, 5)
- Intervalo fijo de 15 segundos por muestra

#### Fuente de Datos
rotativoMeasurement (muestras rotativo) filtrado por operational_state_segments

#### Cálculo Paso a Paso
1. Obtener 19386 muestras rotativo
2. Distribución de estados:
   - Estado 0: 11334 muestras
   - Estado 1: 8052 muestras
3. Filtrar muestras ON (state === "1" || state === "2")
4. Filtrar muestras dentro de segmentos fuera de parque (2177 segmentos)
5. Muestras ON fuera de parque: 4768
6. Tiempo rotativo: 4768 × 15s = 71520s
7. Tiempo fuera de parque: 125394s
8. Porcentaje: (71520 / 125394) × 100 = 57.04%

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 57.04 |
| Endpoint | 56.90 |
| Base de Datos | 57.04 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | 0.14 | 0.24% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | -0.14 | -0.24% |

#### Validación
✅ **✅ Porcentaje rotativo: 57.04% (razonable)**

---

### Salidas de Emergencia

#### Fórmula
```
COUNT(segmentos con clave === 2) que se solapan con el rango de fechas
```

#### Filtros Aplicados
- Solo segmentos con clave 2 (Emergencia en movimiento)
- Segmentos que se solapan con el rango de fechas (startTime < to && endTime > from)

#### Fuente de Datos
operational_state_segments (tabla de segmentos operacionales)

#### Cálculo Paso a Paso
1. Obtener segmentos con clave 2 (emergencia)
2. Filtrar segmentos que se solapan con el rango de fechas
3. Contar segmentos: 293

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 293.00 |
| Endpoint | 299.00 |
| Base de Datos | 293.00 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | -6.00 | -2.01% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 6.00 | 2.05% |

#### Validación
⚠️ **Problemas detectados:**
- ⚠️ Diferencia >5 entre cálculo raw (293) y endpoint (299): -6

---

### Eventos de Estabilidad

#### Fórmula
```
COUNT(stability_events) agrupado por severity
```

#### Filtros Aplicados
- Solo eventos de sesiones en el período
- Clasificación por severity: CRITICAL/GRAVE, MODERADA, LEVE

#### Fuente de Datos
stability_events (tabla de eventos de estabilidad)

#### Cálculo Paso a Paso
1. Obtener eventos de estabilidad de 140 sesiones
2. Total eventos: 34
3. Clasificar por severity:
   - Graves/Críticos: 0
   - Moderados: 0
   - Leves: 34

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 34.00 |
| Endpoint | 34.00 |
| Base de Datos | 34.00 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | 0.00 | 0.00% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 0.00 | 0.00% |

#### Validación
✅ **Sin problemas detectados**

---

### Clave 0 - TALLER

#### Fórmula
```
Σ duración(segmentos con clave 0) recortados al rango de fechas
```

#### Filtros Aplicados
- Solo segmentos con clave 0
- Segmentos recortados al rango de fechas
- Solo segmentos que se solapan con el período

#### Fuente de Datos
operational_state_segments

#### Cálculo Paso a Paso
1. Obtener segmentos con clave 0
2. Filtrar segmentos que se solapan con el rango de fechas
3. Recortar duración de cada segmento al rango
4. Sumar duraciones: 0.00 horas
5. Contar segmentos: 0

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 0.00 |
| Endpoint | 0.00 |
| Base de Datos | 0.00 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | 0.00 | 0.00% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 0.00 | 0.00% |

#### Validación
✅ **Sin problemas detectados**

---

### Clave 1 - PARQUE

#### Fórmula
```
Σ duración(segmentos con clave 1) recortados al rango de fechas
```

#### Filtros Aplicados
- Solo segmentos con clave 1
- Segmentos recortados al rango de fechas
- Solo segmentos que se solapan con el período

#### Fuente de Datos
operational_state_segments

#### Cálculo Paso a Paso
1. Obtener segmentos con clave 1
2. Filtrar segmentos que se solapan con el rango de fechas
3. Recortar duración de cada segmento al rango
4. Sumar duraciones: 13.35 horas
5. Contar segmentos: 1196

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 13.35 |
| Endpoint | 13.35 |
| Base de Datos | 13.35 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | 0.00 | 0.00% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 0.00 | 0.00% |

#### Validación
✅ **Sin problemas detectados**

---

### Clave 2 - EMERGENCIA (en movimiento)

#### Fórmula
```
Σ duración(segmentos con clave 2) recortados al rango de fechas
```

#### Filtros Aplicados
- Solo segmentos con clave 2
- Segmentos recortados al rango de fechas
- Solo segmentos que se solapan con el período

#### Fuente de Datos
operational_state_segments

#### Cálculo Paso a Paso
1. Obtener segmentos con clave 2
2. Filtrar segmentos que se solapan con el rango de fechas
3. Recortar duración de cada segmento al rango
4. Sumar duraciones: 4.94 horas
5. Contar segmentos: 293

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 4.94 |
| Endpoint | 4.94 |
| Base de Datos | 4.94 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | 0.00 | 0.00% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 0.00 | 0.00% |

#### Validación
✅ **Sin problemas detectados**

---

### Clave 3 - EMERGENCIA (parado)

#### Fórmula
```
Σ duración(segmentos con clave 3) recortados al rango de fechas
```

#### Filtros Aplicados
- Solo segmentos con clave 3
- Segmentos recortados al rango de fechas
- Solo segmentos que se solapan con el período

#### Fuente de Datos
operational_state_segments

#### Cálculo Paso a Paso
1. Obtener segmentos con clave 3
2. Filtrar segmentos que se solapan con el rango de fechas
3. Recortar duración de cada segmento al rango
4. Sumar duraciones: 17.06 horas
5. Contar segmentos: 1802

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 17.06 |
| Endpoint | 17.06 |
| Base de Datos | 17.06 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | 0.00 | 0.00% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 0.00 | 0.00% |

#### Validación
✅ **Sin problemas detectados**

---

### Clave 5 - FUERA DE PARQUE (sin rotativo)

#### Fórmula
```
Σ duración(segmentos con clave 5) recortados al rango de fechas
```

#### Filtros Aplicados
- Solo segmentos con clave 5
- Segmentos recortados al rango de fechas
- Solo segmentos que se solapan con el período

#### Fuente de Datos
operational_state_segments

#### Cálculo Paso a Paso
1. Obtener segmentos con clave 5
2. Filtrar segmentos que se solapan con el rango de fechas
3. Recortar duración de cada segmento al rango
4. Sumar duraciones: 12.83 horas
5. Contar segmentos: 82

#### Comparación de Valores
| Fuente | Valor |
|--------|-------|
| Datos Crudos | 12.83 |
| Endpoint | 12.83 |
| Base de Datos | 12.83 |

#### Diferencias
| Comparación | Diferencia | Porcentaje |
|-------------|------------|------------|
| Raw vs Endpoint | 0.00 | 0.00% |
| Raw vs BD | 0.00 | 0.00% |
| Endpoint vs BD | 0.00 | 0.00% |

#### Validación
✅ **Sin problemas detectados**

---

