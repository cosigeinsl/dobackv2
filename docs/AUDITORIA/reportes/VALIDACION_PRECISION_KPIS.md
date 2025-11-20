# 🔍 VALIDACIÓN DE PRECISIÓN: ¿Los KPIs Coinciden con la Realidad?

**Fecha**: 2025-11-18  
**Objetivo**: Validar que los valores calculados por el sistema coinciden con los valores REALES

---

## 🎯 PREGUNTA FUNDAMENTAL

> **Si tuvieran un resumen real de km recorridos de ese mes, ¿sería igual a lo que calcula nuestro sistema?**

---

## 📋 PLAN DE VALIDACIÓN

### 1. DISTANCIA TOTAL (km)

#### ❓ Pregunta
**¿La distancia calculada por el sistema coincide con la distancia REAL recorrida por el vehículo?**

#### 🔍 Validación Necesaria

**A. Comparar con archivos originales GPS**
- Si hay archivos GPS originales, calcular distancia desde esos archivos
- Comparar con `matchedDistance` en base de datos
- Comparar con distancia calculada por el sistema

**B. Verificar pérdida de datos**
- ¿Se están filtrando puntos GPS válidos que deberían contarse?
- ¿Los filtros (Madrid, satélites, saltos) están eliminando datos reales?
- ¿Hay segmentos de ruta que se están perdiendo?

**C. Verificar adición de datos falsos**
- ¿Se están contando saltos GPS como distancia real?
- ¿Se están contando rebotes GPS como distancia real?
- ¿Hay puntos GPS duplicados que inflan la distancia?

**D. Validación con datos conocidos**
- Si hay una ruta conocida (ej: de A a B = X km), verificar que el sistema calcula X km
- Comparar con odómetro del vehículo (si está disponible)
- Comparar con rutas conocidas en Google Maps

#### 📊 Métricas a Validar
- **Distancia desde archivos GPS originales** vs **Distancia calculada por sistema**
- **Número de puntos GPS originales** vs **Número de puntos GPS procesados**
- **Segmentos de ruta perdidos** (gaps en el tiempo)
- **Segmentos de ruta falsos** (saltos, rebotes)

---

### 2. EVENTOS DE ESTABILIDAD

#### ❓ Pregunta
**¿Los eventos detectados por el sistema coinciden con los eventos REALES que ocurrieron?**

#### 🔍 Validación Necesaria

**A. Comparar con archivos originales de estabilidad**
- Si hay archivos de estabilidad originales, contar eventos desde esos archivos
- Comparar con eventos en `stability_events` en base de datos
- Verificar que no se están perdiendo eventos

**B. Verificar detección correcta**
- ¿Se están detectando TODOS los eventos con SI < 0.50?
- ¿Se están clasificando correctamente por severidad (grave, moderada, leve)?
- ¿Hay eventos que se están duplicando o contando múltiples veces?

**C. Verificar falsos positivos**
- ¿Se están generando eventos que no deberían existir?
- ¿Hay eventos con SI inválido o fuera de rango?
- ¿Se están contando eventos durante tiempo en parque/taller?

**D. Validación con datos conocidos**
- Si hay un evento conocido (ej: frenada brusca a las 10:00), verificar que el sistema lo detecta
- Comparar con registros manuales de incidentes (si existen)
- Verificar que eventos graves se detectan correctamente

#### 📊 Métricas a Validar
- **Eventos desde archivos originales** vs **Eventos en base de datos**
- **Eventos detectados** vs **Eventos esperados** (si hay registro manual)
- **Falsos positivos** (eventos que no deberían existir)
- **Falsos negativos** (eventos que deberían existir pero no se detectan)

---

### 3. TIEMPO DE CONDUCCIÓN

#### ❓ Pregunta
**¿El tiempo de conducción calculado coincide con el tiempo REAL que el vehículo estuvo fuera de parque?**

#### 🔍 Validación Necesaria

**A. Comparar con registros operacionales**
- Si hay registros manuales de salidas/entradas, comparar tiempos
- Verificar que los segmentos operacionales (claves 2, 3, 5) coinciden con la realidad
- Comparar con logs del sistema de rotativo (si existe)

**B. Verificar cobertura temporal**
- ¿Hay gaps en el tiempo que no están cubiertos por ningún segmento?
- ¿Hay segmentos que se solapan incorrectamente?
- ¿Se están contando segmentos que no deberían existir?

**C. Validación con datos conocidos**
- Si hay un registro de "salida a las 10:00, regreso a las 12:00", verificar que el sistema calcula 2 horas
- Comparar con duración total de sesiones GPS
- Verificar que tiempo en parque/taller no se cuenta como tiempo de conducción

#### 📊 Métricas a Validar
- **Tiempo desde registros operacionales** vs **Tiempo calculado por sistema**
- **Gaps temporales** (tiempo no cubierto por segmentos)
- **Solapamientos** (tiempo contado múltiples veces)
- **Cobertura** (% de tiempo cubierto por segmentos)

---

### 4. % ROTATIVO

#### ❓ Pregunta
**¿El porcentaje de rotativo calculado coincide con el porcentaje REAL que el rotativo estuvo encendido?**

#### 🔍 Validación Necesaria

**A. Comparar con muestras rotativo originales**
- Si hay archivos de rotativo originales, contar muestras ON desde esos archivos
- Comparar con muestras en `rotativo_measurements` en base de datos
- Verificar que no se están perdiendo muestras

**B. Verificar filtrado correcto**
- ¿Solo se cuentan muestras durante tiempo fuera de parque?
- ¿Se están contando muestras ON en parque/taller (que no deberían contarse)?
- ¿Se están perdiendo muestras válidas?

**C. Validación con datos conocidos**
- Si hay un registro de "rotativo ON de 10:00 a 11:00", verificar que el sistema lo detecta
- Comparar con logs del sistema de rotativo (si existe)
- Verificar que el porcentaje es razonable (0-100%)

#### 📊 Métricas a Validar
- **Muestras ON desde archivos originales** vs **Muestras ON en base de datos**
- **Tiempo rotativo calculado** vs **Tiempo rotativo esperado**
- **Muestras perdidas** (muestras válidas que no se procesaron)
- **Muestras falsas** (muestras que no deberían existir)

---

### 5. VELOCIDAD PROMEDIO

#### ❓ Pregunta
**¿La velocidad promedio calculada coincide con la velocidad promedio REAL del vehículo?**

#### 🔍 Validación Necesaria

**A. Comparar con velocidades desde GPS originales**
- Calcular velocidad promedio desde archivos GPS originales
- Comparar con velocidad promedio calculada por el sistema
- Verificar que no se están perdiendo puntos de velocidad válidos

**B. Verificar cálculo correcto**
- ¿La fórmula `distancia / tiempo` es correcta?
- ¿El tiempo usado es el correcto (tiempo fuera de parque, no solo movimiento)?
- ¿Se están filtrando velocidades inválidas (rebotes)?

**C. Validación con datos conocidos**
- Si hay una ruta conocida (ej: 100 km en 2 horas = 50 km/h), verificar que el sistema calcula 50 km/h
- Comparar con velocidades máximas registradas
- Verificar que la velocidad promedio es razonable (< 100 km/h para vehículo de bomberos)

#### 📊 Métricas a Validar
- **Velocidad desde GPS originales** vs **Velocidad calculada por sistema**
- **Puntos de velocidad perdidos** (puntos válidos que se filtraron)
- **Velocidades falsas** (rebotes, saltos que inflan la velocidad)

---

## 🛠️ HERRAMIENTAS DE VALIDACIÓN

### Script 1: Comparar Distancia con Archivos Originales
```typescript
// Leer archivos GPS originales
// Calcular distancia desde archivos
// Comparar con matchedDistance en BD
// Comparar con distancia calculada por sistema
```

### Script 2: Comparar Eventos con Archivos Originales
```typescript
// Leer archivos de estabilidad originales
// Contar eventos desde archivos
// Comparar con eventos en stability_events
// Identificar eventos perdidos o falsos
```

### Script 3: Validar Cobertura Temporal
```typescript
// Obtener todos los segmentos operacionales
// Detectar gaps (tiempo no cubierto)
// Detectar solapamientos (tiempo contado múltiples veces)
// Calcular cobertura (% de tiempo cubierto)
```

### Script 4: Validar Muestras Rotativo
```typescript
// Leer archivos rotativo originales
// Contar muestras ON desde archivos
// Comparar con muestras en rotativo_measurements
// Verificar filtrado (solo fuera de parque)
```

---

## 📊 REPORTE DE VALIDACIÓN

### Estructura del Reporte

```markdown
# VALIDACIÓN DE PRECISIÓN - DOBACK028 Octubre 2025

## 1. DISTANCIA TOTAL
- Distancia desde archivos GPS originales: X.XX km
- Distancia en matchedDistance (BD): Y.YY km
- Distancia calculada por sistema: Z.ZZ km
- Diferencia: ±A.AA km (±B.BB%)
- ✅/❌ Coincide con realidad

## 2. EVENTOS DE ESTABILIDAD
- Eventos desde archivos originales: X
- Eventos en stability_events (BD): Y
- Eventos calculados por sistema: Z
- Eventos perdidos: A
- Falsos positivos: B
- ✅/❌ Coincide con realidad

## 3. TIEMPO DE CONDUCCIÓN
- Tiempo desde registros operacionales: X horas
- Tiempo calculado por sistema: Y horas
- Gaps temporales: Z horas
- Cobertura: A%
- ✅/❌ Coincide con realidad

## 4. % ROTATIVO
- Muestras ON desde archivos originales: X
- Muestras ON en BD: Y
- Tiempo rotativo calculado: Z horas
- Tiempo rotativo esperado: A horas
- ✅/❌ Coincide con realidad

## 5. VELOCIDAD PROMEDIO
- Velocidad desde GPS originales: X km/h
- Velocidad calculada por sistema: Y km/h
- Diferencia: ±Z km/h
- ✅/❌ Coincide con realidad
```

---

## ✅ CRITERIOS DE ÉXITO

### Distancia
- ✅ Diferencia < 5% con archivos originales
- ✅ No hay segmentos de ruta perdidos significativos
- ✅ No hay segmentos falsos (saltos, rebotes)

### Eventos
- ✅ Todos los eventos reales se detectan
- ✅ No hay falsos positivos significativos
- ✅ Clasificación por severidad es correcta

### Tiempo
- ✅ Cobertura > 95% (tiempo cubierto por segmentos)
- ✅ Gaps < 5% del tiempo total
- ✅ No hay solapamientos significativos

### Rotativo
- ✅ Diferencia < 10% con archivos originales
- ✅ Solo se cuentan muestras durante tiempo fuera de parque
- ✅ No se pierden muestras válidas

### Velocidad
- ✅ Diferencia < 10% con GPS originales
- ✅ Velocidad promedio razonable (< 100 km/h)
- ✅ No hay rebotes que inflen la velocidad

---

## 🚨 ACCIONES SI NO COINCIDEN

1. **Identificar la causa**:
   - ¿Filtros demasiado restrictivos?
   - ¿Procesamiento incorrecto de archivos?
   - ¿Pérdida de datos en la carga?

2. **Corregir el problema**:
   - Ajustar filtros si son demasiado restrictivos
   - Corregir procesamiento si hay errores
   - Re-procesar archivos si hay pérdida de datos

3. **Re-validar**:
   - Ejecutar validación nuevamente
   - Verificar que ahora coincide con la realidad

---

**Estado**: Plan de validación creado. Pendiente de ejecución con datos reales.

