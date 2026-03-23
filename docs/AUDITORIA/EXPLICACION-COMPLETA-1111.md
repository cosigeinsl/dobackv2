# Explicación completa: qué le pasa al vehículo 11.11

## 1. ¿Qué le pasa?

El vehículo **11.11** (dispositivo DOBACK024) genera **muchas más incidencias de estabilidad** que el resto de la flota. En el periodo Oct 2025 – Mar 2026:

| Vehículo | Horas | Incidencias | Inc/h |
|----------|-------|-------------|-------|
| **11.11** | 441h | 5.681 | **12.6** |
| 41.11 | 391h | 445 | 1.1 |
| 11.30 | 156h | 1.019 | 6.5 |
| 41.21 | 23h | 100 | 4.3 |

El 11.11 tiene **12 veces más** incidencias por hora que el 41.11, con horas comparables.

---

## 2. ¿Le pasa siempre o a veces?

**En la mayoría de las sesiones.** Los datos muestran:

| Métrica | 11.11 | 41.11 |
|---------|-------|-------|
| Sesiones con ≥1 incidente | 418 (86%) | 48 (11%) |
| Sesiones con 0 incidentes | 66 (14%) | 389 (89%) |
| Media de incidentes por sesión (cuando hay) | 13.6 | 9.3 |

**Conclusión:** El 11.11 produce incidentes en **casi todas las sesiones**. El 41.11 casi no genera incidentes en la mayoría de sus sesiones. No es algo que ocurra solo en unas pocas sesiones malas; es un patrón sistemático.

Hay además **picos puntuales** de datos imposibles:
- **Nov 2025:** stddev(SI) ≈ 0,78 (muy alto) y 6.917 mediciones con \|roll\| > 10.000°
- **Feb 2026:** roll entre -119.089° y +110.782° (valores físicamente imposibles)
- El resto de meses tienen stddev(SI) ~0,07–0,08 y menos mediciones extremas

Es decir: hay un **problema crónico** (más incidentes en casi todas las sesiones) y **rachas agudas** (algunos meses o sesiones con datos muy corruptos).

---

## 3. ¿Por qué le pasa?

Hay dos niveles: **causa técnica** y **causa física**.

### A) Causa técnica (qué vemos en los datos)

1. **Valores de roll imposibles**  
   El sensor envía ángulos de inclinación de hasta ±128.000°. Un vehículo no puede inclinarse más de unos 45° sin volcar; esos valores son erróneos.

2. **SI muy variable**  
   El Índice de Estabilidad (SI) del 11.11 tiene stddev ≈ 0,35 frente a 0,05 del 41.11. Esa variabilidad hace que el SI cruce mucho el umbral 0,50 y se generen muchos episodios de incidente.

3. **Incidencias con el vehículo parado**  
   El 11.11 tiene ~2,3 incidencias/hora en parque, el 41.11 ~1,4. En parque no hay inestabilidad real; son falsos positivos del sensor.

### B) Causa física (hipótesis)

- **Sensor mal calibrado o defectuoso** en el dispositivo DOBACK024.
- **Conexión o cableado deficiente:** picos muy grandes (p.ej. roll ±120.000°) suelen asociarse a conexiones intermitentes.
- **Montaje incorrecto o suelto:** vibraciones o movimiento del sensor alteran las medidas.

El SI lo calcula el **firmware del dispositivo** a partir de acelerómetros y giroscopios. Si el sensor mide mal (roll erróneo), el SI también será incorrecto.

---

## 4. Dato importante de la investigación

Las **sesiones con más incidentes** (114, 106, 60, 57) **no** presentan mediciones con \|roll\| > 10.000°. Tienen roll máximo entre ~27° y 59°.

Eso indica que:

- Los incidentes no se deben solo a los picos extremos de roll.
- La **variabilidad del SI** y los cruces frecuentes del umbral 0,50 explican la mayoría de los incidentes.
- Los valores imposibles (roll > 100.000°) aparecen en otras sesiones y son una señal adicional de fallo del sensor, pero no la única causa.

---

## 5. Soluciones planteadas

### Solución 1: Suavizado EMA del SI (implementada)

**Qué hace:** Antes de detectar episodios, se suaviza el SI con una media móvil exponencial (ventana 7) para reducir ruido.

**Cuándo se aplica:** Solo cuando se detecta el patrón de sensor anómalo en la sesión (p.ej. stddev alto o roll extremo).

**Ventaja:** Si reparan el sensor, las sesiones futuras no disparan la anomalía y se deja de aplicar.

**Limitación:** Actúa sobre el síntoma (SI variable), no sobre la causa (sensor defectuoso).

---

### Solución 2: Filtrar mediciones con roll imposible (recomendada, no implementada)

**Qué hace:** Se descartan las mediciones con \|roll\| > 100° (o 1000°) antes de generar episodios.

**Por qué es mejor en teoría:** Elimina datos que sabemos que son imposibles. Criterio físico claro.

**Limitación:** En muchas sesiones “problemáticas” el roll no supera 10.000°, así que este filtro solo ayudaría en las sesiones con picos muy extremos.

---

### Solución 3: Combinación filtro de roll + EMA

**Qué hace:**  
1. Descartar mediciones con \|roll\| > 1000°.  
2. Aplicar EMA(7) al SI del resto de mediciones.  
3. Solo cuando se detecte el patrón de anomalía en la sesión.

**Ventaja:** Atiende tanto los picos imposibles como la variabilidad residual del SI.

---

### Solución real: revisión física del sensor

Ninguna corrección por software puede sustituir la revisión física del dispositivo:  
comprobar montaje, cableado, conectores y calibración; y sustituir el sensor si hace falta.

---

## 6. Resumen visual

```
Vehículo 11.11 (DOBACK024)
         │
         ▼
┌─────────────────────────────────┐
│  Sensor de estabilidad           │
│  (acelerómetro + giroscopio)     │
└─────────────────────────────────┘
         │
         │  Datos erróneos:
         │  • roll ±128.000° (imposible)
         │  • SI muy variable
         │
         ▼
┌─────────────────────────────────┐
│  Firmware Doback calcula SI      │
└─────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────┐
│  StabilSafe recibe mediciones    │
│  SI cruza umbral 0.50 muchas veces
└─────────────────────────────────┘
         │
         ▼
┌─────────────────────────────────┐
│  Miles de episodios → incidentes │
└─────────────────────────────────┘

SOLUCIÓN SOFTWARE: Suavizar SI (EMA) o filtrar roll imposible
SOLUCIÓN REAL: Reparar/sustituir el sensor
```
