# Política de Precisión: Límites de Velocidad

**Fecha:** 2026-02-27  
**Contexto:** Evaluación interna de bomberos. Los falsos positivos son inaceptables.

---

## 1. Principio rector

> Si el límite o el matching son dudosos, NO debe contar como violación evaluable.

---

## 2. confidenceScore (0–1)

Puntuación numérica que combina la fiabilidad del límite y del matching.

| Factor | Peso | Criterio |
|--------|------|----------|
| Fuente del límite | 0.4 | OSM_TAG=1.0, INFERRED_DEFAULT=0.5, UNKNOWN=0.2 |
| Consistencia temporal | 0.3 | Límite estable en ventana 8–12 s |
| Estabilidad de vía | 0.3 | Mismo segmento/vía en ≥80% de puntos del episodio |

### Cálculo
```
confidenceScore = (peso_fuente * score_fuente) + (peso_temporal * score_temporal) + (peso_via * score_via)
```

### Valores por limitSource
| limitSource | score_fuente |
|-------------|--------------|
| osm (maxspeed explícito en OSM) | 1.0 |
| heuristic (inferido por velocidad) | 0.5 |
| default / fallback | 0.2 |

---

## 3. reviewStatus

| Valor | Condición | Uso en evaluación |
|-------|-----------|-------------------|
| EVALUABLE | confidenceScore ≥ 0.7, duración ≥ 8 s, puntos ≥ 5, exceso ≥ 5 km/h | Cuenta para evaluación |
| DUDOSA | confidenceScore 0.4–0.7 o límite 20 aislado | Revisión manual antes de evaluar |
| DESCARTADA | confidenceScore < 0.4, duración < 8 s, exceso < 5 km/h, o dentro de geocerca | No cuenta |

---

## 4. Reglas mínimas

### 4.1 Histeresis (sticky limit)
Si el límite cambia puntualmente (ej. 20 → 50 → 20 en 2 s), mantener el límite anterior durante **5 s** antes de aceptar el nuevo. Evita flip-flops por ruido de matching.

### 4.2 Duración mínima
Episodio ≥ **8–12 s** para ser evaluable. Episodios más cortos se marcan DUDOSA o DESCARTADA.

### 4.3 Puntos mínimos
≥ **5 puntos GPS** con exceso en el episodio. Menos puntos → DUDOSA o DESCARTADA.

### 4.4 Tolerancia de velocidad
No marcar exceso si `excess < 5` km/h (ruido de sensor/GPS). Solo excesos ≥ 5 km/h se consideran.

---

## 5. Detector "20 sospechoso"

Cuando el límite 20 aparece de forma aislada:
- < 5 puntos con límite 20
- < 8 s de duración con límite 20
- Límite 20 no persiste en ventana temporal

→ Marcar como **DUDOSA**. Requiere verificación manual antes de evaluar.

---

## 6. Limitación OSM-only (sin Valhalla)

**Sin map-matching real (Valhalla u otro), en Madrid centro NO se garantiza precisión alta.**

- El matching por proximidad espacial puede asignar puntos GPS a vías equivocadas (calles paralelas, túneles, rebote GPS).
- OSM puede tener datos incompletos o incorrectos (maxspeed ausente, highway mal clasificado).
- Para máxima precisión, se recomienda instalar Valhalla y usar trace_attributes.

---

## 7. Resumen de criterios

| Criterio | Umbral |
|----------|--------|
| Tolerancia exceso | ≥ 5 km/h |
| Duración mínima episodio | ≥ 8 s |
| Puntos mínimos episodio | ≥ 5 |
| confidenceScore EVALUABLE | ≥ 0.7 |
| Histeresis límite | 5 s |
