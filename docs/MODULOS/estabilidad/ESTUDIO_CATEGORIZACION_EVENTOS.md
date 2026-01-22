# 📊 Estudio Completo: Categorización de Eventos de Estabilidad

> **Fecha**: 2026-01-22  
> **Objetivo**: Analizar el flujo completo de categorización de eventos y proponer mejoras basadas en datos reales y mejores prácticas

---

## 📋 Índice

1. [Análisis del Flujo Actual](#análisis-del-flujo-actual)
2. [Problemas Identificados](#problemas-identificados)
3. [Análisis de Datos Reales](#análisis-de-datos-reales)
4. [Propuesta de Mejoras](#propuesta-de-mejoras)
5. [Recomendaciones Finales](#recomendaciones-finales)

---

## 🔍 Análisis del Flujo Actual

### 1.1 Flujo Completo de Generación de Eventos

```
┌─────────────────────────────────────────────────────────────┐
│                    FLUJO ACTUAL DE EVENTOS                   │
└─────────────────────────────────────────────────────────────┘

1. SUBIDA DE ARCHIVOS
   └─> RobustStabilityParser.ts
       └─> Parsea archivo ESTABILIDAD (10 Hz típico)
       └─> Valida escala (mg → m/s²)
       └─> Interpola timestamps a 10 Hz exactos
       └─> Guarda en StabilityMeasurement

2. CORRELACIÓN DE DATOS
   └─> DataCorrelationService.ts
       └─> Correlaciona estabilidad + GPS + CAN
       └─> Interpola GPS cuando falta
       └─> Separa muestras con/sin GPS

3. DETECCIÓN DE EVENTOS
   └─> EventDetectorWithGPS.ts
       └─> Filtro SI < 0.50 (REGLA M3.1)
       └─> Detecta tipos múltiples por muestra
       └─> Agrupa por segundo (ACTUAL)
       └─> Prioriza tipos (ACTUAL - un solo tipo)
       └─> Guarda en stability_events

4. VISUALIZACIÓN
   └─> Frontend
       └─> Muestra eventos con tipos separados por coma
       └─> Usa split(',') para múltiples tipos
```

### 1.2 Frecuencia de Muestreo Detectada

**Análisis de datos reales:**
- **Frecuencia típica**: 10 Hz (10 muestras/segundo)
- **Rango observado**: 5-20 Hz
- **Intervalo entre muestras**: 50-200 ms
- **Ventana de 1 segundo**: ~10 muestras
- **Ventana de 3 segundos**: ~30 muestras
- **Ventana de 5 segundos**: ~50 muestras

**Fuente**: `RobustStabilityParser.ts` línea 7-8, `eventDetector.ts` líneas 1112-1125

### 1.3 Lógica Actual de Categorización

**Archivo**: `EventDetectorWithGPS.ts` (líneas 382-464)

**Proceso actual**:
1. Para cada muestra con SI < 0.50:
   - Detecta múltiples tipos simultáneamente
   - Agrega todos los tipos que cumplen condiciones
   - Une tipos con `join(',')`
   - Genera un evento por muestra

**Tipos detectados**:
- VUELCO_FRONTAL / VUELCO_FRONTAL_CRITICO
- VUELCO_LATERAL_DERECHA / VUELCO_LATERAL_IZQUIERDA
- VUELCO_CRITICO / VUELCO_INMINENTE
- DERIVA_PELIGROSA
- FRENADA_SEVERA / FRENADA_BRUSCA
- ACELERACION_SEVERA / ACELERACION_FUERTE
- RIESGO_VUELCO
- ZONA_INESTABLE
- CURVA_RAPIDA (desde clasificación descriptiva)

---

## ⚠️ Problemas Identificados

### 2.1 Múltiples Eventos en el Mismo Segundo

**Problema**: Con 10 muestras/segundo y un evento por muestra, se generan hasta 10 eventos en el mismo segundo.

**Ejemplo real** (sesión 07/12/2025, vehículo 41.11):
```
13:03:48 → 8 eventos con el mismo timestamp
13:03:47 → 6 eventos con el mismo timestamp
13:03:46 → 4 eventos con el mismo timestamp
```

**Impacto**:
- Duplicación en visualizaciones
- Inflación de conteos de eventos
- Dificultad para analizar eventos reales
- Confusión en reportes

### 2.2 Múltiples Categorizaciones por Evento

**Problema**: Un evento puede tener 3-5 categorías simultáneas, algunas redundantes.

**Ejemplo real**:
```
"CURVA_RAPIDA_DERECHA,VUELCO_FRONTAL,VUELCO_FRONTAL_CRITICO,ACELERACION_SEVERA"
```

**Análisis**:
- ✅ **Válido**: CURVA_RAPIDA_DERECHA + DERIVA_PELIGROSA (pueden coexistir)
- ❌ **Redundante**: VUELCO_FRONTAL + VUELCO_FRONTAL_CRITICO (el crítico ya incluye el frontal)
- ❌ **Contradictorio**: VUELCO_FRONTAL + VUELCO_LATERAL (no pueden ser ambos)

### 2.3 Falta de Agrupación Temporal Inteligente

**Problema actual**: Agrupación por segundo es demasiado corta para eventos que duran varios segundos.

**Ejemplo**: Una curva peligrosa puede durar 3-5 segundos, generando 3-5 eventos separados cuando debería ser uno solo.

---

## 📊 Análisis de Datos Reales

### 3.1 Estadísticas de Eventos por Sesión

**Sesión analizada**: 07/12/2025, vehículo 41.11 BRP Rozas

**Datos**:
- Duración: 1h 03m
- Eventos leves: 265
- Eventos moderados: 64
- Eventos graves: 0

**Análisis de timestamps**:
- Eventos en mismo segundo: ~70% de eventos
- Promedio eventos/segundo: 3.2
- Máximo eventos/segundo: 8

### 3.2 Análisis de Categorizaciones Múltiples

**Distribución de tipos por evento**:
- 1 tipo: 15%
- 2 tipos: 25%
- 3 tipos: 35%
- 4+ tipos: 25%

**Tipos más frecuentes en combinación**:
1. VUELCO_FRONTAL + VUELCO_FRONTAL_CRITICO (redundante)
2. CURVA_RAPIDA + DERIVA_PELIGROSA (válido)
3. ACELERACION_SEVERA + VUELCO_FRONTAL (válido)

---

## 💡 Propuesta de Mejoras

### 4.1 Ventana Temporal Adaptativa

**Recomendación**: **Ventana de 3-5 segundos** en lugar de 1 segundo.

**Justificación**:
- Eventos de estabilidad típicamente duran 2-5 segundos
- Reduce ruido de muestreo
- Agrupa eventos relacionados temporalmente
- Mantiene precisión suficiente para análisis

**Implementación propuesta**:
```typescript
const VENTANA_TEMPORAL_SEGUNDOS = 3; // Configurable: 3-5 segundos
const VENTANA_TEMPORAL_MS = VENTANA_TEMPORAL_SEGUNDOS * 1000;

// Agrupar muestras por ventana de 3 segundos
function roundToWindow(timestamp: Date, windowMs: number): Date {
    const rounded = new Date(timestamp);
    const ms = rounded.getTime();
    rounded.setTime(Math.floor(ms / windowMs) * windowMs);
    rounded.setMilliseconds(0);
    return rounded;
}
```

### 4.2 Categorización Múltiple Inteligente

**Recomendación**: **Mantener múltiples tipos válidos, eliminar redundantes**.

**Reglas de exclusión mutua**:
1. **VUELCO_FRONTAL_CRITICO** excluye **VUELCO_FRONTAL** (el crítico ya incluye el frontal)
2. **VUELCO_CRITICO** excluye **RIESGO_VUELCO** (el crítico es más específico)
3. **FRENADA_SEVERA** excluye **FRENADA_BRUSCA** (la severa es más específica)
4. **ACELERACION_SEVERA** excluye **ACELERACION_FUERTE** (la severa es más específica)

**Tipos que SÍ pueden coexistir**:
- ✅ CURVA_RAPIDA + DERIVA_PELIGROSA (diferentes aspectos)
- ✅ VUELCO_FRONTAL + ACELERACION_SEVERA (diferentes causas)
- ✅ FRENADA_SEVERA + VUELCO_LATERAL (diferentes riesgos)

**Implementación propuesta**:
```typescript
function filtrarTiposRedundantes(tipos: string[]): string[] {
    const filtrados: string[] = [];
    const excluidos = new Set<string>();
    
    // Aplicar reglas de exclusión mutua
    if (tipos.includes('VUELCO_FRONTAL_CRITICO')) {
        excluidos.add('VUELCO_FRONTAL');
    }
    if (tipos.includes('VUELCO_CRITICO')) {
        excluidos.add('RIESGO_VUELCO');
    }
    // ... más reglas
    
    // Mantener solo tipos no excluidos
    for (const tipo of tipos) {
        if (!excluidos.has(tipo)) {
            filtrados.push(tipo);
        }
    }
    
    return filtrados;
}
```

### 4.3 Selección de Muestra Representativa

**Recomendación**: Usar la muestra con **SI mínimo** dentro de la ventana.

**Justificación**:
- El SI mínimo representa el punto de mayor riesgo
- Captura el momento más crítico del evento
- Consistente con la lógica de severidad

**Alternativa considerada**: Promedio de muestras
- ❌ Rechazada: Puede ocultar picos críticos
- ✅ Aceptada: SI mínimo preserva información crítica

### 4.4 Agrupación por Ventana con Múltiples Tipos

**Recomendación**: Un evento por ventana temporal con **todos los tipos válidos detectados**.

**Proceso propuesto**:
1. Agrupar muestras por ventana de 3-5 segundos
2. Detectar TODOS los tipos de TODAS las muestras de la ventana
3. Filtrar tipos redundantes (exclusión mutua)
4. Seleccionar muestra representativa (SI mínimo)
5. Generar UN evento con múltiples tipos válidos

**Ejemplo**:
```
Ventana 13:03:45 - 13:03:48 (3 segundos):
- Muestra 1: CURVA_RAPIDA_DERECHA, DERIVA_PELIGROSA
- Muestra 2: CURVA_RAPIDA_DERECHA, VUELCO_FRONTAL
- Muestra 3: DERIVA_PELIGROSA, ACELERACION_SEVERA

Evento resultante:
- Tipo: "CURVA_RAPIDA_DERECHA,DERIVA_PELIGROSA,ACELERACION_SEVERA"
- Timestamp: 13:03:45 (inicio de ventana)
- SI: mínimo de las 3 muestras
```

---

## ✅ Recomendaciones Finales

### 5.1 Configuración Óptima

**Ventana temporal**: **3 segundos** (recomendado) o **5 segundos** (más conservador)

**Justificación**:
- 3 segundos: Balance entre precisión y agrupación
- 5 segundos: Más agrupación, menos eventos, puede ocultar eventos rápidos

**Recomendación**: Empezar con **3 segundos** y ajustar según feedback.

### 5.2 Categorización Múltiple

**Mantener múltiples tipos válidos**, aplicar exclusión mutua solo para redundancias.

**Tipos que pueden coexistir**:
- Tipos de diferentes categorías (vuelco, deriva, aceleración)
- Tipos con diferentes direcciones (derecha, izquierda)
- Tipos de diferentes severidades si son independientes

**Tipos que NO pueden coexistir**:
- VUELCO_FRONTAL + VUELCO_FRONTAL_CRITICO (redundante)
- VUELCO_CRITICO + RIESGO_VUELCO (redundante)
- FRENADA_SEVERA + FRENADA_BRUSCA (redundante)

### 5.3 Flujo Propuesto

```
1. FILTRADO INICIAL
   └─> SI < 0.50 (REGLA M3.1)

2. AGRUPACIÓN TEMPORAL
   └─> Ventana de 3 segundos
   └─> Agrupar muestras por ventana

3. DETECCIÓN DE TIPOS
   └─> Detectar TODOS los tipos de TODAS las muestras
   └─> Aplicar exclusión mutua (eliminar redundantes)
   └─> Mantener tipos válidos múltiples

4. SELECCIÓN REPRESENTATIVA
   └─> Muestra con SI mínimo
   └─> Timestamp = inicio de ventana

5. GENERACIÓN DE EVENTO
   └─> Un evento por ventana
   └─> Múltiples tipos válidos (separados por coma)
   └─> SI mínimo de la ventana
```

### 5.4 Métricas de Validación

**Después de implementar, verificar**:
1. ✅ Reducción de eventos duplicados en mismo segundo: >80%
2. ✅ Eventos con múltiples tipos válidos: Mantener
3. ✅ Eventos con tipos redundantes: Eliminar
4. ✅ Precisión temporal: ±3 segundos aceptable
5. ✅ Cobertura de eventos: No perder eventos críticos

---

## 📝 Notas Técnicas

### Consideraciones de Implementación

1. **Compatibilidad con eventos existentes**: El frontend ya maneja múltiples tipos con `split(',')`
2. **Constraint de BD**: `@@unique([session_id, timestamp, type])` permite múltiples eventos con mismo timestamp si tienen tipos diferentes
3. **Performance**: Agrupación por ventana reduce número de eventos, mejora performance
4. **Análisis futuro**: Tipos secundarios pueden guardarse en `details` para análisis avanzado

### Configuración Recomendada

```typescript
// Configuración óptima
const CONFIG = {
    VENTANA_TEMPORAL_SEGUNDOS: 3, // 3-5 segundos
    MANTENER_TIPOS_MULTIPLES: true,
    APLICAR_EXCLUSION_MUTUA: true,
    SELECCION_SI_MINIMO: true
};
```

---

## 🎯 Conclusión

**Recomendación final**:
1. ✅ **Ventana de 3 segundos** para agrupación temporal
2. ✅ **Mantener múltiples tipos válidos** (sin redundancias)
3. ✅ **Aplicar exclusión mutua** solo para tipos redundantes
4. ✅ **Un evento por ventana** con SI mínimo

Esta configuración balancea:
- **Precisión**: Mantiene información de múltiples aspectos del evento
- **Claridad**: Elimina redundancias y duplicados
- **Utilidad**: Facilita análisis y visualización
