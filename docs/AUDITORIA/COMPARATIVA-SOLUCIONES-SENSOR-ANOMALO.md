# Comparativa teórica: soluciones para sensor anómalo

**Objetivo:** Reducir incidencias espurias del DOBACK024 sin afectar sensores sanos ni enmascarar episodios reales.

**Restricciones:** No modificar datos crudos; corrección en creación de eventos; debe adaptarse si el sensor se repara.

---

## Métodos de corrección evaluados

### 1. Suavizado EMA del SI (implementado)

**Qué hace:** Antes de buildEpisodes, aplica EMA(SI, ventana=7) a las mediciones. El SI suavizado cruza menos el umbral 0.50.

| Criterio | Evaluación |
|----------|------------|
| **Selectividad** | Alta si detectamos anomalía por sesión. Solo aplica donde hay ruido. |
| **Riesgo de enmascarar incidentes reales** | Medio. Una caída real de SI de 0.9→0.3 se atenúa; episodios genuinos pueden acortarse o perderse. |
| **Simplicidad** | Alta. Una sola pasada lineal. |
| **Basado en evidencia** | Parcial. Reduce variabilidad, pero el SI viene del firmware (usa roll); no atacamos la causa (roll corrupto). |
| **Adaptabilidad** | Alta. Detección por sesión → si reparan, deja de aplicar. |

**Conclusión:** Buen equilibrio. Funciona en la práctica, pero trata el síntoma (SI variable) no la causa (roll corrupto).

---

### 2. Filtrar/descartar mediciones con roll imposible

**Qué hace:** Antes de buildEpisodes, eliminar o marcar como "no evento" las mediciones donde |roll| > 45° (o 100°, 1000°). Esas muestras no entran en episodios.

| Criterio | Evaluación |
|----------|------------|
| **Selectividad** | Alta. Solo afecta a mediciones con roll absurdo; sensores sanos casi no tienen. |
| **Riesgo de enmascarar** | Bajo. Un valor de roll 120.000° es imposible; descartarlo no oculta nada real. |
| **Simplicidad** | Alta. Un `if (Math.abs(m.roll) > 45) continue` antes de acumular en episodio. |
| **Basado en evidencia** | **Muy alto.** Ataca la causa: el roll corrupto. El SI del firmware depende de roll; si el roll es basura, el SI también. |
| **Adaptabilidad** | Alta. Si el sensor mejora, habrá menos descartes. |

**Limitación:** El SI ya viene calculado por el firmware. Descartar la medición hace que no genere episodio, pero no "repara" el SI. Si una medición tiene roll 120.000° y SI 0.45, descartarla evita el episodio espurio. Es la opción más directa y fundamentada.

**Conclusión:** Teóricamente superior. Elimina datos que sabemos son erróneos (físicamente imposibles).

---

### 3. Filtro mediana en lugar de EMA

**Qué hace:** Sustituir EMA por mediana móvil de ventana N. La mediana es más robusta a picos puntuales.

| Criterio | Evaluación |
|----------|------------|
| **Selectividad** | Igual que EMA si usamos la misma detección de anomalía. |
| **Riesgo de enmascarar** | Ligeramente menor que EMA. Un pico aislado no desplaza la mediana tanto. |
| **Simplicidad** | Media. Requiere ordenar ventana en cada paso (más coste que EMA). |
| **Basado en evidencia** | Similar a EMA. |

**Conclusión:** Mejor que EMA frente a picos aislados, pero más coste. Para ruido continuo (como DOBACK024), la diferencia puede ser pequeña.

---

### 4. Filtrar episodios a posteriori (post-buildEpisodes)

**Qué hace:** Construir episodios normal. Luego, descartar episodios que cumplan "contienen medición con |roll| > X" o "SI mínimo del episodio coincide con medición con roll extremo".

| Criterio | Evaluación |
|----------|------------|
| **Selectividad** | Alta. Solo elimina episodios "contaminados". |
| **Riesgo de enmascarar** | Bajo si el criterio es estricto (roll > 1000°). Un episodio real no tendría roll 120.000°. |
| **Simplicidad** | Media. Requiere inspeccionar cada episodio. |
| **Basado en evidencia** | Alto. Descartamos episodios con datos imposibles. |

**Conclusión:** Equivalente en espíritu a (2), pero actúa a nivel episodio. Puede ser más conservador: si un episodio tiene 50 muestras y solo 1 con roll 120.000°, ¿descartamos todo el episodio? Con (2) esa medición no hubiera generado episodio de todas formas si el umbral está en la apertura. La lógica es más compleja.

---

### 5. Ponderación por confianza (sin eliminar)

**Qué hace:** Cada evento se guarda con un `confidence` (0-1) según calidad del sensor en esa sesión. Los reportes pueden mostrar "X eventos (Y de alta confianza)" o ponderar por confianza.

| Criterio | Evaluación |
|----------|------------|
| **Selectividad** | No corrige; solo informa. |
| **Riesgo de enmascarar** | Cero. No se pierde información. |
| **Simplicidad** | Baja. Requiere cambiar reportes, agregaciones, dashboards. |
| **Basado en evidencia** | Alto. Transparente. |

**Conclusión:** No resuelve el problema del cliente (informe con miles de incidencias). Solo añade matiz. Útil como complemento, no como solución única.

---

### 6. Umbral adaptativo por vehículo

**Qué hace:** Para vehículos con sensor anómalo, subir el umbral de episodio de 0.50 a 0.45 (solo abre episodio si SI < 0.45). Menos cruces = menos episodios.

| Criterio | Evaluación |
|----------|------------|
| **Selectividad** | Alta. |
| **Riesgo de enmascarar** | **Alto.** Incidentes reales con SI 0.46–0.50 no se contarían. |
| **Simplicidad** | Alta. |
| **Basado en evidencia** | Bajo. Cambiamos la definición de "incidente" de forma arbitraria. |

**Conclusión:** Peligroso. Podría ocultar episodios reales en la zona 0.45–0.50.

---

### 7. Deduplicación temporal (legacy)

**Qué hace:** Si dos episodios del mismo tipo están separados < 3 s, fusionarlos en uno. Reduce conteo por micro-fluctuaciones.

| Criterio | Evaluación |
|----------|------------|
| **Selectividad** | Baja. Afecta a todos los vehículos. |
| **Riesgo de enmascarar** | Medio. Dos incidentes reales muy cercanos se contarían como uno. |
| **Simplicidad** | Media. |
| **Basado en evidencia** | Bajo. Es heurística. |

**Conclusión:** Útil como refuerzo, no como solución principal. El problema del 11.11 no son episodios muy cercanos, sino muchos episodios en total.

---

### 8. Eliminar mediciones con SI > 1 o SI < 0

**Qué hace:** El SI debe estar en [0, 1]. Valores fuera son error. Descartar esas mediciones antes de buildEpisodes.

| Criterio | Evaluación |
|----------|------------|
| **Selectividad** | Solo afecta a mediciones con SI imposible. El 11.11 tiene SI hasta 1.17. |
| **Riesgo de enmascarar** | Muy bajo. SI > 1 es error. |
| **Simplicidad** | Alta. |
| **Basado en evidencia** | Muy alto. Matemáticamente imposible. |

**Conclusión:** Complemento obvio. Debe hacerse de todas formas (el parser ya tiene lógica para SI > 1).

---

## Ranking teórico

| Puesto | Método | Razón |
|--------|--------|-------|
| 1 | **Filtrar mediciones con \|roll\| imposible** | Ataca la causa. Elimina datos que sabemos que son erróneos. Sin suposiciones sobre SI. |
| 2 | **EMA (actual)** | Funciona, selectivo, validado. Trata el síntoma pero es práctico. |
| 3 | **Filtrar episodios con roll extremo** | Similar a (1) a nivel episodio. Algo más complejo. |
| 4 | **Mediana móvil** | Mejor frente a picos, más coste. Alternativa a EMA. |
| 5 | **Confianza / ponderación** | No corrige, solo informa. Complemento. |
| 6 | **Deduplicación temporal** | Refuerzo, no solución principal. |
| 7 | **Descartar SI fuera de [0,1]** | Debe hacerse siempre. Complemento. |
| 8 | **Umbral adaptativo** | Riesgoso. No recomendable. |

---

## Recomendación teórica

**La mejor solución teórica** es la combinación:

1. **Filtrar mediciones con |roll| > 100°** (o 1000° según sensibilidad): elimina la causa directa del SI corrupto.
2. **Suavizado EMA(7)** como segunda línea: reduce variabilidad residual.
3. **Descartar SI ∉ [0, 1]**: higiene básica.
4. **Detección por sesión** para aplicar (1)+(2) solo cuando hay anomalía.

El filtro de roll es más "honesto" porque no inventamos valores (como hace el suavizado); simplemente no usamos mediciones que sabemos que son incorrectas. El EMA sigue siendo útil para variabilidad alta sin roll extremo en cada medición.

**Implementación:** ✅ Implementado en `EventDetectorWithGPS.ts`: función `filterRollImpossible()` descarta mediciones con |roll| > 1000° antes de aplicar EMA.
