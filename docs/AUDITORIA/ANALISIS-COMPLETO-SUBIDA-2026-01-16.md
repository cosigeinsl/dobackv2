# 🔍 ANÁLISIS COMPLETO DE SUBIDA - 16 de Enero 2026

## 📊 RESUMEN EJECUTIVO

**Fecha de análisis**: 2026-01-16  
**Log analizado**: `backend_20260116_145240.log`  
**Sesiones procesadas**: 3  
**Eventos generados**: 1,009

---

## 🚨 PROBLEMAS CRÍTICOS ENCONTRADOS

### 1. ⚠️ EVENTOS CON SI ≥ 0.50 (PROBLEMA CRÍTICO)

**Hallazgo**: Se generaron **19 eventos con SI ≥ 0.50**, lo cual **NO DEBERÍA PASAR**.

**Evidencia**:
- Sesión `35d2d8dc...`: 315 eventos generados
- Solo 296 mediciones tienen SI < 0.50
- **19 eventos tienen SI ≥ 0.50** (fuera del rango permitido)

**Causa raíz**:
En `EventDetectorWithGPS.ts`, algunos tipos de eventos se detectan **SIN restricción de SI**:

```typescript
// ❌ PROBLEMA: Se detecta sin verificar SI < 0.50
if (Math.abs(muestra.gx) > 45) {
    tipos.push('DERIVA_PELIGROSA');
}

// ❌ PROBLEMA: Se detecta sin verificar SI < 0.50
if (Math.abs(muestra.gz) > 1000) {
    tipos.push('ZONA_INESTABLE');
}

// ❌ PROBLEMA: Se detecta sin verificar SI < 0.50
if (muestra.ay > 5.0) {
    tipos.push('ACELERACION_SEVERA');
}
```

**Impacto**:
- Eventos generados incorrectamente
- Estadísticas distorsionadas
- Violación de la regla M3.1 (solo eventos cuando SI < 0.50)

**Solución propuesta**:
- **TODOS los eventos deben requerir SI < 0.50**
- Los tipos adicionales (DERIVA_PELIGROSA, etc.) son etiquetas, no eventos independientes
- Solo se generan eventos cuando `severidad !== null` (SI < 0.50)

---

### 2. ⚠️ ERRORES DE ESCALA DETECTADOS

**Hallazgo**: Se detectaron **16 advertencias de "POSIBLE ERROR DE ESCALA"** en el log.

**Evidencia**:
- El parser verifica cada 100 mediciones que `az` esté cerca de 9.81 m/s²
- Si la diferencia es > 3.0 m/s², se marca como error de escala
- En la sesión analizada: 14.74% de valores fuera del rango ±3.0 m/s²

**Análisis**:
- `az` promedio: 9.447 m/s² (diferencia: 0.363 m/s²) ✅ **CORRECTO**
- Rango de `az`: 4.125 - 11.921 m/s²
- Valores fuera de rango: 1,474 de 10,000 muestreados (14.74%)

**Interpretación**:
- El promedio está correcto (cerca de 9.81 m/s²)
- Los valores fuera de rango son **NORMALES** durante movimientos del vehículo
- La advertencia se activa cada 100 mediciones, no por cada valor individual
- **Posible falsos positivos** durante aceleraciones/desaceleraciones

**Recomendación**:
- Ajustar umbral de validación física a ±5.0 m/s² (más tolerante)
- O cambiar validación a ventana móvil más amplia (500 mediciones)
- Documentar que valores fuera de rango son normales durante movimiento

---

### 3. 📊 ANÁLISIS DE EVENTOS GENERADOS

**Distribución de eventos**:
- **Total**: 1,009 eventos
- **GRAVE**: 35 (3.5%)
- **MODERADA**: 163 (16.2%)
- **LEVE**: 811 (80.4%)

**Ratio de eventos por sesión**:
- Sesión 1 (`15d44117...`): 659 eventos / 35,003 mediciones = **1.88%**
- Sesión 2 (`a329bcf9...`): 35 eventos / 35,859 mediciones = **0.10%**
- Sesión 3 (`35d2d8dc...`): 315 eventos / 42,468 mediciones = **0.74%**

**Interpretación**:
- ✅ **Los ratios son BAJOS** (0.10% - 1.88%), lo cual es correcto
- ✅ **99.18% de mediciones tienen SI ≥ 0.50** (normal, sin eventos)
- ⚠️ **Sesión 1 tiene ratio más alto** (1.88%) - revisar si es normal para esa sesión

**¿Por qué hay 1,009 eventos si el ratio es bajo?**
- **Respuesta**: Hay **MUCHAS mediciones** (113,330 en total)
- Con 35,000+ mediciones por sesión, es normal tener cientos de eventos
- El ratio de 1.88% es razonable para una sesión con actividad

---

### 4. 🔍 ANÁLISIS DE TIPOS DE EVENTOS

**Tipos más comunes**:
1. `DERIVA_PELIGROSA,RIESGO_VUELCO_FRONTAL,VUELCO_FRONTAL_CRITICO,ACELERACION_SEVERA,ZONA_INESTABLE`: 286 eventos (90.8%)
2. `DERIVA_PELIGROSA,RIESGO_VUELCO_FRONTAL,VUELCO_FRONTAL_CRITICO,ACELERACION_SEVERA`: 17 eventos (5.4%)

**Observaciones**:
- ✅ Es normal tener múltiples tipos por evento (etiquetas adicionales)
- ⚠️ La mayoría de eventos tienen 5 tipos simultáneos
- Esto sugiere que los umbrales de detección pueden ser demasiado sensibles

**Umbrales actuales**:
- `DERIVA_PELIGROSA`: `Math.abs(gx) > 45` °/s
- `ACELERACION_SEVERA`: `ay > 5.0` m/s²
- `ZONA_INESTABLE`: `Math.abs(gz) > 1000` °/s
- `RIESGO_VUELCO_FRONTAL`: `si > sif` (si SIF disponible)
- `VUELCO_FRONTAL_CRITICO`: `sif < 0.17`

**Recomendación**:
- Revisar si estos umbrales son apropiados
- Considerar aumentar umbrales si hay demasiados eventos

---

### 5. 📊 ANÁLISIS DE SI EN MEDICIONES

**Distribución de SI** (113,330 mediciones):
- 🔴 GRAVE (SI < 0.20): 33 (0.03%)
- 🟠 MODERADA (0.20 ≤ SI < 0.35): 141 (0.12%)
- 🟡 LEVE (0.35 ≤ SI < 0.50): 759 (0.67%)
- 🟢 NORMAL (SI ≥ 0.50): 112,397 (99.18%)

**Valores de SI**:
- Mínimo: 0.0800
- Máximo: 1.0000
- Promedio: 0.9072
- Mediana: 0.9400

**Interpretación**:
- ✅ **SI está correctamente normalizado** (rango 0-1)
- ✅ **99.18% de mediciones son normales** (SI ≥ 0.50)
- ✅ **No hay problemas de escala en SI** (no hay valores > 1 o negativos)

---

### 6. ⚠️ SESIONES RECHAZADAS

**Sesión 4 rechazada**: Falta archivo ESTABILIDAD (requerido)
- Sin GPS disponible
- No se procesó (filtrada antes de crear)
- ✅ **Comportamiento esperado**

---

## 🔧 CORRECCIONES PROPUESTAS

### Corrección 1: Forzar SI < 0.50 para TODOS los eventos

**Archivo**: `backend/src/services/EventDetectorWithGPS.ts`

**Problema**: Algunos tipos de eventos se detectan sin verificar SI < 0.50

**Solución**: Mover la detección de tipos adicionales DENTRO del bloque que ya verifica SI < 0.50

```typescript
// ✅ CORRECTO: Solo detectar tipos adicionales si ya pasó la validación de SI
if (!severidad) {
    continue; // SI ≥ 0.50, no generar evento
}

// ✅ AHORA: Todos los tipos adicionales están dentro del bloque SI < 0.50
const tipos: string[] = [];
// ... detección de tipos ...
```

---

### Corrección 2: Ajustar validación de escala

**Archivo**: `backend/src/services/parsers/RobustStabilityParser.ts`

**Problema**: Validación demasiado estricta (diferencia > 3.0 m/s²)

**Solución**: Aumentar umbral o cambiar a ventana más amplia

```typescript
// Opción A: Aumentar umbral
if (Math.abs(avgAz - 9.81) > 5.0) { // Antes: 3.0

// Opción B: Ventana más amplia
if (mediciones.length > 0 && mediciones.length % 500 === 0) { // Antes: 100
```

---

### Corrección 3: Mejorar logging de errores de escala

**Archivo**: `backend/src/services/parsers/RobustStabilityParser.ts`

**Problema**: Advertencias sin contexto suficiente

**Solución**: Agregar más información en el log

```typescript
logger.warn('⚠️ POSIBLE ERROR DE ESCALA DETECTADO', {
    avgAz: avgAz.toFixed(3),
    esperado: 9.81,
    diferencia: (avgAz - 9.81).toFixed(3),
    mediciones: mediciones.length,
    mensaje: 'az debería estar cerca de 9.81 m/s² en condiciones normales',
    // ✅ NUEVO: Contexto adicional
    rangoAz: {
        min: Math.min(...recent.map(m => m.az)),
        max: Math.max(...recent.map(m => m.az))
    },
    puedeSerNormal: 'Valores fuera de rango pueden ser normales durante movimiento del vehículo'
});
```

---

## 📋 RECOMENDACIONES FINALES

### 1. ✅ CORRECCIÓN INMEDIATA: Eventos con SI ≥ 0.50
- **Prioridad**: ALTA
- **Acción**: Corregir lógica de detección para que TODOS los eventos requieran SI < 0.50
- **Impacto**: Eliminará eventos incorrectos

### 2. ⚠️ REVISIÓN: Errores de escala
- **Prioridad**: MEDIA
- **Acción**: Ajustar umbral de validación o documentar que es normal
- **Impacto**: Reducirá falsos positivos

### 3. 📊 MONITOREO: Ratio de eventos
- **Prioridad**: BAJA
- **Acción**: Monitorear si ratios > 2% son normales
- **Impacto**: Mejorará comprensión del sistema

### 4. 🔍 REVISIÓN: Umbrales de detección
- **Prioridad**: MEDIA
- **Acción**: Revisar si umbrales actuales son apropiados
- **Impacto**: Puede reducir número de eventos si son demasiado sensibles

---

## ✅ CONCLUSIONES

1. **Sistema funcionando correctamente en general**
   - SI está bien normalizado
   - Ratios de eventos son bajos (0.10% - 1.88%)
   - Errores de escala son mayormente falsos positivos

2. **Problema crítico encontrado**
   - 19 eventos con SI ≥ 0.50 (no deberían existir)
   - Causa: tipos adicionales detectados sin verificar SI

3. **Mejoras recomendadas**
   - Corregir lógica de detección de eventos
   - Ajustar validación de escala
   - Mejorar logging de advertencias

---

**Fecha de creación**: 2026-01-16  
**Autor**: Sistema de análisis automático
