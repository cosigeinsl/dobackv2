# 🔴 RESULTADOS AUDITORÍA CRÍTICA - DOBACK028 Octubre 2025

**Fecha**: 2025-11-18  
**Vehículo**: DOBACK028  
**Rango**: 2025-10-01 a 2025-10-31

---

## 📊 VALORES CALCULADOS DESDE GPS CRUDO

### ✅ Distancia
- **Calculado desde GPS crudo**: **2,693.00 km**
- **Dashboard muestra**: 2,685.7 km
- **Diferencia**: 7.3 km (0.27%) ✅ **ACEPTABLE**

### ❌ Tiempo de Conducción
- **Calculado desde GPS crudo**: **21.26 horas**
- **Dashboard muestra**: 17.77 horas (0d:17h:46m)
- **Diferencia**: 3.49 horas (19.6%) ❌ **PROBLEMA**

### ❌ Velocidad Promedio
- **Calculado desde GPS crudo**: **126.68 km/h**
- **Dashboard muestra**: 151.1 km/h
- **Diferencia**: 24.42 km/h ❌ **AMBOS SON IMPOSIBLES**

**Análisis**:
- 2,693 km / 21.26 h = 126.68 km/h → **IMPOSIBLE para vehículo de bomberos**
- 2,685.7 km / 17.77 h = 151.1 km/h → **IMPOSIBLE para vehículo de bomberos**

**Conclusión**: El tiempo de conducción está **subestimado** en ambos casos.

---

## ❌ ROTATIVO

### ⚠️ Porcentaje Rotativo
- **Calculado desde rotativo crudo**: **157.82%** ❌ **IMPOSIBLE**
- **Dashboard muestra**: 57.0%
- **Diferencia**: 100.82% ❌ **PROBLEMA CRÍTICO**

**Análisis**:
- Rotativo ON: 33.55 horas
- Tiempo de conducción: 21.26 horas
- Porcentaje: (33.55 / 21.26) * 100 = 157.82% ❌

**Problema**: El porcentaje se está calculando sobre el **tiempo de conducción** (21.26 h), pero el rotativo ON (33.55 h) es mayor. Esto significa que:

1. **El tiempo de rotativo ON incluye tiempo parado** (clave 3, emergencia parado)
2. **El tiempo de conducción solo cuenta movimiento** (velocidad > 2 km/h)
3. **El denominador debería ser tiempo fuera de parque** (claves 2 + 3 + 5), no tiempo de conducción

---

## ✅ EVENTOS DE ESTABILIDAD

- **Calculado desde eventos crudos**: 34 leves, 0 graves, 0 moderadas
- **Dashboard muestra**: 34 leves, 0 graves, 0 moderadas
- **Diferencia**: 0 ✅ **CORRECTO**

---

## 🔍 PROBLEMAS DETECTADOS

### 1. ❌ Tiempo de Conducción Subestimado

**Causa probable**:
- El cálculo de tiempo de conducción desde GPS solo cuenta segmentos con velocidad > 2 km/h
- Pero hay tiempo "muerto" (parado, esperando, etc.) que no se cuenta
- El tiempo real de operación es mayor que el tiempo de conducción

**Solución**:
- El tiempo de conducción debería ser: **tiempo total fuera de parque** (claves 2 + 3 + 5)
- O usar: **duración total de sesiones** menos tiempo en parque/taller

### 2. ❌ Velocidad Promedio Imposible

**Causa**:
- Tiempo de conducción subestimado → velocidad promedio inflada

**Solución**:
- Usar tiempo real de operación (no solo movimiento) para calcular velocidad promedio
- O calcular velocidad promedio solo durante movimiento real

### 3. ❌ Porcentaje Rotativo > 100%

**Causa**:
- Se está calculando sobre tiempo de conducción (solo movimiento)
- Pero el rotativo ON incluye tiempo parado (clave 3)

**Solución**:
- Calcular porcentaje sobre **tiempo fuera de parque** (claves 2 + 3 + 5)
- NO sobre tiempo de conducción (solo movimiento)

---

## 📋 COMPARACIÓN CON DASHBOARD

| Métrica | Dashboard | GPS Crudo | Diferencia | Estado |
|---------|-----------|-----------|------------|--------|
| Distancia (km) | 2,685.7 | 2,693.0 | +7.3 (0.27%) | ✅ OK |
| Tiempo conducción (h) | 17.77 | 21.26 | +3.49 (19.6%) | ❌ PROBLEMA |
| Velocidad promedio (km/h) | 151.1 | 126.68 | -24.42 | ❌ AMBOS IMPOSIBLES |
| % Rotativo | 57.0% | 157.82% | +100.82% | ❌ PROBLEMA |
| Eventos leves | 34 | 34 | 0 | ✅ OK |

---

## 🎯 CONCLUSIÓN

**El Dashboard NO está mostrando valores correctos**:

1. ❌ **Velocidad promedio**: 151.1 km/h es imposible
2. ❌ **Tiempo de conducción**: 17.77 h es subestimado
3. ❌ **% Rotativo**: 57% puede estar incorrecto (el cálculo desde crudo da 157%, pero eso también está mal)

**Problema raíz**: 
- El tiempo de conducción se está calculando solo como "tiempo en movimiento" (velocidad > 2 km/h)
- Pero debería ser "tiempo fuera de parque" (claves 2 + 3 + 5)
- O usar duración total de sesiones menos tiempo en parque/taller

---

## 🛠️ ACCIONES REQUERIDAS

1. **Corregir cálculo de tiempo de conducción**:
   - Usar tiempo fuera de parque (claves 2 + 3 + 5) en lugar de solo movimiento
   - O usar duración total de sesiones

2. **Corregir cálculo de velocidad promedio**:
   - Usar tiempo real de operación (no solo movimiento)
   - O calcular solo durante movimiento real

3. **Corregir cálculo de % rotativo**:
   - Calcular sobre tiempo fuera de parque (claves 2 + 3 + 5)
   - NO sobre tiempo de conducción (solo movimiento)

4. **Validar con datos reales**:
   - Comparar con duración total de sesiones
   - Comparar con tiempo fuera de parque desde segmentos operacionales

---

**Estado**: Problemas críticos detectados. Requiere corrección inmediata.

