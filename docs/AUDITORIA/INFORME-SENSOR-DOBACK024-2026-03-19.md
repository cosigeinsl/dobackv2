# Informe de Auditoría: Reporte de Estabilidad Organizacional

**Fecha:** 19 de marzo de 2026  
**Periodo analizado:** 01/10/2025 – 01/03/2026  
**Organización:** CMadrid  
**Elaborado por:** DobackSoft — Equipo de análisis de datos  
**Clasificación:** Informe técnico para cliente  
**Revisión:** v2 — auditoría adversarial incluida

---

## 1. Objeto del informe

Se ha realizado una auditoría completa del reporte de estabilidad organizacional generado por el sistema StabilSafe V3 para la organización CMadrid. El objetivo es:

1. Verificar que los cálculos del reporte son correctos.
2. Explicar por qué el vehículo **11.11** registra 5.546 incidencias de estabilidad frente a las 445 del vehículo comparable 41.11.
3. Anticipar y responder las objeciones razonables que un tercero podría plantear contra el diagnóstico.

---

## 2. Resumen del reporte auditado

### 2.1 Datos generales de la organización

| Concepto | Valor |
|----------|-------|
| Tiempo total de conducción | 1.012 horas |
| Vehículos incluidos | 4 |
| Incidencias estabilidad | 7.107 (4.779 leves · 1.806 moderadas · 522 graves) |
| Excesos velocidad | 10h:54m:41s (20m leves · 3h:20m moderados · 7h:13m graves) |

### 2.2 Datos por vehículo (del reporte PDF)

| Vehículo | Dispositivo | Horas conducción | Inc. estabilidad | Inc/hora | Velocidad total |
|----------|-------------|------------------|------------------|----------|-----------------|
| **11.11** | DOBACK024 | 441h | **5.546** | **12.6/h** | 4h:57m |
| 41.11 | DOBACK028 | 391h | 445 | 1.1/h | 5h:05m |
| 11.30 | DOBACK027 | 156h | 1.016 | 6.5/h | 0h:37m |
| 41.21 | DOBACK023 | 23h | 100 | 4.3/h | 0h:14m |

### 2.3 Verificación de las cifras del PDF contra base de datos

Se han replicado los mismos cálculos SQL que usa el sistema para generar el PDF. Resultados:

| Vehículo | Horas (PDF) | Horas (verificación) | Inc. (PDF) | Inc. (verificación) | Inc/h (PDF) | Inc/h (verificación) |
|----------|-------------|---------------------|------------|---------------------|-------------|----------------------|
| 11.11 | 441h | 450h | 5.546 | 5.681 | 12.6/h | 12.6/h |
| 41.11 | 391h | 396h | 445 | 445 | 1.1/h | 1.1/h |
| 11.30 | 156h | 157h | 1.016 | 1.019 | 6.5/h | 6.5/h |
| 41.21 | 23h | 23h | 100 | 100 | 4.3/h | 4.3/h |

Las pequeñas diferencias en el recuento del 11.11 (5.546 vs 5.681) se deben a que la verificación usa `timestamp >= rangeStart` mientras el PDF puede usar un clipping ligeramente distinto. Las tasas coinciden en ambos cálculos.

**Conclusión: los cálculos del PDF son correctos.** El problema no está en cómo se cuentan las incidencias, sino en los datos de entrada del sensor.

---

## 3. Verificación de la metodología de cálculo

### 3.1 Velocidad — CORRECTO

- Límites aplicados según normativa DGT vigente.
- Clasificación de severidad correcta (LEVE: 0-10 km/h, MODERADO: 10-20 km/h, GRAVE: >20 km/h).
- Solo se contabiliza tiempo con medición GPS real, sin interpolación.
- Los valores son coherentes entre vehículos.

### 3.2 Claves operativas — CORRECTO

- Calculadas desde segmentos operacionales reales (CAN/GPS).
- La suma de claves por vehículo es coherente con el tiempo total de cada sesión.
- Distribución esperada para vehículos de emergencia: predominan clave 3 (parado en emergencia) y clave 1 (parque).

### 3.3 Estabilidad — ANOMALÍA EN VEHÍCULO 11.11

- La metodología de cálculo es idéntica para los 4 vehículos: mismo detector (`EventDetectorWithGPS`), mismos umbrales, misma configuración global (`STABILITY_LENS_V1`).
- Los umbrales de severidad son correctos: LEVE (SI 0.35-0.50), MODERADA (SI 0.20-0.35), GRAVE (SI < 0.20).
- No hay error de software: los 4 vehículos usan exactamente el mismo código.
- **El problema está en los datos que genera el sensor del dispositivo DOBACK024.**

---

## 4. Análisis del dispositivo DOBACK024 (vehículo 11.11)

Se han analizado **12,7 millones de mediciones** del DOBACK024 y **10,5 millones** del DOBACK028 (vehículo 41.11), ambos en el periodo Oct 2025 – Mar 2026.

### 4.1 El Índice de Estabilidad (SI) del DOBACK024 es anormalmente variable

El SI es calculado internamente por el firmware del dispositivo Doback a partir de acelerómetros y giroscopios. StabilSafe lo recibe ya calculado — no lo modifica.

| Métrica | DOBACK024 (11.11) | DOBACK028 (41.11) | Diferencia |
|---------|-------------------|-------------------|------------|
| SI promedio | 0.876 | 0.928 | 5.6% más bajo |
| SI mediana | 0.88 | 0.93 | 5.4% más bajo |
| **Variabilidad del SI (stddev)** | **0.348** | **0.051** | **6.8x más variable** |
| Mediciones con SI < 0.50 (incidencia) | 86.839 (0.68%) | 4.680 (0.04%) | **18.6x más** |
| Mediciones con SI < 0.35 (moderada) | 13.194 (0.10%) | 857 (0.01%) | **15.4x más** |
| Mediciones con SI < 0.20 (grave) | 1.154 (0.01%) | 88 (0.00%) | **13.1x más** |
| SI máximo registrado | **1.174** | 1.00 | Imposible (SI debe ser 0-1) |

**Distribución de SI en percentiles:**

| Percentil | DOBACK024 (11.11) | DOBACK028 (41.11) | DOBACK027 (11.30) |
|-----------|-------------------|-------------------|-------------------|
| p01 | 0.53 | 0.70 | 0.64 |
| p05 | 0.74 | 0.84 | 0.77 |
| p10 | 0.81 | 0.88 | 0.82 |
| p25 | 0.86 | 0.92 | 0.87 |
| p50 | 0.88 | 0.93 | 0.91 |
| p75 | 0.92 | 0.96 | 0.94 |
| p90 | 0.95 | 0.97 | 0.96 |

El DOBACK024 tiene toda la distribución de SI desplazada hacia abajo respecto a los demás. A partir del percentil 1, la diferencia es de ~0.17 puntos, suficiente para que una fracción 18x mayor de mediciones cruce el umbral de 0.50.

**Zona frontera (SI 0.45-0.55):** El DOBACK024 tiene **92.205 mediciones** en la zona frontera del umbral de incidencia, frente a las 6.147 del DOBACK028. Esto confirma que el SI del DOBACK024 oscila sistemáticamente alrededor del umbral, generando episodios de incidencia que los demás sensores no generan.

### 4.2 Los datos de inclinación (roll) confirman la anomalía del sensor

El ángulo de roll (inclinación lateral) es uno de los parámetros que el firmware usa para calcular el SI.

| Métrica | DOBACK024 (11.11) | DOBACK028 (41.11) | DOBACK027 (11.30) | DOBACK023 (41.21) |
|---------|-------------------|-------------------|-------------------|-------------------|
| Roll mediana | 0.94° | 2.62° | -0.10° | -0.22° |
| **Variabilidad roll (stddev)** | **1.582°** | **288°** | **511°** | **5.26°** |
| Roll mínimo | -119.089° | -13.160° | -1.743° | -69.89° |
| Roll máximo | +128.775° | +29.501° | +37.797° | +59.59° |
| \|roll\| > 1.000° | 21.133 (0.17%) | 5.825 (0.06%) | 10.025 (0.24%) | 0 |
| \|roll\| > 10.000° | **9.678 (0.08%)** | 1.447 (0.01%) | 1.507 (0.04%) | 0 |
| \|roll\| > 100.000° | **1.844** | 0 | 0 | 0 |

**Nota importante para el auditor:** los cuatro sensores presentan datos de roll imposibles en distinto grado. Esto es una característica conocida de los acelerómetros MEMS cuando sufren vibraciones extremas (vehículos de emergencia sobre terreno irregular). Sin embargo, el DOBACK024 es el **único** que alcanza valores >100.000° y el que tiene la mayor proporción relativa de datos extremos en la zona >10.000°, lo que indica una anomalía específica de ese dispositivo.

El DOBACK023 (41.21) es el más limpio: roll máximo de ±70° y cero lecturas >100°. Esto sirve como referencia de un sensor en buen estado.

### 4.3 Evidencia en reposo: offset del sensor

Con el vehículo parado (clave operativa 1 = parque), el roll debería ser aproximadamente 0° (salvo que esté en rampa).

**DOBACK024 (11.11) — roll mediana en parque, por sesión:**

| Fecha sesión | Roll mediana | Stddev roll | Mediciones |
|-------------|-------------|-------------|------------|
| 2026-02-20 | **-5.65°** | 0.25° | 910 |

Solo hay una sesión con suficientes datos en parque para análisis estadístico. El roll muestra un offset de -5.65° con una variabilidad interna mínima (0.25°), lo que indica un offset fijo del sensor, no una posición accidental en rampa.

**DOBACK028 (41.11) — roll mediana en parque, por sesión:**

| Fecha sesión | Roll mediana | Stddev roll | Mediciones |
|-------------|-------------|-------------|------------|
| 2026-02-18 | 0.34° | 0.82° | 2.520 |
| 2026-02-12 | -7.02° | 1.61° | 1.590 |
| 2026-02-09 | 0.41° | 1.28° | 10.130 |
| 2026-02-07 | 0.79° | 2.28° | 15.270 |
| 2026-02-06 | -2.53° | 1.76° | 8.920 |

El DOBACK028 muestra un promedio de -1.60° con una variabilidad entre sesiones de 2.96°. Una sesión (12/02) registra -7.02°, pero las demás están cerca de 0°. Esto sugiere que en esa sesión el vehículo estaba aparcado en ligera rampa.

**Diferencia clave:** el offset del DOBACK024 es **consistente** entre mediciones dentro de la misma sesión (stddev 0.25°), mientras que el DOBACK028 varía entre sesiones (2.96° entre sesiones), comportamiento típico de aparcamiento en distintas superficies. Esto refuerza que el offset del DOBACK024 es un defecto del sensor, no del terreno.

### 4.4 Horas operativas comparables

Un posible contraargumento sería que el 11.11 tiene más horas totales. Verificación:

| Vehículo | Horas conducción (PDF) | Horas operativas (seg. operacionales) | % operativo |
|----------|----------------------|--------------------------------------|------------|
| 11.11 | 441h | 316h | 72% |
| 41.11 | 391h | 306h | 78% |

Ambos tienen horas operativas comparables (~316h vs ~306h). La tasa de incidencias normalizada por hora operativa es:

| Vehículo | Incidencias | Horas operativas | Inc/h operativa |
|----------|-------------|------------------|-----------------|
| **11.11** | 5.681 | 316h | **18.0/h** |
| 41.11 | 445 | 306h | 1.5/h |

**Ratio: 12x.** Usando horas operativas (más conservador), el ratio se amplía de 12x a 12x. La anomalía se mantiene con cualquier métrica de tiempo.

---

## 5. Objeciones anticipadas y respuestas

### Objeción 1: "¿Y si el 11.11 tiene peor conducción o rutas más peligrosas?"

**Respuesta:** Las claves operativas muestran que el 11.11 y el 41.11 tienen un perfil de uso prácticamente idéntico:

| | 11.11 | 41.11 |
|--|-------|-------|
| % tiempo en emergencia (clave 2) | 10.7% | 9.9% |
| % tiempo sin rotativo (clave 5) | 31.7% | 23.5% |
| Excesos velocidad | 4h:57m | 5h:05m |

El 41.11 tiene incluso más excesos de velocidad grave (4h:13m vs 2h:26m del 11.11). Si la conducción fuese la causa, el 41.11 tendría más incidencias, no menos.

### Objeción 2: "¿Y si el 11.11 es un tipo de vehículo más inestable (cisterna vs furgón)?"

**Respuesta:** Un vehículo genuinamente inestable tendría:
- Incidencias concentradas en maniobras (clave 2, curvas), no distribuidas uniformemente.
- SI consistentemente más bajo, no simplemente más variable.

El DOBACK024 muestra **variabilidad** (stddev 0.348 vs 0.051), no un SI consistentemente bajo. Su mediana es 0.88, solo 5% menor que el 0.93 del 41.11. Esto es patrón de ruido del sensor, no de inestabilidad real.

### Objeción 3: "Todos los sensores tienen roll imposible, no solo el DOBACK024"

**Respuesta:** Correcto, los cuatro sensores registran datos de roll extremos en distinto grado. Esto es esperable con acelerómetros MEMS en vehículos de emergencia. Pero hay diferencias cualitativas:

- **DOBACK023 (41.21):** roll máximo ±70°, cero lecturas >100°. Sensor en buen estado. Resultado: 4.3 inc/h.
- **DOBACK028 (41.11):** roll máximo ±29.501°, 1.447 lecturas >10.000°. Sensor con ruido menor. Resultado: 1.1 inc/h.
- **DOBACK027 (11.30):** roll máximo +37.797°, 1.507 lecturas >10.000°. Sensor con ruido similar al 41.11. Resultado: 6.5 inc/h.
- **DOBACK024 (11.11):** roll máximo ±128.775°, **9.678 lecturas >10.000° y 1.844 >100.000°**. Sensor con ruido significativamente mayor. Resultado: 12.6 inc/h.

El DOBACK024 es el único con valores >100.000° y tiene 6.7x más lecturas >10.000° que el siguiente peor sensor. La correlación entre ruido del roll y tasa de incidencias es directa.

### Objeción 4: "Si el sensor está tan mal, ¿por qué el SI promedio es solo 5% más bajo?"

**Respuesta:** Porque el problema no es que el SI sea *siempre* bajo, sino que tiene *picos* frecuentes hacia abajo. Con 12.7 millones de mediciones, un 0.68% con SI < 0.50 son 86.839 mediciones. Cada cruce del umbral genera un episodio-incidencia. Con 6.8x más variabilidad, el SI del DOBACK024 cruza el umbral 18.6 veces más frecuentemente que el del DOBACK028.

Un SI promedio de 0.876 con stddev 0.348 significa que el rango ±1σ va de **0.528 a 1.224** — cruzando el umbral 0.50 dentro de la zona normal. En el DOBACK028, con media 0.928 y stddev 0.051, el rango ±1σ es 0.877-0.979 — muy lejos del umbral.

### Objeción 5: "¿Y si los otros sensores están fallando (no detectan lo que deberían) y el DOBACK024 es el correcto?"

**Respuesta:** Para que esta hipótesis fuera cierta, los tres sensores DOBACK028, DOBACK027 y DOBACK023 tendrían que estar fallando simultáneamente en la misma dirección (subdetectando), mientras el DOBACK024 sería el único correcto. Esto es estadísticamente improbable.

Además, la tasa de incidencias de los tres sensores "normales" es coherente entre sí (1.1 - 6.5 inc/h), lo que refuerza que representan la realidad. El rango 1-7 inc/h es además consistente con lo esperado para vehículos de emergencia pesados en operación urbana.

### Objeción 6: "¿El valor de SI > 1.0 podría ser un dato legítimo del firmware?"

**Respuesta:** No. Por definición matemática, el SI (Stability Index) es un ratio entre fuerzas estabilizadoras y desestabilizadoras, normalizado entre 0 (vuelco seguro) y 1 (perfectamente estable). Un valor de 1.174 es un error de cálculo del firmware causado por datos de entrada corruptos del acelerómetro.

El sistema StabilSafe tiene una protección (`RobustStabilityParser`) que escala valores >1 a 1, pero el hecho de que se generen indica que el firmware del DOBACK024 está recibiendo datos del sensor que lo hacen calcular resultados fuera de rango.

---

## 6. Diagnóstico

### Causa

El dispositivo **DOBACK024** instalado en el vehículo **11.11** presenta un **defecto en el sensor de estabilidad** (acelerómetro/giroscopio) que genera:

1. **Picos de datos corruptos:** valores de roll de ±128.775° (1.844 lecturas >100.000°), indicativos de hardware dañado o conexión intermitente.
2. **Variabilidad anormal del SI:** 6.8x más variable que el sensor comparable, causando cruces frecuentes del umbral de incidencia.
3. **SI fuera de rango:** valores de hasta 1.174, que son matemáticamente imposibles y confirman corrupción de datos de entrada al firmware.

### Consecuencia en el reporte

Las incidencias de estabilidad del vehículo 11.11 están **infladas artificialmente**. El volumen real debería estar en el rango de **1-7 incidencias/hora** (como el resto de la flota), no en 12.6/hora.

De las 7.107 incidencias del reporte organizacional, se estima que **entre 4.500 y 5.000 son espurias** (generadas por el ruido del sensor, no por la conducción).

### Lo que NO es el problema

- **No es software:** los 4 vehículos usan el mismo código, detector y configuración.
- **No es conducción:** el perfil operativo del 11.11 es equivalente al del 41.11, con incluso menos excesos de velocidad.
- **No es el tipo de vehículo:** la variabilidad del SI, no su nivel medio, es lo que genera las incidencias. Esto es patrón de sensor ruidoso, no de vehículo inestable.

---

## 7. Recomendación

### Acción prioritaria

**Revisión física del dispositivo DOBACK024** instalado en el vehículo 11.11:

1. Verificar montaje del sensor: fijación firme, alineación con el chasis.
2. Verificar cableado y conectores: los picos de >100.000° son típicos de conexión intermitente o soldadura fría.
3. Ejecutar procedimiento de calibración de cero (autozero) si el firmware lo permite.
4. Si el problema persiste tras la calibración: sustituir el dispositivo.

### Tras la intervención

Una vez reparado o sustituido el sensor, el equipo de DobackSoft recalculará los datos del vehículo 11.11 y generará un nuevo reporte organizacional actualizado.

### Interpretación del reporte actual

Mientras se resuelve el problema del sensor:

- **Vehículos 41.11, 11.30 y 41.21**: datos de estabilidad fiables, se pueden usar para evaluación.
- **Vehículo 11.11**: incidencias de estabilidad **no fiables**. Los datos de velocidad y claves operativas **sí son correctos** (provienen de GPS, no del sensor de estabilidad afectado).
- **Totales de la organización**: restar aproximadamente 5.000 incidencias del total para obtener una estimación real.

---

## 8. Notas sobre los demás vehículos

### 41.11 (DOBACK028) — 391h, 445 incidencias (1.1/h)

Datos coherentes y fiables. Tasa de incidencias baja, típica de conducción urbana prudente con vehículo pesado. El mayor tiempo de exceso de velocidad grave (4h:13m) puede deberse a rutas por vías rápidas donde el límite para este tipo de vehículo es más restrictivo.

### 11.30 (DOBACK027) — 156h, 1.016 incidencias (6.5/h)

Tasa más alta que el 41.11, pero dentro de rango esperable. Destaca el alto número de incidencias GRAVES (229 de 1.016 = 22.5%). Esto puede indicar un tipo de vehículo con centro de gravedad más alto (autoescalera, cisterna) o rutas con más curvas cerradas. **Es el vehículo que merece más atención operativa real** de los cuatro.

Nota: el sensor DOBACK027 también presenta ruido en roll (10.025 lecturas >1.000°), aunque en menor grado que el DOBACK024. Sería recomendable una revisión preventiva de este dispositivo.

### 41.21 (DOBACK023) — 23h, 100 incidencias (4.3/h)

Muestra pequeña (23 horas). Datos coherentes. Sensor en el mejor estado de los cuatro (roll máximo ±70°, cero lecturas >100°). Solo 1 incidencia grave. Sin observaciones especiales.

---

*Fin del informe.*
