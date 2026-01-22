# 💭 Opinión Técnica: Detector Event-Based vs Frame-Based

> **Fecha**: 2026-01-22  
> **Contexto**: Análisis de propuesta para cambiar de detector frame-based a event-based

---

## 🎯 Resumen Ejecutivo

**La propuesta es correcta y necesaria.** Mi implementación actual (ventana fija de 3 segundos) es una mejora, pero sigue siendo un "parche" sobre un modelo conceptualmente incorrecto. El cambio a **detector event-based con episodios** es la dirección correcta para DobackSoft.

---

## ✅ Por Qué la Propuesta es Correcta

### 1. El Problema Fundamental: Estamos Midiendo el Sensor, No el Suceso

**Situación actual (frame-based)**:
- 10 Hz = 10 muestras/segundo
- Cada muestra con SI < 0.50 genera un evento
- Una curva peligrosa de 4 segundos = **40 eventos**
- El sistema cuenta "lecturas del sensor", no "situaciones reales"

**Consecuencia**:
- Inflación de números (265 eventos leves = 265 muestras, no 265 situaciones)
- Pérdida de significado semántico
- Confusión en usuarios (formadores, jefes de flota)
- Reportes que no reflejan la realidad operativa

**Con detector event-based**:
- Una curva peligrosa de 4 segundos = **1 evento** (1 episodio)
- El sistema cuenta "situaciones de riesgo", no "muestras"
- Los números tienen significado real para el negocio

### 2. La Ventana Fija es una Aproximación, No una Solución

**Mi implementación (ventana 3s)**:
- ✅ Reduce duplicados
- ✅ Mejora la situación actual
- ⚠️ **Pero sigue siendo arbitraria**

**Problemas de ventana fija**:
- Puede juntar dos eventos distintos si están cerca (ej: frenada fuerte seguida de curva)
- Puede cortar un evento largo en trozos (curva de 7s → 2-3 eventos)
- No respeta la naturaleza del fenómeno físico

**Episodios por continuidad**:
- ✅ Respeta la naturaleza del evento (empieza cuando SI baja, termina cuando sube)
- ✅ Un evento largo = un evento (no varios trozos)
- ✅ Dos eventos cercanos = dos eventos (no uno fusionado)
- ✅ Modela la realidad física, no una convención temporal

### 3. La Canonicalización Actual es Insuficiente

**Mi implementación**:
- Elimina algunas redundancias (VUELCO_FRONTAL_CRITICO excluye VUELCO_FRONTAL)
- Pero no maneja contradicciones (VUELCO_LATERAL_DERECHA + IZQUIERDA)
- No tiene jerarquía clara por familia

**Problema**:
- Tipos contradictorios degradan la confianza
- Redundancias restantes siguen generando ruido
- No hay reglas claras de "dominancia"

**Canonicalización propuesta**:
- ✅ Reglas duras por familia (un solo nivel)
- ✅ Manejo de contradicciones (elige dominante)
- ✅ Jerarquía clara y determinista
- ✅ Resultado predecible y confiable

### 4. La Representación Actual No Captura la Riqueza del Episodio

**Mi implementación**:
- Solo guarda: timestamp (inicio ventana), type (CSV), SI mínimo
- No guarda: duración, fin del episodio, promedio, contexto

**Limitaciones**:
- No puedes saber cuánto duró el evento
- No puedes analizar patrones temporales
- No puedes hacer métricas de recurrencia
- No puedes reproducir el evento completo

**Representación propuesta**:
- ✅ episodeStartTs, episodeEndTs → duración clara
- ✅ siMin, siMinTs → punto crítico identificado
- ✅ siAvg (opcional) → severidad promedio del episodio
- ✅ samplesCount → trazabilidad
- ✅ types[] canónico → estructura, no string

**Beneficio**: Abre puerta a métricas inteligentes (duración, recurrencia, patrones)

---

## 🎯 Qué Hacer y Por Qué

### 1. Cambiar a Detector Event-Based (Episodios)

**QUÉ**: Identificar episodios de inestabilidad por continuidad (SI < umbral durante X tiempo), no por muestras individuales.

**POR QUÉ**:
- **Semántica correcta**: Un episodio = una situación, no una muestra
- **Números defendibles**: "265 eventos" significa "265 situaciones", no "265 muestras"
- **Confianza del usuario**: Los números tienen sentido para formadores y jefes de flota
- **Comparabilidad**: KPIs comparables entre vehículos, conductores, sesiones
- **Formación**: Un episodio cuenta una historia coherente (empieza, ocurre, termina)

**Riesgo**: Ninguno si se implementa bien. Solo mejora.

### 2. Usar Episodios por Continuidad, No Ventana Fija

**QUÉ**: Definir episodio cuando SI < umbral, cerrarlo cuando SI ≥ umbral durante X ms (histeresis).

**POR QUÉ**:
- **Respeta la física**: El evento empieza cuando empieza, termina cuando termina
- **Evita falsos merges**: Dos eventos cercanos no se fusionan
- **Evita cortes artificiales**: Un evento largo sigue siendo uno
- **Modela la realidad**: No es una convención temporal, es el fenómeno real

**Alternativa (si quieres empezar simple)**:
- Ventana fija 3s como Fase 1 (mejora inmediata)
- Episodios como Fase 2 (solución definitiva)

**Recomendación**: Ir directo a episodios. El esfuerzo adicional es mínimo y el beneficio es grande.

### 3. Canonicalización Estricta de Tipos

**QUÉ**: Reglas duras por familia (un solo nivel), manejo de contradicciones (elige dominante), jerarquía clara.

**POR QUÉ**:
- **Elimina ruido semántico**: No más tipos redundantes o contradictorios
- **Confianza**: El sistema parece coherente y determinista
- **Utilidad**: Los tipos son útiles para filtros, ranking, aprendizaje
- **Defendibilidad**: Los reportes son claros y justificables

**Reglas propuestas**:
- Un solo nivel por familia (SEVERA elimina BRUSCA)
- Un solo tipo por familia (FRONTAL_CRITICO elimina FRONTAL)
- Manejo de contradicciones (LATERAL_DERECHA vs IZQUIERDA → elige dominante)
- Coexistencia entre familias distintas (CURVA + DERIVA + ACELERACION ✅)

### 4. Representación Rica del Episodio

**QUÉ**: Guardar startTs, endTs, siMin, siMinTs, types[], typePrimary, samplesCount, metadata.

**POR QUÉ**:
- **Duración**: Saber cuánto duró el evento (métrica clave para formación)
- **Punto crítico**: Identificar el momento más peligroso (siMinTs)
- **Trazabilidad**: samplesCount permite validar y depurar
- **Estructura**: types[] es estructura, no string (mejor para análisis)
- **Compatibilidad**: type CSV para UI actual, types[] para futuro

**Beneficio adicional**: Abre puerta a métricas avanzadas (duración promedio, recurrencia, patrones temporales)

### 5. Idempotencia Fuerte con dedupeKey

**QUÉ**: Añadir dedupeKey calculado (sha1 de sessionId + episodeStartTs + episodeEndTs + typePrimary + detectorVersion).

**POR QUÉ**:
- **Evita duplicados**: Re-procesar sesión no genera duplicados
- **Trazabilidad**: Saber qué versión del detector generó el evento
- **Robustez**: Sistema más resistente a errores y reprocesamientos

**Alternativa (más simple)**: Upsert por (sessionId, timestamp, typePrimary), pero dedupeKey es más robusto.

---

## ⚖️ Comparación: Ventana Fija vs Episodios

| Aspecto | Ventana Fija 3s (Mi implementación) | Episodios (Propuesta) |
|---------|-----------------------------------|----------------------|
| **Simplicidad** | ✅ Más simple | ⚠️ Ligeramente más complejo |
| **Precisión semántica** | ⚠️ Aproximación | ✅ Modela realidad física |
| **Falsos merges** | ⚠️ Puede juntar eventos distintos | ✅ Respeta separación natural |
| **Cortes artificiales** | ⚠️ Puede cortar eventos largos | ✅ Respeta duración natural |
| **Duración del evento** | ❌ No disponible | ✅ Disponible (endTs - startTs) |
| **Confianza del usuario** | ⚠️ Mejor que antes, pero aún arbitrario | ✅ Totalmente coherente |
| **Métricas avanzadas** | ❌ Limitadas | ✅ Habilitadas (duración, recurrencia) |

**Conclusión**: Episodios es superior en todos los aspectos excepto simplicidad, y la diferencia de complejidad es mínima.

---

## 🎯 Recomendación Final

### Fase 1 (Inmediata): Mejoras a Mi Implementación Actual

**QUÉ hacer**:
1. ✅ Mantener ventana 3s (ya implementado)
2. ✅ Mejorar canonicalización (ya implementado, pero puede ser más estricto)
3. ✅ Añadir metadata rica (startTs, endTs, siMinTs, samplesCount)

**POR QUÉ**:
- Mejora inmediata sin riesgo
- Reduce duplicados significativamente
- Prepara el terreno para Fase 2

### Fase 2 (Recomendada): Cambio a Episodios

**QUÉ hacer**:
1. Cambiar agrupación de ventana fija a episodios por continuidad
2. Implementar histeresis (END_GAP_MS = 700ms)
3. Añadir cap de duración máxima (MAX_EPISODE_MS = 10s)
4. Añadir dedupeKey para idempotencia

**POR QUÉ**:
- Solución definitiva al problema
- Modela la realidad física correctamente
- Habilita métricas avanzadas
- Mejora confianza y utilidad del sistema

**Riesgo**: Bajo. Es una mejora, no un cambio de paradigma que rompa cosas.

---

## 💡 La Razón Principal (En Una Frase)

**Un sistema de formación necesita detectar "situaciones" (episodios), no "lecturas" (muestras), y eso mejora claridad, confianza, reporting y rendimiento sin perder el pico crítico.**

---

## 📊 Impacto Esperado

### Métricas de Éxito

**Después de implementar episodios**:
- ✅ % same-second duplicates: <10-15% (objetivo)
- ✅ eventsTotal: -60% a -85% (según conducción)
- ✅ minSI global: No cambia (no perdemos información crítica)
- ✅ Coverage: Todo pico crítico sigue teniendo evento asociado

### Beneficios de Negocio

1. **Formación**: Los números tienen sentido ("265 situaciones" vs "265 muestras")
2. **Reporting**: Reportes defendibles y comparables
3. **Confianza**: El sistema parece coherente y determinista
4. **Rendimiento**: Menos eventos = menos carga, mejor UX
5. **Métricas avanzadas**: Duración, recurrencia, patrones temporales

---

## 🎯 Conclusión

**La propuesta es correcta y necesaria.** Mi implementación actual es un paso en la dirección correcta, pero los episodios son la solución definitiva. 

**Recomendación**: Implementar episodios directamente. El esfuerzo adicional es mínimo comparado con el beneficio, y evita tener que hacer dos migraciones (ventana fija → episodios).

**Prioridad**: Alta. Esto afecta directamente la confianza del usuario y la utilidad del sistema para formación y reporting.
