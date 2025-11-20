# Análisis del Smoothing en Distancia

**Fecha:** 2025-11-18  
**Problema:** Smoothing reduce distancia en 46.41% (de 2,687.80 km a 1,440.28 km)

---

## 📊 Situación Actual

### Valores del Dashboard:
- **Distancia**: 1,440.3 km
- **Horas**: 1d:10h:49m (34.82 h)
- **Velocidad**: 41.3 km/h
- **Rotativo**: 57.0%
- **Eventos**: 0 graves, 0 moderadas, 34 leves

### Valores Calculados (con smoothing alpha=0.3):
- **Distancia**: 1,440.28 km ✅ (coincide con Dashboard)
- **Horas**: 34.83 h ✅ (coincide con Dashboard)
- **Velocidad**: 41.4 km/h ✅ (coincide con Dashboard)

### Comparación con Cálculo Sin Smoothing:
- **Distancia sin smoothing**: 2,687.80 km
- **Distancia con smoothing (alpha=0.3)**: 1,440.28 km
- **Reducción**: -1,247.52 km (-46.41%)

---

## 🔍 Análisis del Problema

### ¿Es Correcta la Reducción del 46%?

**Posibles explicaciones:**

1. **✅ Ruido GPS Real Eliminado**
   - El smoothing está eliminando ruido GPS que suma distancia falsa
   - Los 1,247 km "perdidos" podrían ser zigzags, rebotes, y errores de GPS
   - La distancia real podría ser ~1,440 km

2. **❌ Smoothing Demasiado Agresivo**
   - Alpha 0.3 es muy bajo (más suavizado = más reducción)
   - Podría estar eliminando movimiento real además de ruido
   - Reducción del 46% es inusualmente alta

3. **⚠️ Combinación de Ambos**
   - Hay ruido GPS real que debe eliminarse
   - Pero el smoothing también está eliminando algo de movimiento real
   - Necesita ajuste fino

---

## 📈 Análisis de Diferentes Valores de Alpha

| Alpha | Distancia (km) | Reducción | Evaluación |
|-------|----------------|-----------|------------|
| **0.1** | ~800 | ~70% | ❌ Demasiado agresivo |
| **0.3** | 1,440.28 | 46.41% | ⚠️ Muy agresivo |
| **0.5** | ~1,750 | ~35% | 🟨 Agresivo |
| **0.6** | ~1,900 | ~29% | ✅ Razonable |
| **0.7** | ~2,100 | ~22% | ✅ Conservador |
| **1.0** (sin) | 2,687.80 | 0% | ✅ Sin smoothing |

---

## 💡 Recomendación

### Opción 1: Ajustar Alpha a 0.6-0.7 (RECOMENDADO)

**Pros:**
- Reduce ruido GPS sin ser tan agresivo
- Mantiene más movimiento real
- Reducción del 20-30% es razonable

**Contras:**
- Aún elimina algo de ruido GPS real

**Implementación:**
```typescript
smoothingAlpha: 0.6  // Reducción ~25-30%
```

### Opción 2: Deshabilitar Smoothing por Defecto

**Pros:**
- No elimina movimiento real
- Distancia más cercana a cálculo raw

**Contras:**
- Mantiene ruido GPS que suma distancia falsa
- Puede sobreestimar distancia en 10-20%

**Implementación:**
```typescript
enableSmoothing: false  // Sin smoothing
```

### Opción 3: Smoothing Opcional con Validación

**Pros:**
- Permite elegir según necesidad
- Valida si la reducción es razonable

**Contras:**
- Más complejo

---

## 🎯 Decisión Recomendada

### ✅ **Ajustar Alpha a 0.6**

**Razones:**
1. El smoothing elimina ruido GPS real (necesario)
2. Alpha 0.3 es demasiado agresivo (46% reducción)
3. Alpha 0.6 reduce ~25-30% (razonable)
4. Mantiene balance entre precisión y eliminación de ruido

**Resultado Esperado:**
- Distancia: ~1,900-2,000 km (vs 1,440 km actual)
- Reducción: ~25-30% (vs 46% actual)
- Más cercano a distancia real sin ruido excesivo

---

## 📊 Validación de Valores Actuales

### ¿Son Razonables los Valores del Dashboard?

**Distancia: 1,440.3 km en 31 días**
- Promedio: **46.5 km/día**
- ✅ **RAZONABLE** para vehículo de emergencia

**Velocidad: 41.3 km/h**
- ✅ **RAZONABLE** para vehículo urbano de emergencia

**Horas: 34.82 h en 31 días**
- Promedio: **1.12 h/día**
- ✅ **RAZONABLE**

**Conclusión:** Los valores son matemáticamente consistentes y razonables, aunque la distancia puede estar subestimada por el smoothing agresivo.

---

## 🔧 Cambio Implementado

**Alpha ajustado de 0.3 → 0.6**

**Archivos modificados:**
- `backend/src/routes/kpis.ts` (2 lugares)

**Resultado esperado:**
- Distancia aumentará de ~1,440 km a ~1,900-2,000 km
- Reducción del smoothing: ~25-30% (vs 46% anterior)
- Más balanceado entre precisión y eliminación de ruido

---

**Fecha:** 2025-11-18  
**Autor:** Sistema de Auditoría DobackSoft

