# 🔍 ANÁLISIS DE FALLOS DETECTADOS

**Fecha:** 2025-11-20  
**Análisis:** Archivos nuevos (doback024) y Sistema implementado

---

## 📋 RESUMEN EJECUTIVO

Se han detectado **fallos en los archivos nuevos** (doback024) y **mejoras necesarias en el sistema implementado**. Este documento detalla ambos aspectos.

---

## 🚨 FALLOS EN ARCHIVOS NUEVOS (doback024)

### **1. Sesiones Vacías en ESTABILIDAD**

**Problema Detectado:**
```
📊 Procesando ESTABILIDAD Sesión 2
⚠️ Sesión 2: Sin datos, saltando

📊 Procesando ESTABILIDAD Sesión 6
⚠️ Sesión 6: Sin datos, saltando
```

**Análisis:**
- **Sesión 2**: Tiene cabecera `ESTABILIDAD;20/11/2025 10:32:56;DOBACK024;Sesión:2;` pero **no tiene datos después del header**
- **Sesión 6**: Similar, tiene cabecera pero sin datos
- **Causa**: Probablemente sesiones iniciadas pero no completadas, o errores en la captura de datos

**Impacto:**
- ✅ **Sistema maneja correctamente**: Detecta y salta sesiones vacías
- ⚠️ **Problema en origen**: Los archivos tienen sesiones incompletas

**Recomendación:**
- Validar en el dispositivo de captura que no se generen sesiones vacías
- O filtrar estas sesiones en el proceso de generación de archivos

---

### **2. Timestamps Malformados en GPS**

**Problema Detectado:**
Se detectaron **más de 200 warnings** de timestamps malformados:

```
⚠️ No se pudo parsear timestamp: "20/12/205 08:21:06"
⚠️ No se pudo parsear timestamp: "20/11/202 08:22:02"
⚠️ No se pudo parsear timestamp: "00/33/207. 08:24:34"
⚠️ No se pudo parsear timestamp: "29//20 08:27:3"
⚠️ No se pudo parsear timestamp: "A*/76/20 8:15:07"
⚠️ No se pudo parsear timestamp: "40//20 08:30:46"
⚠️ No se pudo parsear timestamp: "20/11/2025 08:42:"
⚠️ No se pudo parsear timestamp: "33/*7/20D$ 09:51:18"
```

**Tipos de Errores Encontrados:**

1. **Años incompletos:**
   - `20/12/205` → Falta el último dígito (debería ser `2025`)
   - `20/11/202` → Falta el último dígito

2. **Formato corrupto:**
   - `00/33/207.` → Fechas inválidas
   - `29//20` → Separadores dobles
   - `40//20` → Separadores dobles

3. **Caracteres inválidos:**
   - `A*/76/20` → Caracteres no numéricos
   - `33/*7/20D$` → Caracteres especiales

4. **Timestamps incompletos:**
   - `20/11/2025 08:42:` → Falta segundos
   - `20/11/2025 11:36:` → Falta segundos
   - `20/12/205 10:40:7` → Falta un dígito en segundos

5. **Horas inválidas:**
   - `20/12/205 23:40:00` → Hora 23 en sesión de día
   - `21/12/205 03:05:0` → Hora 03 (posible error de AM/PM)

**Causa:**
- **Corrupción de datos** en el dispositivo GPS
- **Problemas de transmisión** de datos
- **Errores en el firmware** del dispositivo
- **Interferencias** en la señal GPS

**Impacto:**
- ❌ **Pérdida de datos**: Los puntos con timestamps inválidos se descartan
- ⚠️ **Gaps en la trayectoria**: Pueden quedar huecos en el recorrido
- ⚠️ **Análisis incompleto**: Algunos tramos no se pueden analizar

**Recomendación:**
- **Mejorar validación en origen**: El dispositivo debería validar timestamps antes de guardarlos
- **Implementar corrección automática**: Intentar corregir timestamps obvios (ej: `205` → `2025`)
- **Logging detallado**: Registrar todos los timestamps inválidos para análisis

---

### **3. Inconsistencias en Números de Sesión**

**Problema Detectado:**
```
ESTABILIDAD: [1, 2, 3, 4, 5, 6] → 4 sesiones procesadas (2 vacías)
GPS: [1, 2, 3] → Sesiones detectadas
```

**Análisis:**
- ESTABILIDAD tiene 6 sesiones detectadas, pero solo 4 con datos
- GPS tiene 3 sesiones detectadas
- **No hay correlación 1:1** entre tipos de archivo

**Causa:**
- Diferentes tipos de sensores pueden tener diferentes números de sesiones
- Algunos sensores pueden fallar o no iniciar sesión
- Sesiones pueden iniciarse pero no completarse

**Impacto:**
- ⚠️ **Correlación difícil**: No se puede asumir que sesión N de ESTABILIDAD corresponde a sesión N de GPS
- ⚠️ **Análisis complejo**: Requiere correlación por tiempo en lugar de por número

**Recomendación:**
- **Correlación por tiempo**: Usar timestamps para correlacionar sesiones entre tipos
- **Validar consistencia**: El sistema ya implementa esto, pero necesita mejorarse

---

## ⚠️ FALLOS EN EL SISTEMA IMPLEMENTADO

### **1. Validación de Sesiones Vacías - Mejora Necesaria**

**Problema:**
```typescript
// Código actual detecta sesiones vacías, pero podría mejorarse
if (totalDataPoints === 0) {
    warnings.push(`Sesión ${sessionNum}: Sin datos, saltando`);
    continue; // ✅ Funciona, pero...
}
```

**Mejora Necesaria:**
- **No se registra en qué línea está la sesión vacía** para debugging
- **No se diferencia entre "header vacío" y "sin datos después del header"**
- **No se intenta recuperar datos** de sesiones parcialmente corruptas

**Solución Propuesta:**
```typescript
// Mejorar detección de sesiones vacías
if (totalDataPoints === 0) {
    // Verificar si hay líneas después del header
    let hasAnyContent = false;
    for (let check = i + 1; check < Math.min(i + 20, lines.length); check++) {
        if (lines[check] && lines[check].trim() !== '' && !sessionPattern.test(lines[check])) {
            hasAnyContent = true;
            break;
        }
    }
    
    if (!hasAnyContent) {
        warnings.push(`Sesión ${sessionNum} (línea ${sessionStartLine}): Completamente vacía, saltando`);
    } else {
        warnings.push(`Sesión ${sessionNum} (línea ${sessionStartLine}): Header presente pero datos corruptos, saltando`);
    }
    continue;
}
```

---

### **2. Manejo de Timestamps Malformados - Mejora Necesaria**

**Problema Actual:**
```typescript
// Código actual solo descarta timestamps inválidos
const timestamp = parseDateTime(`${fechaLinea} ${hora}`);
if (!timestamp) {
    descartes.GPS?.push({ line: i + 1, reason: `Timestamp inválido` });
    i++;
    continue; // ❌ Se pierde el dato completamente
}
```

**Mejora Necesaria:**
- **No intenta corregir timestamps obvios** (ej: `205` → `2025`)
- **No interpola timestamps** cuando hay datos válidos alrededor
- **No agrupa errores similares** para análisis

**Solución Propuesta:**
```typescript
// Intentar corregir timestamps comunes
function tryFixTimestamp(dateStr: string, timeStr: string): Date | null {
    // Corrección 1: Años incompletos (205 → 2025, 202 → 2025)
    let fixedDate = dateStr;
    if (dateStr.match(/\/20[0-9]$/)) {
        fixedDate = dateStr.replace(/\/20([0-9])$/, '/202$1');
    }
    
    // Corrección 2: Separadores dobles (// → /)
    fixedDate = fixedDate.replace(/\/+/g, '/');
    
    // Corrección 3: Caracteres inválidos
    fixedDate = fixedDate.replace(/[^0-9\/]/g, '');
    
    // Intentar parsear
    const timestamp = parseDateTime(`${fixedDate} ${timeStr}`);
    if (timestamp) {
        logger.warn(`Timestamp corregido: "${dateStr} ${timeStr}" → "${fixedDate} ${timeStr}"`);
        return timestamp;
    }
    
    return null;
}
```

---

### **3. Correlación de Sesiones - Mejora Necesaria**

**Problema Actual:**
```typescript
// Validación actual solo verifica números, no tiempos
if (estNum !== gpsNum || estNum !== rotNum) {
    errors.push(`Números no coinciden`);
}
```

**Problema:**
- **No correlaciona por tiempo**: Si ESTABILIDAD sesión 1 es de 09:00-10:00 y GPS sesión 1 es de 11:00-12:00, no se detecta
- **No maneja sesiones faltantes**: Si GPS no tiene sesión 2, pero ESTABILIDAD sí, no se correlaciona correctamente

**Solución Propuesta:**
```typescript
// Correlación por tiempo en lugar de por número
function correlateSessionsByTime(
    estSessions: ParsedSession<StabilityData>[],
    gpsSessions: ParsedSession<GPSPoint>[],
    rotSessions: ParsedSession<RotativoData>[]
): CorrelatedSessions[] {
    const correlated: CorrelatedSessions[] = [];
    
    // Agrupar sesiones por rango de tiempo (con tolerancia de 5 minutos)
    const TOLERANCE_MS = 5 * 60 * 1000;
    
    for (const estSession of estSessions) {
        const correlatedSession: CorrelatedSessions = {
            timeRange: { start: estSession.startTime, end: estSession.endTime },
            est: estSession,
            gps: null,
            rot: null
        };
        
        // Buscar GPS que se solape en tiempo
        for (const gpsSession of gpsSessions) {
            if (sessionsOverlap(estSession, gpsSession, TOLERANCE_MS)) {
                correlatedSession.gps = gpsSession;
                break;
            }
        }
        
        // Buscar ROTATIVO que se solape en tiempo
        for (const rotSession of rotSessions) {
            if (sessionsOverlap(estSession, rotSession, TOLERANCE_MS)) {
                correlatedSession.rot = rotSession;
                break;
            }
        }
        
        correlated.push(correlatedSession);
    }
    
    return correlated;
}
```

---

### **4. Logging Excesivo - Optimización Necesaria**

**Problema:**
- **200+ warnings** de timestamps malformados generan logs muy largos
- **Dificulta encontrar problemas reales** entre tanto ruido
- **Puede afectar rendimiento** en producción

**Solución Propuesta:**
```typescript
// Agrupar warnings similares
const timestampErrors = new Map<string, number>();

// En lugar de:
logger.warn(`Timestamp inválido: "${timestampStr}"`);

// Hacer:
const errorKey = extractErrorPattern(timestampStr); // ej: "año_incompleto"
timestampErrors.set(errorKey, (timestampErrors.get(errorKey) || 0) + 1);

// Al final, reportar resumen:
if (timestampErrors.size > 0) {
    logger.warn(`Resumen de errores de timestamp:`, {
        total: Array.from(timestampErrors.values()).reduce((a, b) => a + b, 0),
        porTipo: Object.fromEntries(timestampErrors)
    });
}
```

---

### **5. Validación de Consistencia - Mejora Necesaria**

**Problema Actual:**
```typescript
// Validación actual es muy estricta
if (estCount !== gpsCount || estCount !== rotCount) {
    errors.push(`Inconsistencia en número de sesiones`);
}
```

**Problema:**
- **Muy estricta**: Marca como error cuando es normal que haya diferencias
- **No considera tiempo**: No valida si las sesiones se solapan temporalmente
- **No sugiere soluciones**: Solo reporta el problema

**Solución Propuesta:**
```typescript
// Validación más inteligente
function validateSessionConsistencyImproved(
    estResult: ParsedFileResult<StabilityData>,
    gpsResult: ParsedFileResult<GPSPoint>,
    rotResult: ParsedFileResult<RotativoData>
): ValidationResult {
    const warnings: string[] = [];
    const errors: string[] = [];
    
    // 1. Validar números (pero como warning, no error)
    if (estResult.metadata.totalSessions !== gpsResult.metadata.totalSessions) {
        warnings.push(`Diferencia en número de sesiones: EST=${estResult.metadata.totalSessions}, GPS=${gpsResult.metadata.totalSessions}`);
    }
    
    // 2. Validar solapamiento temporal
    const timeOverlap = calculateTimeOverlap(estResult.sessions, gpsResult.sessions);
    if (timeOverlap < 0.8) {
        warnings.push(`Bajo solapamiento temporal entre ESTABILIDAD y GPS: ${(timeOverlap * 100).toFixed(1)}%`);
    }
    
    // 3. Validar gaps grandes
    const gaps = findLargeGaps(estResult.sessions);
    if (gaps.length > 0) {
        warnings.push(`Gaps detectados en ESTABILIDAD: ${gaps.length} gaps mayores a 1 hora`);
    }
    
    return {
        valid: errors.length === 0,
        errors,
        warnings,
        suggestions: generateSuggestions(warnings, errors)
    };
}
```

---

## 📊 RESUMEN DE PROBLEMAS

### **Archivos Nuevos (doback024):**
1. ✅ **Sesiones vacías**: Detectadas y manejadas correctamente
2. ❌ **Timestamps malformados**: ~200+ errores, datos perdidos
3. ⚠️ **Inconsistencias**: Diferentes números de sesiones entre tipos

### **Sistema Implementado:**
1. ⚠️ **Validación de sesiones vacías**: Funciona, pero puede mejorarse
2. ⚠️ **Manejo de timestamps**: Solo descarta, no intenta corregir
3. ⚠️ **Correlación de sesiones**: Por número, no por tiempo
4. ⚠️ **Logging**: Demasiado verboso, necesita agrupación
5. ⚠️ **Validación de consistencia**: Muy estricta, necesita ser más flexible

---

## 🎯 PRIORIDADES DE MEJORA

### **ALTA PRIORIDAD:**
1. **Corrección automática de timestamps** obvios (205 → 2025)
2. **Correlación por tiempo** en lugar de por número
3. **Agrupación de warnings** similares

### **MEDIA PRIORIDAD:**
4. **Mejorar detección de sesiones vacías** con más contexto
5. **Validación de consistencia más flexible**
6. **Interpolación de timestamps** cuando hay datos válidos alrededor

### **BAJA PRIORIDAD:**
7. **Sugerencias automáticas** para resolver inconsistencias
8. **Análisis de gaps** temporales
9. **Métricas de calidad** de datos

---

**Última actualización:** 2025-11-20

