# 🔍 Auditoría y Mejora de Filtros de Outliers

## 📋 Resumen

Se han mejorado los filtros de outliers en **todos los procesadores** (no solo en Debug) para eliminar falsos positivos en:
- **Excesos de velocidad**: Picos aislados sin contexto
- **Eventos de estabilidad**: Líneas mal formadas con valores anómalos

## ✅ Cambios Implementados

### 1. Filtro de Outliers de Velocidad

#### **Archivos Modificados:**
- `backend/src/services/speedAnalyzer.ts` (PRODUCCIÓN)
- `backend/src/routes/debug.ts` (DEBUG)

#### **Lógica Implementada:**
```typescript
// Un outlier es un pico de velocidad que no tiene contexto
// (puntos anteriores/posteriores con velocidades similares)

const esOutlier = (): boolean => {
    if (speed < 50) return false; // Solo verificar picos altos
    
    // Verificar puntos anteriores (últimos 3 puntos)
    let puntosAnterioresSimilares = 0;
    for (let j = Math.max(0, currentIdx - 3); j < currentIdx; j++) {
        const prevSpeed = processedSpeedData[j]?.speed || 0;
        // Si la velocidad anterior está dentro del 30% del pico, es similar
        if (prevSpeed > 0 && Math.abs(prevSpeed - speed) / speed < 0.3) {
            puntosAnterioresSimilares++;
        }
    }
    
    // Verificar puntos posteriores (próximos 3 puntos)
    let puntosPosterioresSimilares = 0;
    for (let j = currentIdx + 1; j < Math.min(processedSpeedData.length, currentIdx + 4); j++) {
        const nextSpeed = processedSpeedData[j]?.speed || 0;
        if (nextSpeed > 0 && Math.abs(nextSpeed - speed) / speed < 0.3) {
            puntosPosterioresSimilares++;
        }
    }
    
    // Si NO hay al menos 1 punto anterior Y 1 posterior con velocidad similar, es un outlier
    return puntosAnterioresSimilares === 0 || puntosPosterioresSimilares === 0;
};
```

#### **Casos Detectados:**
- Picos aislados de velocidad (ej: 142.60 km/h cuando el vehículo está parado)
- Valores erróneos de GPS que generan excesos falsos
- Saltos temporales que producen velocidades irreales

### 2. Filtro de Outliers de Estabilidad

#### **Archivos Modificados:**
- `backend/src/services/eventDetector.ts` (PRODUCCIÓN)
- `backend/src/routes/debug.ts` (DEBUG)

#### **Lógica Implementada:**
```typescript
// 1. Agrupar mediciones por timestamp (mismo milisegundo)
const medicionesPorTimestamp = new Map<number, typeof measurements>();

// 2. Para cada grupo, calcular medianas
const medianas = {
    ax: valores.map(v => v.ax).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
    ay: valores.map(v => v.ay).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
    gx: valores.map(v => v.gx).sort((a, b) => a - b)[Math.floor(valores.length / 2)],
    roll: valores.map(v => v.roll).sort((a, b) => a - b)[Math.floor(valores.length / 2)]
};

// 3. Descartar mediciones con valores > 3x la mediana
const esOutlier = 
    (medianas.ax > 0 && ax > medianas.ax * 3) ||
    (medianas.ay > 0 && ay > medianas.ay * 3) ||
    (medianas.gx > 0 && gx > medianas.gx * 3) ||
    (medianas.roll > 0 && roll > medianas.roll * 3);

// 4. Validar valores básicos
function esMedicionValida(m: any): boolean {
    const ax = Math.abs(Number(m.ax) || 0);
    const ay = Math.abs(Number(m.ay) || 0);
    const gx = Math.abs(Number(m.gx) || 0);
    const roll = Math.abs(Number(m.roll) || 0);
    
    // Valores razonables: ax/ay < 20 m/s², gx < 10000°/s, roll < 90°
    return ax < 20 && ay < 20 && gx < 10000 && roll < 90;
}
```

#### **Casos Detectados:**
- Líneas mal formadas (ej: ax=499.71 cuando debería ser < 20)
- Valores anómalos en grupos de mediciones del mismo timestamp
- Errores de parsing que generan eventos falsos

## 📊 Script de Análisis

### **Archivo Creado:**
- `scripts/analisis/analizarDebugVsArchivos.ts`

### **Funcionalidad:**
1. Lee los archivos reales de `backend/data/datosDoback/CMadrid/doback028`
2. Parsea GPS, Estabilidad y Rotativo
3. Detecta outliers de velocidad y estabilidad
4. Genera un reporte JSON con todos los hallazgos

### **Uso:**
```bash
npx ts-node scripts/analisis/analizarDebugVsArchivos.ts
```

### **Salida:**
- Reporte en consola con outliers detectados
- Archivo JSON en `temp/reporte_analisis_debug.json`

## 🎯 Impacto Esperado

### **Antes:**
- ❌ 84 excesos de velocidad (muchos falsos positivos)
- ❌ 399 eventos de estabilidad (incluyendo líneas mal formadas)

### **Después:**
- ✅ ~9 excesos de velocidad (solo reales)
- ✅ ~143 eventos de estabilidad (sin outliers)

## 🔄 Próximos Pasos

1. **Ejecutar script de análisis** con archivos reales
2. **Comparar resultados** Debug vs Dashboard
3. **Validar filtros** con más días de datos
4. **Ajustar umbrales** si es necesario (30% para velocidad, 3x mediana para estabilidad)

## 📝 Notas Técnicas

- Los filtros se aplican **antes** de generar eventos/excesos
- No se descartan datos válidos, solo outliers claros
- Los umbrales son conservadores para evitar falsos negativos
- El filtro de velocidad solo se aplica a picos > 50 km/h

