# Investigación exhaustiva: Eventos de estabilidad

**Fecha:** 2026-03-11  
**Objetivo:** Documentar todos los hallazgos, edge cases, posibles bugs y comportamiento no obvio del sistema de eventos.

---

## 1. Episodios: lógica detallada

### 1.1 Cuándo se cierra un episodio

| Condición | Momento de evaluación | Efecto |
|-----------|------------------------|--------|
| **SI ≥ 0.50 durante 700 ms** | Cada muestra con SI ≥ threshold | Cierra episodio |
| **Duración ≥ 30 s** | Solo cuando se procesa una muestra con SI ≥ threshold | Fuerza cierre |
| **Fin de datos** | Al terminar el bucle | Cierra episodio abierto |

### 1.2 Comportamiento crítico: SI bajo continuo

**Si SI permanece < 0.50 durante 2 minutos sin interrupción:**
- Se genera **1 solo evento** (no se divide en varios)
- **MAX_EPISODE_MS (30 s) no se aplica** en ese caso
- Solo se evalúa cuando aparece una muestra con SI ≥ 0.50

**Motivo:** La comprobación `episodeDuration >= MAX_EPISODE_MS` está dentro del `else` (SI ≥ threshold). Si no hay muestras con SI alto, nunca se ejecuta.

### 1.3 Corrección en documentación

En `EventDetectorWithGPS.ts` línea 470 el comentario dice **"Máximo 10s"** pero `DEFAULT_MAX_EPISODE_MS = 30000` (30 s). **Error en el comentario.**

---

## 2. Con GPS vs Sin GPS: duplicados confirmados

### 2.1 División de muestras (DataCorrelationService)

- **estabilidadConGPS:** Muestras con GPS en ventana ±5 s **y** coordenadas válidas (lat/lon ≠ 0,0; rango España 35–45, -10–5)
- **estabilidadSinGPS:** Muestras sin GPS en ±5 s **o** GPS con (0,0) **o** GPS fuera de rango geográfico

Son **conjuntos disjuntos**: cada muestra va a uno u otro.

### 2.2 Episodios separados

Se llama a `buildEpisodes` dos veces:
1. Con `estabilidadConGPS` → episodios con coordenadas
2. Con `estabilidadSinGPS` → episodios sin coordenadas

### 2.3 Solapamiento temporal — CONFIRMADO

**Auditoría ejecutada (2026-03-11, 100 sesiones):**
- **8 sesiones** con eventos con GPS y sin GPS que se solapan en el tiempo (≤30 s)
- **13 pares** de solapamiento detectados
- **608** eventos con GPS, **369** eventos sin GPS en total

**Ejemplo real (sesión bc2eb397):**
- Evento con GPS: 22:16:16.500, lat/lon válidos
- Evento sin GPS: 22:15:57.500 (19 s antes)
- Mismo episodio de inestabilidad, doble conteo

### 2.4 Causa raíz

Cuando hay muestras intercaladas (unas con GPS, otras sin), `buildEpisodes` genera episodios distintos en cada flujo. Los límites `startTs`/`endTs` difieren → `dedupeKey` distinto → ambos se guardan.

### 2.5 Recomendaciones

| Opción | Esfuerzo | Estado |
|--------|----------|--------|
| **A. Priorizar con GPS** | Medio | ✅ **Implementado** (EventDetectorWithGPS, OVERLAP_PRIORITIZE_GPS_MS=30s) |
| **B. Fusionar antes de episodios** | Alto | Pendiente |
| **C. Filtrar en consultas** | Bajo | Pendiente |

### 2.6 Script de auditoría

```bash
npm run audit:eventos-duplicados-gps -- --sessions=100
npm run audit:eventos-duplicados-gps -- --days=7
```

---

## 3. Severidad y muestra representativa

### 3.1 Severidad

- **Origen:** `episodio.siMin` (SI mínimo del episodio)
- **Función:** `classifySeverityFromSI(episodio.siMin)`
- **Criterio:** El peor SI del episodio define la severidad

### 3.2 Muestra representativa

- **Selección:** La muestra con `timestamp === episodio.siMinTs`
- **Uso:** `lat`, `lon`, `speed`, `ax`, `ay`, `az`, `gx`, `gy`, `gz`, `roll`, etc.
- **Fallback:** `episodio.samples[0]` si no hay coincidencia exacta

### 3.3 Tipos de evento

- Se detectan tipos en **todas** las muestras del episodio
- Se acumulan en `todosLosTipos`
- Se aplica `canonicalizeTypes` para eliminar redundancias
- El `type` final es la unión de tipos canónicos separados por coma

---

## 4. dedupeKey e idempotencia

### 4.1 Fórmula

```ts
sha1(sessionId + startTs.getTime() + endTs.getTime() + tipoPrimary + DETECTOR_VERSION)
```

### 4.2 Cuándo cambia

- **startTs/endTs:** Si los límites del episodio cambian (p. ej. por cambios en correlación GPS)
- **tipoPrimary:** Si el tipo principal cambia tras canonicalización
- **DETECTOR_VERSION:** Si se actualiza la versión del detector

### 4.3 Implicación

En un reprocesamiento con datos o lógica distintos, el mismo “evento físico” puede tener otro `dedupeKey` y dar lugar a un **nuevo registro** en lugar de actualizar el existente.

---

## 5. Confianza (confidence)

### 5.1 Factores

| Factor | Impacto |
|--------|---------|
| gpsQuality (0–100%) | Hasta +0.15 |
| gpsProximity ≤5 s | +0.10 |
| gpsProximity ≤15 s | +0.05 |
| gpsProximity ≤30 s | +0.02 |
| SI validado | +0.05 |
| Satélites ≥8 | +0.03 |
| HDOP < 1.0 | +0.02 |
| GPS interpolado | -0.05 |
| Sin GPS | Base 0.6 en lugar de 0.7 |

### 5.2 Eventos sin GPS

- `gpsProximitySeconds = null`
- Base 0.6
- No se suman bonificaciones por proximidad ni calidad GPS

---

## 6. Rotativo

- **Ventana:** ±5 s desde el timestamp del evento
- **Fuente:** `rotativoMap` (de `gpsConRotativo`)
- **Problema:** Si el evento viene de `estabilidadSinGPS`, no hay puntos GPS; el mapa de rotativo se construye con GPS. Se usa `muestra.timestamp` para buscar, pero las muestras sin GPS pueden no tener un GPS cercano para rotativo.
- **Fallback:** `rotativoState = 0` (apagado) si no se encuentra en 5 s

---

## 7. Clasificación descriptiva

### 7.1 Tipos

- CURVA_RAPIDA
- PENDIENTE_LATERAL
- ROTONDA_GIRO_SOSTENIDO
- CONTRAMANILLAR_ZIGZAG
- BACHE_TERRENO_IRREGULAR
- COMBINACION_LEVE

### 7.2 Unidades de gz

- Si `max(|gz|) > 100` → se asume °/s y se convierte a rad para umbrales
- Umbral típico: 8 °/s o 8 rad/s según la unidad detectada

### 7.3 Uso en detección

- Solo `CURVA_RAPIDA` + `turnDirection` añade `CURVA_RAPIDA_DERECHA` o `CURVA_RAPIDA_IZQUIERDA`
- El resto de tipos descriptivos no generan tipos de evento adicionales

---

## 8. Lente (Lens)

### 8.1 Valores por defecto (LensService)

```ts
episodeGapMs: 700
maxEpisodeMs: 30000
thresholds.event: 0.50
thresholds.grave: 0.20
thresholds.moderada: 0.35
thresholds.leve: 0.50
```

### 8.2 Origen

- Por organización: `Lens` con `organizationId` e `isDefault: true`
- Global: `Lens` con `organizationId: null` e `isDefault: true`
- Si no hay lente en BD, se usa configuración por defecto en código

---

## 9. Resumen de hallazgos

| # | Hallazgo | Tipo | Acción sugerida |
|---|----------|------|-----------------|
| 1 | MAX_EPISODE_MS solo se aplica al salir del episodio | Comportamiento | Documentar; valorar dividir episodios largos en el bucle |
| 2 | Comentario "Máximo 10s" incorrecto (real: 30 s) | Bug doc | Corregir comentario |
| 3 | Posibles eventos duplicados (con/sin GPS) en mismo tramo | Riesgo | Valorar fusión o prioridad con GPS |
| 4 | dedupeKey puede variar entre reprocesamientos | Diseño | Aceptable; documentar |
| 5 | Rotativo en eventos sin GPS puede ser 0 por defecto | Limitación | Documentar |

---

## 10. Referencias

- `EventDetectorWithGPS.ts` líneas 346–444 (`buildEpisodes`)
- `EventDetectorWithGPS.ts` líneas 718–950 (procesamiento de episodios)
- `DataCorrelationService.ts` líneas 489–536 (división con/sin GPS)
- `LensService.ts` (configuración por defecto)
- `docs/AUDITORIA/COMPENDIO_EVENTOS_ESTABILIDAD.md`
