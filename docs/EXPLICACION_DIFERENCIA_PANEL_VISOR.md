# 🔍 Explicación: Diferencia entre Panel de Control y Visor de Formación

## 📊 Situación Actual

**Panel de Control muestra:** `238s = 0d:00h:03m` para Clave 2  
**Visor de Formación muestra:** `352s = 0d:00h:05m` para Clave 2  
**Diferencia:** `114 segundos` (1 minuto 54 segundos)

## 🔍 Análisis de los Segmentos de Clave 2

Según el script de verificación, hay **4 segmentos** de Clave 2 para el día `2025-12-07`:

### Segmento 1 (El problemático)
- **Start:** `2025-12-06T23:58:04.000Z` (6 de diciembre, 23:58:04)
- **End:** `2025-12-06T23:59:18.000Z` (6 de diciembre, 23:59:18)
- **Duración completa:** `74 segundos`
- **Duración recortada al día 07/12:** `0 segundos` ❌

**¿Por qué 0 segundos?**
- El segmento **termina** en `23:59:18` del día 6
- El día 07/12 empieza en `00:00:00` del día 7
- Como el segmento termina **ANTES** de que empiece el día 7, no hay parte del segmento dentro del día 7
- Por lo tanto, se recorta a 0 segundos

### Segmento 2
- **Start:** `2025-12-06T23:59:20.000Z` (6 de diciembre, 23:59:20)
- **End:** `2025-12-07T00:02:04.000Z` (7 de diciembre, 00:02:04)
- **Duración completa:** `164 segundos`
- **Duración recortada al día 07/12:** `124 segundos` ✅
  - Solo cuenta desde `00:00:00` (inicio del día 7) hasta `00:02:04`

### Segmento 3
- **Start:** `2025-12-07T00:02:09.000Z`
- **End:** `2025-12-07T00:02:21.000Z`
- **Duración completa:** `12 segundos`
- **Duración recortada al día 07/12:** `12 segundos` ✅

### Segmento 4
- **Start:** `2025-12-07T08:25:45.000Z`
- **End:** `2025-12-07T08:27:27.000Z`
- **Duración completa:** `102 segundos`
- **Duración recortada al día 07/12:** `102 segundos` ✅

## 📐 Diferencia en la Lógica de Cálculo

### 🎯 Panel de Control (`kpiTimelineService`)

**Lógica: RECORTE AL DÍA**
1. Obtiene segmentos que se **solapan** con el rango del día:
   - `startTime < dateToExclusive` Y
   - `(endTime IS NULL OR endTime > dateFrom)`
2. Para cada segmento, **recorta** al rango del día:
   ```typescript
   clippedStart = max(segmentStart, dateFrom)
   clippedEnd = min(segmentEnd, dateToExclusive)
   duration = clippedEnd - clippedStart
   ```
3. Solo cuenta el tiempo que está **dentro** del día

**Resultado para Clave 2:**
- Segmento 1: `0s` (termina antes del día)
- Segmento 2: `124s` (solo la parte dentro del día)
- Segmento 3: `12s` (completo dentro del día)
- Segmento 4: `102s` (completo dentro del día)
- **TOTAL: 238 segundos** ✅

### 📋 Visor de Formación (`calcularTiemposPorClave`)

**Lógica: FILTRADO POR START TIME**
1. Filtra segmentos por `startTime`:
   ```sql
   WHERE "startTime" >= dateFrom 
   AND "startTime" <= dateTo
   ```
2. Suma la **duración COMPLETA** de cada segmento (sin recortar)
3. No importa si el segmento empezó antes o termina después

**Resultado para Clave 2:**
- Segmento 1: `0s` (no se incluye porque `startTime < dateFrom`)
- Segmento 2: `164s` (duración completa, aunque empezó antes)
- Segmento 3: `12s` (duración completa)
- Segmento 4: `102s` (duración completa)
- **TOTAL: 278 segundos** ❌ (pero muestra 352s...)

## 🤔 ¿Por qué el Visor muestra 352s?

El Visor de Formación muestra `352s`, que es la suma de **TODOS** los segmentos de Clave 2 de las sesiones, **sin ningún filtro de fecha**:

- Segmento 1: `74s` (completo)
- Segmento 2: `164s` (completo)
- Segmento 3: `12s` (completo)
- Segmento 4: `102s` (completo)
- **TOTAL: 352 segundos**

Esto sugiere que el Visor de Formación está usando una lógica diferente que:
1. Obtiene TODOS los segmentos de las sesiones (sin filtrar por fecha)
2. Suma las duraciones completas sin recortar

## ✅ ¿Cuál es el Correcto?

**El Panel de Control es el CORRECTO** porque:

1. **Recorta al día:** Solo cuenta el tiempo que está dentro del rango del día consultado
2. **Es más preciso:** Si consultas el día 07/12, solo deberías ver el tiempo de ese día
3. **Es consistente:** Si un segmento cruza medianoche, solo cuenta la parte del día consultado

**El Visor de Formación es INCORRECTO** porque:

1. **No recorta:** Suma duraciones completas aunque parte del segmento esté fuera del día
2. **Puede incluir tiempo de otros días:** Si un segmento empezó el día anterior, cuenta todo el segmento
3. **No es preciso para consultas por día:** Muestra tiempo que no corresponde al día consultado

## 🔧 Recomendación

El Visor de Formación debería usar la **misma lógica que el Panel de Control** (`kpiTimelineService`) para ser consistente. Actualmente está usando `calcularTiemposPorClave` que no recorta los segmentos al rango de fechas.

## 📝 Ejemplo Visual

```
Día 6 de diciembre          Día 7 de diciembre
23:58 ──────────────────── 00:00 ──────────────────── 00:02 ────
       [Segmento 1]              [Segmento 2]
       74s completo               164s completo
       
Panel de Control:
- Segmento 1: 0s (termina antes del día 7)
- Segmento 2: 124s (solo desde 00:00 hasta 00:02)
Total: 124s ✅

Visor de Formación:
- Segmento 1: 0s (no se incluye, startTime < dateFrom)
- Segmento 2: 164s (duración completa)
Total: 164s ❌ (pero muestra 352s porque incluye todos los segmentos)
```
