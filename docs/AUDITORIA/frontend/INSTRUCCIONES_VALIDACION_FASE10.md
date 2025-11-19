# 📋 INSTRUCCIONES VALIDACIÓN FASE 10.3

**Objetivo:** Validar que el endpoint `/api/telemetry-v2/sessions/daily-summary` devuelve valores correctos.

---

## 🚀 EJECUCIÓN DEL SCRIPT

### **Opción 1: Con servidor backend corriendo**

```bash
cd backend
npx tsx src/scripts/auditoria/fase10-validacion-daily-summary.ts doback028 2025-10-01 2025-10-31 1
```

**Parámetros:**
1. `vehicleId` - ID del vehículo (ej: `doback028`)
2. `from` - Fecha inicio (ej: `2025-10-01`)
3. `to` - Fecha fin (ej: `2025-10-31`)
4. `organizationId` - ID de organización (ej: `1`)

### **Opción 2: Sin servidor (solo validación BBDD)**

Si el servidor no está corriendo, el script validará usando cálculo directo desde BBDD.

---

## ✅ QUÉ VALIDA EL SCRIPT

1. **Distancia diaria**
   - Compara `totalDistanceKm` del endpoint vs suma real desde BBDD
   - Tolerancia: 0.01 km (10 metros)

2. **Duración diaria**
   - Compara `totalDurationSeconds` del endpoint vs suma real desde BBDD
   - Tolerancia: 1 segundo

3. **Velocidad promedio**
   - Compara `avgSpeed` del endpoint vs cálculo: `distancia total / (tiempo total / 3600)`
   - Tolerancia: 0.1 km/h
   - **CRÍTICO:** Debe ser `distancia total / tiempo total`, NO promedio de promedios

4. **Velocidad máxima**
   - Compara `maxSpeed` del endpoint vs máximo entre sesiones
   - Tolerancia: 0.1 km/h

5. **Eventos**
   - Compara conteo total y por severidad
   - Tolerancia: 0 (debe ser exacto)

---

## 📊 REPORTES GENERADOS

El script genera dos archivos:

1. **`docs/AUDITORIA/reportes/fase10-validacion-daily-summary-YYYY-MM-DD.json`**
   - Reporte completo en JSON con todos los detalles

2. **`docs/AUDITORIA/reportes/INCONSISTENCIAS_DIARIAS_YYYY-MM-DD.md`**
   - Reporte legible en Markdown con:
     - Resumen de validaciones
     - Días con diferencias críticas
     - Días correctos

---

## 🎯 CRITERIOS DE VALIDACIÓN

### **✅ CORRECTO**
- Todas las métricas coinciden exactamente (diferencia = 0)

### **⚠️ DIFERENCIA ACEPTABLE**
- Diferencias menores a las tolerancias definidas
- Puede deberse a redondeos

### **❌ DIFERENCIA CRÍTICA**
- Diferencias mayores a las tolerancias
- Indica error en el cálculo del endpoint

### **🚨 ERROR**
- Error al calcular o comparar
- Indica problema técnico

---

## 📈 RENDIMIENTO

El script mide:
- Tiempo de respuesta del endpoint
- Tiempo de cálculo desde BBDD
- Tiempo total

**Objetivos:**
- Endpoint: < 50 ms por vehículo (ideal)
- Endpoint: < 200 ms en escenarios máximos (peor caso)

---

## 🔍 VALIDACIÓN MANUAL ADICIONAL

Si el script muestra diferencias, puedes validar manualmente:

### **1. Consultar endpoint directamente**

```bash
curl "http://localhost:9998/api/telemetry-v2/sessions/daily-summary?vehicleId=doback028&from=2025-10-01&to=2025-10-31" \
  -H "Authorization: Bearer YOUR_TOKEN"
```

### **2. Recalcular desde BBDD**

```sql
-- Distancia total de un día
SELECT 
    DATE(s.start_time) AS day,
    SUM(COALESCE(s.matched_distance, 0)) / 1000.0 AS total_distance_km
FROM session s
WHERE s.vehicle_id = 'doback028'
  AND DATE(s.start_time) = '2025-10-15'
GROUP BY DATE(s.start_time);
```

### **3. Verificar velocidad promedio**

```sql
-- Velocidad promedio correcta: distancia total / tiempo total
SELECT 
    DATE(s.start_time) AS day,
    SUM(COALESCE(s.matched_distance, 0)) / 1000.0 AS total_distance_km,
    SUM(EXTRACT(EPOCH FROM (COALESCE(s.end_time, NOW()) - s.start_time))) AS total_duration_seconds,
    (SUM(COALESCE(s.matched_distance, 0)) / 1000.0) / 
    (SUM(EXTRACT(EPOCH FROM (COALESCE(s.end_time, NOW()) - s.start_time))) / 3600.0) AS avg_speed_kmh
FROM session s
WHERE s.vehicle_id = 'doback028'
  AND DATE(s.start_time) = '2025-10-15'
GROUP BY DATE(s.start_time);
```

---

## ✅ SIGUIENTE PASO

Una vez validado el endpoint:

1. ✅ Si todas las validaciones son correctas → Continuar con endpoints MEDIA/BAJA
2. ❌ Si hay diferencias críticas → Corregir el endpoint antes de continuar
3. ⚠️ Si hay diferencias aceptables → Documentar y revisar

---

**Documento generado:** `docs/AUDITORIA/frontend/INSTRUCCIONES_VALIDACION_FASE10.md`  
**Fecha:** 2025-01-15

