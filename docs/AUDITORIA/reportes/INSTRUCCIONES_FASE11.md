# 🔚 FASE 11 - VALIDACIÓN END-TO-END

**Objetivo:** Demostrar que lo que ve el usuario en la interfaz y en los informes coincide 1:1 con lo que sale de:
- Archivos crudos (GPS, rotativo, estabilidad)
- BBDD
- Endpoints backend
- JSON de geofences

---

## 📋 REQUISITOS PREVIOS

1. **Backend corriendo** en `http://localhost:9998`
2. **JSON de geofences generado** (ejecutar `generar-reporte-geocercas-rotativo-gps.ts` previamente)
3. **Base de datos** con datos de octubre 2025 para los vehículos de prueba

---

## 🚀 EJECUCIÓN

### **Comando básico:**

```bash
cd backend
npx tsx src/scripts/auditoria/fase11-end-to-end-validation.ts \
  doback023,doback027,doback028 \
  2025-10-01 \
  2025-10-31 \
  a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26
```

### **Parámetros:**

1. **Vehículos** (separados por coma): `doback023,doback027,doback028`
2. **Desde** (fecha): `2025-10-01`
3. **Hasta** (fecha): `2025-10-31`
4. **Organization ID**: `a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26`

---

## 🔍 QUÉ VALIDA

### **1. Sesiones: BBDD vs Endpoint**

- ✅ Número de sesiones por vehículo
- ✅ `sessionId` existe en ambos
- ✅ `startTime`, `endTime` dentro de tolerancia (1 segundo)
- ✅ `distanceKm` y `durationSeconds` (tolerancia: 0.01 km, 1 s)

### **2. Daily Summary: BBDD → Endpoint**

- ✅ `totalDistanceKm` (tolerancia: 0.01 km)
- ✅ `totalDurationSeconds` (tolerancia: 1 s)
- ✅ `avgSpeed` (tolerancia: 0.1 km/h)
- ✅ `maxSpeed` (tolerancia: 0.1 km/h)
- ✅ `totalEvents` y `severity`

### **3. Geofences Report: JSON vs Endpoint**

- ✅ `totalDistanceKm` (tolerancia: 0.01 km)
- ✅ `rotativoMissingPercentage` (tolerancia: 0.1%)
- ✅ `rotativoMeasuredPercentage` (tolerancia: 0.1%)
- ✅ `rotativoMeasuredPercentageByKey` (tolerancia: 0.1%)
- ✅ Por sesión:
  - `rotativoMissingPercentage`
  - `sessionClave2RotativoPercentage`
  - `sessionClave5RotativoPercentage`
  - `longestRotativoOnMinutes`

### **4. KPIs Ejecutivos**

- ✅ Distancia total (FASE 4)
- ✅ Tiempo de conducción (FASE 6)
- ✅ Velocidad promedio (FASE 5)
- ✅ % Rotativo (FASE 7)
- ✅ Eventos de estabilidad (FASE 8)

**Clasificación:**
- `KPI_100_VALIDADO` - Cuadra perfectamente
- `KPI_CON_DUDAS` - Diferencias justificables
- `KPI_A_REVISAR_CON_NEGOCIO` - Requiere revisión

---

## 📊 SALIDAS

### **1. JSON Técnico**

`docs/AUDITORIA/reportes/fase11-end-to-end-YYYY-MM-DD.json`

Contiene:
- Resumen ejecutivo con conteos
- Detalles por vehículo:
  - Sesiones con diferencias
  - Resúmenes diarios con diferencias
  - KPIs con estado
  - Geofences con diferencias

### **2. Markdown Ejecutivo**

`docs/AUDITORIA/reportes/RESUMEN_FASE11_END_TO_END_YYYY-MM-DD.md`

Contiene:
- Tabla de resumen ejecutivo
- Tabla de KPIs por vehículo y estado
- Listado de incidencias por vehículo
- Conclusión clara

---

## ⚠️ NOTAS IMPORTANTES

1. **El script hace llamadas HTTP reales** a los endpoints del backend
2. **Si el backend no está corriendo**, las validaciones de endpoints fallarán (pero se documentará)
3. **El JSON de geofences debe estar generado** previamente
4. **Las tolerancias son estrictas** - cualquier diferencia se documenta

---

## 📈 INTERPRETACIÓN DE RESULTADOS

### **✅ Todo OK:**
- `sessionsOK` = `totalSessions`
- `dailySummariesOK` = total de días
- `kpisValidated` = 5 KPIs × 3 vehículos = 15
- `geofencesOK` = 3

### **⚠️ Con diferencias:**
- Revisar `DIFERENCIAS_SESIONES_BBDD_vs_ENDPOINT.md` (si se genera)
- Revisar detalles en el JSON y Markdown
- Clasificar como `KPI_CON_DUDAS` o `KPI_A_REVISAR_CON_NEGOCIO`

---

## 🔧 TROUBLESHOOTING

### **Error: "No se pudo llamar al endpoint"**
- Verificar que el backend está corriendo en `http://localhost:9998`
- Verificar que el endpoint existe y está accesible

### **Error: "JSON de geofences no encontrado"**
- Ejecutar primero: `npx ts-node scripts/analisis/generar-reporte-geocercas-rotativo-gps.ts --vehicle DOBACK028 --month 2025-10`

### **Error: "No hay sesiones en BBDD"**
- Verificar que los vehículos tienen datos en el rango de fechas
- Verificar el `organizationId` es correcto

---

**Documento generado:** `docs/AUDITORIA/reportes/INSTRUCCIONES_FASE11.md`  
**Fecha:** 2025-11-18

