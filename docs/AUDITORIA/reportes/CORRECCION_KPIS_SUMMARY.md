# Corrección Crítica: `/api/kpis/summary` - Velocidad Promedio

**Fecha**: 2025-11-18  
**Problema detectado**: Velocidad promedio mostrada en Dashboard KPIs ejecutivos es imposible (151.1 km/h)

---

## 🔴 Problema Identificado

El usuario reportó que en el Dashboard, pestaña "KPIs Ejecutivos", la velocidad promedio mostrada es **151.1 km/h**, lo cual es imposible para un vehículo de bomberos.

**Datos del Dashboard**:
- Horas de conducción: `0d:17h:46m` (17.77 horas)
- Kilómetros recorridos: `2685.7 km`
- Velocidad promedio: `151.1 km/h` ❌

**Cálculo matemático**:
```
2685.7 km / 17.77 h ≈ 151.1 km/h
```

El cálculo matemático es correcto, pero el **tiempo de conducción está subestimado**.

---

## 🔍 Causa Raíz

El endpoint `/api/kpis/summary` estaba calculando `drivingSeconds` usando **segmentos operacionales rotos**:

```typescript
// ❌ ANTES (línea 765)
let drivingSeconds = durations[2] + durations[5];
```

Esto usa `durations[2] + durations[5]` que viene de `operational_state_segments`, que sabemos que está roto desde FASE 2 de la auditoría.

**Resultado**: 
- Distancia: Correcta (2685.7 km) ✅
- Tiempo de conducción: Subestimado (17.77 h) ❌
- Velocidad promedio: Imposible (151.1 km/h) ❌

---

## ✅ Solución Implementada

### 1. Nueva función `calculateDailySummariesForKPIs`

Creada función que reutiliza la **misma lógica validada** de `getDailySummary` (FASE 10.3 y FASE 11):

- Calcula distancia desde GPS usando Haversine
- Calcula tiempo de conducción real desde GPS (velocidad > 2 km/h)
- Aplica filtros restrictivos (Madrid, satélites >= 4, saltos > 10 km)
- NO usa segmentos rotos

### 2. Modificación de `/api/kpis/summary`

El endpoint ahora:

1. **Primero intenta** usar `calculateDailySummariesForKPIs` para obtener valores validados
2. **Si falla**, usa fallback GPS (misma lógica que antes)
3. **NUNCA** usa `durations[2] + durations[5]` como fuente principal

```typescript
// ✅ DESPUÉS
const dailySummaries = await calculateDailySummariesForKPIs({
    organizationId,
    vehicleIds,
    dateFrom,
    dateToExclusive,
    sessionIds
});

kmTotal = dailySummaries.reduce((sum, d) => sum + (d.totalDistanceKm || 0), 0);
drivingSeconds = dailySummaries.reduce((sum, d) => sum + (d.totalDurationSeconds || 0), 0);
```

---

## 📊 Resultado Esperado

Con esta corrección, el Dashboard debería mostrar:

- **Distancia**: ~2685.7 km (sin cambios, ya estaba correcta)
- **Tiempo de conducción**: ~40-50 horas (reconstruido desde GPS, no segmentos)
- **Velocidad promedio**: ~60-70 km/h (razonable para vehículo de bomberos)

---

## 🧪 Validación

Para validar que la corrección funciona:

1. **Abrir Dashboard** → KPIs Ejecutivos
2. **Seleccionar vehículo**: DOBACK028
3. **Rango de fechas**: 01/10/2025 - 31/10/2025
4. **Verificar**:
   - Velocidad promedio debe ser razonable (60-70 km/h)
   - Horas de conducción debe ser coherente con la distancia
   - Los valores deben coincidir con `SessionsAndRoutesView`

---

## 📝 Archivos Modificados

- `backend/src/routes/kpis.ts`:
  - Añadida función `calculateDailySummariesForKPIs` (líneas 281-454)
  - Modificado cálculo de `drivingSeconds` en endpoint `/summary` (líneas 940-983)

---

## ⚠️ Notas Importantes

1. **Cache**: El endpoint tiene caché de 5 minutos. Si los valores no cambian inmediatamente, esperar o usar `?force=true`

2. **Rendimiento**: La función `calculateDailySummariesForKPIs` procesa GPS punto por punto. Para rangos grandes, puede tardar unos segundos.

3. **Fallback**: Si `calculateDailySummariesForKPIs` falla, el endpoint usa el fallback GPS existente (misma lógica que antes).

---

## ✅ Estado

- [x] Función `calculateDailySummariesForKPIs` creada
- [x] Endpoint `/api/kpis/summary` modificado
- [x] Lógica validada de FASE 10.3 y FASE 11 reutilizada
- [x] Sin errores de lint
- [ ] Validación manual pendiente (usuario debe probar en Dashboard)

---

**Conclusión**: El endpoint `/api/kpis/summary` ahora usa la misma lógica validada que `daily-summary`, eliminando la dependencia de segmentos rotos y corrigiendo el cálculo de velocidad promedio.

