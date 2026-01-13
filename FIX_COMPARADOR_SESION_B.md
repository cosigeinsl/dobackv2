# 🔧 FIX: Comparador no carga Sesión B

**Problema:** Al seleccionar un vehículo en la Sesión B del comparador, no carga las sesiones disponibles.

---

## 🔍 DEBUGGING AÑADIDO

He añadido logs detallados en `VehicleSessionSelector.tsx` para diagnosticar:

1. ✅ Cuando se selecciona un vehículo
2. ✅ Respuesta del endpoint `/api/sessions`
3. ✅ Filtrado de sesiones con GPS
4. ✅ Mapeo de sesiones
5. ✅ Errores específicos

---

## 🧪 CÓMO DIAGNOSTICAR

### **Paso 1: Abre el comparador**
```
1. Ve a /formacion/visor
2. Selecciona vehículo y fecha
3. Click 🟣 Comparar
4. Abre DevTools (F12) → Console
```

### **Paso 2: Selecciona vehículo en Sesión B**
```
1. En el comparador, lado derecho (Sesión B)
2. Despliega selector de vehículo
3. Selecciona un vehículo (ej: 11.11)
4. Mira la consola
```

### **Paso 3: Lee los logs**

**Logs esperados:**
```
🔍 Cargando sesiones para vehículo: 57fb462e-129a-4d4b-b6d2-414deadc5ba6
📥 Respuesta de /api/sessions: {success: true, dataExists: true, isArray: true, count: 15}
✅ Sesiones con GPS: 12 de 15 total
✅ Sesiones mapeadas: 12 [...]
```

**Errores posibles:**

#### **Error 1: No hay respuesta**
```
❌ Error cargando sesiones: {error: "Network Error", vehicleId: "...", endpoint: "/api/sessions?..."}
```
**Solución:** Backend caído, ejecuta `.\iniciar.ps1`

#### **Error 2: Sesiones sin GPS**
```
✅ Sesiones con GPS: 0 de 15 total
```
**Causa:** Todas las sesiones tienen `pointsCount = 0`  
**Solución:** Selecciona otro vehículo con datos GPS

#### **Error 3: Formato incorrecto**
```
⚠️ No hay datos de sesiones o formato incorrecto
```
**Causa:** El endpoint no devuelve el formato esperado  
**Solución:** Verificar endpoint en backend

---

## 🔧 SOLUCIONES

### **Solución 1: Verificar endpoint backend**

```powershell
# Probar el endpoint directamente
$token = "TU_TOKEN_AQUI"
Invoke-WebRequest -Uri "http://localhost:9998/api/sessions?vehicleId=57fb462e-129a-4d4b-b6d2-414deadc5ba6&limit=20" `
    -Headers @{Authorization="Bearer $token"} `
    -UseBasicParsing
```

**Respuesta esperada:**
```json
{
  "success": true,
  "data": [
    {
      "id": "session-id-123",
      "vehicleId": "vehicle-id-456",
      "startTime": "2025-12-07T10:00:00Z",
      "endTime": "2025-12-07T11:00:00Z",
      "pointsCount": 1500,
      ...
    }
  ]
}
```

### **Solución 2: Usar endpoint alternativo**

Si `/api/sessions` no funciona, cambiar a:
```typescript
// En VehicleSessionSelector.tsx línea 89
const data = await apiService.get(`/api/telemetry-v2/sessions?vehicleId=${selectedVehicleId}&limit=20`);
```

### **Solución 3: Logs del backend**

```powershell
# Ver logs del backend
Get-Content "logs\backend_*.log" -Tail 50 -Wait

# Buscar errores relacionados con /api/sessions
Select-String -Path "logs\backend_*.log" -Pattern "GET /sessions"
```

---

## 📊 VERIFICAR DATOS EN BD

```sql
-- Ver sesiones de un vehículo específico
SELECT 
    id,
    "vehicleId",
    "startedAt",
    "endedAt",
    "pointsCount"
FROM "Session"
WHERE "vehicleId" = '57fb462e-129a-4d4b-b6d2-414deadc5ba6'
    AND "pointsCount" > 0
ORDER BY "startedAt" DESC
LIMIT 10;

-- Contar sesiones por vehículo con GPS
SELECT 
    "vehicleId",
    v.name as vehicle_name,
    COUNT(*) as total_sessions,
    SUM(CASE WHEN "pointsCount" > 0 THEN 1 ELSE 0 END) as sessions_with_gps
FROM "Session" s
LEFT JOIN "Vehicle" v ON s."vehicleId" = v.id
GROUP BY "vehicleId", v.name
ORDER BY total_sessions DESC;
```

---

## 🎯 TESTING MANUAL

### **Test 1: Selección básica**
```
1. Abre comparador
2. Sesión A: Ya pre-seleccionada
3. Sesión B:
   a. Selecciona vehículo "11.11"
   b. Espera 2 segundos
   c. Despliega selector de sesión
   d. ¿Hay sesiones disponibles?
```

### **Test 2: Cambio de vehículo**
```
1. Sesión B: Selecciona vehículo "41.11"
2. Mira consola: ¿Logs de carga?
3. Despliega selector de sesión
4. ¿Hay sesiones?
5. Cambia a otro vehículo
6. ¿Se actualizan las sesiones?
```

### **Test 3: Vehículo sin datos**
```
1. Sesión B: Selecciona vehículo sin datos GPS
2. Despliega selector de sesión
3. ¿Mensaje de "sin sesiones" o vacío?
4. Mira consola: "Sesiones con GPS: 0"
```

---

## 🚨 SI AÚN NO FUNCIONA

### **Revisar ruta en backend:**

```typescript
// backend/src/routes/dashboard.ts (línea ~103)
router.get('/sessions', async (req, res) => {
    // Verificar que devuelve:
    // - success: true
    // - data: Array<Session>
});
```

### **Alternativa: Usar endpoint telemetry-v2:**

```typescript
// Cambiar en VehicleSessionSelector.tsx
const data = await apiService.get(
    `/api/telemetry-v2/sessions?vehicleId=${selectedVehicleId}&limit=20`
);
```

### **Verificar autenticación:**

```javascript
// En consola (F12)
const token = localStorage.getItem('auth_token');
console.log('Token:', token ? 'Existe' : 'NO existe');

// Si no existe, re-loguéate
```

---

## ✅ CHECKLIST DE VERIFICACIÓN

- [ ] Logs aparecen en consola al seleccionar vehículo B
- [ ] Respuesta de API es `success: true`
- [ ] `dataExists: true` y `isArray: true`
- [ ] `count` > 0
- [ ] Sesiones con GPS > 0
- [ ] Selector de sesión se habilita
- [ ] Aparecen opciones en el selector
- [ ] Se puede seleccionar una sesión
- [ ] Carga el mapa de la sesión B

---

## 📝 CAMBIOS REALIZADOS

1. ✅ Añadidos logs detallados en `VehicleSessionSelector.tsx`
2. ✅ Mejor manejo de errores
3. ✅ Información de debugging más completa
4. ✅ Documentación de troubleshooting

---

## 🔄 PRÓXIMO PASO

**EJECUTA EL TEST Y ENVÍAME:**

1. **Logs de la consola** cuando seleccionas vehículo B
2. **Captura de pantalla** del selector de sesión B
3. **¿Qué mensaje aparece?** (si hay alguno)

Con esa información sabré exactamente qué está fallando.

---

**Fecha:** 2026-01-13 17:20  
**Archivo modificado:** `frontend/src/components/selectors/VehicleSessionSelector.tsx`
