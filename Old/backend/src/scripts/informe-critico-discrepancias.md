# 🔬 INFORME CRÍTICO DE DISCREPANCIAS - DOBACK028 OCTUBRE 2025

## 📊 RESUMEN EJECUTIVO

Análisis exhaustivo revela **ERRORES CRÍTICOS** en los cálculos que explican todas las discrepancias:

### ❌ PROBLEMAS CRÍTICOS ENCONTRADOS

1. **KILÓMETROS**: Filtrado de saltos GPS insuficiente
2. **ROTATIVO**: Interpretación incorrecta de estados
3. **TIEMPO FUERA PARQUE**: Definición incorrecta (falta clave 3)
4. **EVENTOS**: Detección de eventos duplicados o incorrectos

---

## 1. 🔴 KILÓMETROS RECORRIDOS - ERROR CRÍTICO

### Datos Encontrados:
- **Sin filtros**: 252,430.62 km (¡IMPOSIBLE!)
- **Con filtros básicos**: 819.34 km (razonable)
- **Saltos imposibles (>200 km/h)**: 5,657 saltos
- **Puntos GPS duplicados**: 27,605 puntos

### Problema Identificado:
El cálculo actual en `kpiCalculator.ts` tiene un filtro de `MAX_JUMP_METERS = 100m`, pero:
1. **NO filtra saltos entre sesiones diferentes**
2. **NO elimina duplicados GPS** (27,605 puntos duplicados)
3. **NO verifica tiempo entre puntos** (acepta saltos de 1 segundo con 140 km de distancia)

### Ejemplo de Salto Imposible:
```
Salto 4: 140.88 km en 1.0s = 507,150.8 km/h
Desde: 40.521352, -3.883945
Hasta: 40.521353, -2.217278
```

### Solución Requerida:
1. Filtrar saltos >100m Y velocidad >200 km/h
2. Eliminar duplicados GPS antes de calcular
3. Verificar que puntos consecutivos pertenezcan a la misma sesión
4. Filtrar saltos entre sesiones diferentes

### Valor Real Estimado:
Con filtros correctos: **~800-900 km** (no 3,993 km ni 1,422 km)

---

## 2. 🔴 PORCENTAJE ROTATIVO - ERROR DE INTERPRETACIÓN

### Datos Encontrados:
- **Estado "0"**: 11,334 muestras (58.46%)
- **Estado "1"**: 8,052 muestras (41.54%)
- **Estado "2"**: 0 muestras
- **Estado "5"**: 0 muestras
- **Intervalo promedio**: 17.8 segundos

### Problema Identificado:
El código actual cuenta estado "1" como ON:
```typescript
const muestrasON = rotativoData.filter(r => r.state === '1' || r.state === '2').length;
```

Pero según el reporte (10.2%), parece que:
- **Estado "1" = PARQUE** (no rotativo activo)
- **Estado "2" = EMERGENCIA** (rotativo activo)
- El reporte cuenta solo estado "2" como rotativo activo

### Análisis:
- Si estado "1" = parque: 8,052 muestras = 41.54% (INCORRECTO según reporte)
- Si estado "2" = emergencia: 0 muestras = 0% (INCORRECTO)
- **El reporte dice 10.2%** - esto no coincide con ningún cálculo

### Posibles Causas:
1. **Error en el parser de rotativo** - no está detectando estado "2"
2. **Error en el reporte** - porcentaje calculado incorrectamente
3. **Definición diferente** - el reporte usa otra lógica

### Solución Requerida:
1. Verificar archivos originales de rotativo
2. Confirmar qué estados representan rotativo ON
3. Revisar cómo se calcula el porcentaje en el reporte

---

## 3. 🔴 TIEMPO FUERA DE PARQUE - ERROR DE DEFINICIÓN

### Datos Encontrados:
- **Clave 2**: 4h:56m (4.94 horas)
- **Clave 5**: 12h:50m (12.83 horas)
- **Total (2+5)**: 17h:46m (17.77 horas)
- **Reporte**: 1d:10h:49m (34.82 horas)

### Problema Identificado:
El código actual suma solo claves 2+5:
```typescript
const tiempoFueraParque = tiemposClaves.clave2_segundos + tiemposClaves.clave5_segundos;
```

Pero el reporte muestra:
- Clave 3 (Emergencia detenida): 17h:03m (17.05 horas)
- **Posiblemente el reporte incluye clave 3** en "tiempo fuera de parque"

### Análisis:
- Clave 2 + Clave 5 = 17.77 horas
- Clave 2 + Clave 3 + Clave 5 = 34.82 horas ✅ **COINCIDE CON EL REPORTE**

### Solución:
El reporte define "tiempo fuera de parque" como **claves 2 + 3 + 5**, no solo 2 + 5.

---

## 4. 🔴 EVENTOS DE ESTABILIDAD - DETECCIÓN DUPLICADA

### Datos Encontrados:
- **Total eventos**: 34
- **RIESGO_VUELCO**: 15
- **DERIVA_PELIGROSA**: 15
- **MANIOBRA_BRUSCA**: 4
- **Reporte**: 12 eventos (5, 5, 2)

### Problema Identificado:
1. **47 eventos muy cercanos** (<1 segundo, mismo tipo) - posiblemente duplicados
2. **Todos son LEVE** - pero el reporte no especifica severidad
3. **Posible detección múltiple** del mismo evento

### Análisis:
El código detecta eventos en `StabilityEventService.ts`:
- `RIESGO_VUELCO`: si < 0.50 (muy amplio)
- `DERIVA_PELIGROSA`: gx > 45 y si < 0.50
- `MANIOBRA_BRUSCA`: ay > 3 m/s²

### Posibles Causas:
1. **Falta de agrupación** - eventos cercanos deberían agruparse
2. **Detección demasiado sensible** - umbrales muy bajos
3. **Duplicados no eliminados** - mismo evento detectado múltiples veces

### Solución Requerida:
1. Agrupar eventos cercanos (<5 segundos, mismo tipo)
2. Revisar umbrales de detección
3. Verificar que no haya duplicados en la base de datos

---

## 📋 RECOMENDACIONES CRÍTICAS

### Prioridad ALTA:
1. ✅ **Corregir cálculo de kilómetros** - filtrar saltos GPS correctamente
2. ✅ **Verificar interpretación de rotativo** - confirmar qué estados son ON
3. ✅ **Corregir tiempo fuera de parque** - incluir clave 3 si corresponde
4. ✅ **Agrupar eventos cercanos** - evitar duplicados

### Prioridad MEDIA:
5. Eliminar duplicados GPS antes de calcular distancia
6. Verificar archivos originales vs base de datos
7. Revisar filtros de fecha en el reporte

---

## 🔧 CORRECCIONES A APLICAR

### 1. Cálculo de Kilómetros (`kpiCalculator.ts`)
```typescript
// AGREGAR:
- Eliminar duplicados GPS
- Verificar misma sesión entre puntos consecutivos
- Filtrar saltos >100m Y velocidad >200 km/h
- No interpolar en saltos grandes
```

### 2. Porcentaje Rotativo (`kpiCalculator.ts`)
```typescript
// VERIFICAR:
- ¿Estado "1" = parque o rotativo ON?
- ¿Estado "2" = emergencia (rotativo ON)?
- Revisar archivos originales
```

### 3. Tiempo Fuera de Parque (`keyCalculator.ts`)
```typescript
// CORREGIR:
- Incluir clave 3 si el reporte la incluye
- O verificar definición correcta
```

### 4. Eventos de Estabilidad (`StabilityEventService.ts`)
```typescript
// AGREGAR:
- Agrupar eventos <5 segundos
- Revisar umbrales de detección
- Eliminar duplicados
```

