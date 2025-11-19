# 🔍 PLAN DE VALIDACIÓN DE PRECISIÓN: ¿Los KPIs Coinciden con la Realidad?

**Fecha**: 2025-11-18  
**Objetivo**: Validar que los valores calculados por el sistema coinciden con los valores **REALES** desde los archivos originales

---

## 🎯 PREGUNTA FUNDAMENTAL

> **Si tuvieran un resumen real de km recorridos de ese mes, ¿sería igual a lo que calcula nuestro sistema?**

---

## 📋 METODOLOGÍA

### 1. Leer Archivos Originales
- **Ubicación**: `backend/data/CMadrid/{vehiculo}/GPS/`, `estabilidad/`, `ROTATIVO/`
- **Formato**: Archivos `.txt` con formato específico
- **Parseo**: Usar funciones `parseGPSFile`, `parseStabilityFile`, `parseRotativoFile`

### 2. Calcular Valores desde Archivos
- **Distancia**: Parsear GPS → Aplicar filtros → Calcular Haversine
- **Eventos**: Parsear Estabilidad → Detectar eventos (SI < 0.50) → Clasificar por severidad
- **Rotativo**: Parsear Rotativo → Contar muestras ON → Calcular tiempo

### 3. Comparar con Base de Datos
- **Distancia**: `matchedDistance` en tabla `Session`
- **Eventos**: `stability_events` en BD
- **Rotativo**: `rotativo_measurements` en BD

### 4. Comparar con Sistema (Endpoints)
- **Llamar a** `/api/kpis/summary` para obtener valores calculados por el sistema
- **Comparar** con valores desde archivos originales

---

## 🔍 VALIDACIONES ESPECÍFICAS

### ✅ Distancia Total

**Pregunta**: ¿La distancia calculada desde archivos GPS originales coincide con la distancia en BD y con la que calcula el sistema?

**Validación**:
1. Parsear TODOS los archivos GPS del mes
2. Aplicar filtros estrictos (Madrid, satélites, saltos, rebotes)
3. Calcular distancia con Haversine
4. Comparar con:
   - `matchedDistance` en BD
   - Distancia calculada por `/api/kpis/summary`

**Criterio de éxito**: Diferencia < 5%

---

### ✅ Eventos de Estabilidad

**Pregunta**: ¿Los eventos detectados desde archivos de estabilidad originales coinciden con los eventos en BD y con los que calcula el sistema?

**Validación**:
1. Parsear TODOS los archivos de estabilidad del mes
2. Detectar eventos (SI < 0.50)
3. Clasificar por severidad (grave, moderada, leve)
4. Comparar con:
   - Eventos en `stability_events` en BD
   - Eventos calculados por `/api/kpis/summary`

**Criterio de éxito**: 
- Todos los eventos reales se detectan (no hay falsos negativos)
- No hay eventos falsos (falsos positivos < 5%)

---

### ✅ Rotativo

**Pregunta**: ¿El tiempo rotativo ON calculado desde archivos rotativo originales coincide con el tiempo en BD y con el que calcula el sistema?

**Validación**:
1. Parsear TODOS los archivos rotativo del mes
2. Contar muestras ON (state = '1' o '2')
3. Calcular tiempo ON (muestras × 15 segundos)
4. Comparar con:
   - Muestras en `rotativo_measurements` en BD
   - % Rotativo calculado por `/api/kpis/summary`

**Criterio de éxito**: Diferencia < 10%

---

## 🛠️ SCRIPT DE VALIDACIÓN

**Archivo**: `backend/src/scripts/auditoria/validar-precision-kpis-desde-archivos.ts`

**Uso**:
```bash
npx tsx backend/src/scripts/auditoria/validar-precision-kpis-desde-archivos.ts DOBACK028 2025-10-01 2025-10-31
```

**Funcionalidad**:
1. Busca archivos originales en `backend/data/CMadrid/{vehiculo}/`
2. Parsea archivos GPS, estabilidad, rotativo
3. Calcula valores desde archivos
4. Obtiene valores de BD
5. Obtiene valores del sistema (endpoints)
6. Compara y genera reporte

---

## 📊 REPORTE ESPERADO

```json
{
  "vehicleIdentifier": "DOBACK028",
  "from": "2025-10-01",
  "to": "2025-10-31",
  
  "fileDistanceKm": 2693.0,
  "dbDistanceKm": 2685.7,
  "systemDistanceKm": 2685.7,
  "distanceDiff": 7.3,
  "distanceDiffPercent": 0.27,
  
  "fileEventsTotal": 34,
  "dbEventsTotal": 34,
  "systemEventsTotal": 34,
  "eventsDiff": 0,
  
  "fileRotativoOnSeconds": 120780,
  "dbRotativoOnSeconds": 120780,
  "rotativoDiff": 0,
  "rotativoDiffPercent": 0,
  
  "issues": []
}
```

---

## ✅ CRITERIOS DE ÉXITO

### Distancia
- ✅ Diferencia < 5% entre archivos y BD
- ✅ Diferencia < 5% entre archivos y sistema
- ✅ No hay segmentos de ruta perdidos significativos

### Eventos
- ✅ Todos los eventos reales se detectan
- ✅ Falsos positivos < 5%
- ✅ Clasificación por severidad correcta

### Rotativo
- ✅ Diferencia < 10% entre archivos y BD
- ✅ Diferencia < 10% entre archivos y sistema
- ✅ Solo se cuentan muestras durante tiempo fuera de parque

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

**Estado**: Script creado. Pendiente de ejecución con archivos reales.

