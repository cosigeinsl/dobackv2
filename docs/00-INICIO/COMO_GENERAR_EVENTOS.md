# 🚀 CÓMO GENERAR EVENTOS DE ESTABILIDAD

## ✅ ENDPOINT ENCONTRADO

Tu aplicación **YA TIENE** un endpoint de reprocesamiento:

```
POST http://localhost:9998/api/generate-events
```

---

## 📋 OPCIONES DISPONIBLES

### **OPCIÓN A: Generar eventos para TODAS las sesiones sin eventos** (Recomendado)

```http
POST http://localhost:9998/api/generate-events
Content-Type: application/json
Authorization: Bearer <tu-token>

{
  "force": false
}
```

**Características**:
- ✅ Procesa SOLO sesiones sin eventos
- ✅ Más rápido (no reprocesa lo que ya existe)
- ✅ Seguro (no elimina eventos existentes)

---

### **OPCIÓN B: Regenerar eventos para TODAS las sesiones** (Force)

```http
POST http://localhost:9998/api/generate-events
Content-Type: application/json
Authorization: Bearer <tu-token>

{
  "force": true
}
```

**Características**:
- ⚠️ Elimina TODOS los eventos existentes
- ⚠️ Regenera eventos para TODAS las 206 sesiones
- ⚠️ Más lento (procesa todo desde cero)
- ✅ Útil si los eventos existentes tienen problemas

---

### **OPCIÓN C: Regenerar eventos para UNA sesión específica**

```http
POST http://localhost:9998/api/generate-events/session/<session-id>
Content-Type: application/json
Authorization: Bearer <tu-token>

{
  "force": true
}
```

---

## 🖥️ CÓMO EJECUTARLO DESDE POSTMAN/INSOMNIA

### **1. Obtener tu token JWT**

1. Abre el **navegador** (http://localhost:5174)
2. Abre **DevTools** (F12)
3. Ve a **Application** (Chrome) o **Storage** (Firefox)
4. Busca **Cookies** → `http://localhost:5174`
5. Copia el valor de la cookie **`auth_token`**

---

### **2. Configurar Postman**

1. **Method**: `POST`
2. **URL**: `http://localhost:9998/api/generate-events`
3. **Headers**:
   ```
   Content-Type: application/json
   Authorization: Bearer <pegar-tu-token-aquí>
   ```
4. **Body** (raw JSON):
   ```json
   {
     "force": false
   }
   ```
5. **Click en "Send"**

---

### **3. Ejecutar con cURL (desde PowerShell)**

```powershell
# OPCIÓN A: Solo sesiones sin eventos
$token = "tu-token-aquí"
$body = @{ force = $false } | ConvertTo-Json

Invoke-RestMethod -Method POST `
  -Uri "http://localhost:9998/api/generate-events" `
  -Headers @{
    "Content-Type" = "application/json"
    "Authorization" = "Bearer $token"
  } `
  -Body $body
```

```powershell
# OPCIÓN B: Regenerar TODO (force)
$token = "tu-token-aquí"
$body = @{ force = $true } | ConvertTo-Json

Invoke-RestMethod -Method POST `
  -Uri "http://localhost:9998/api/generate-events" `
  -Headers @{
    "Content-Type" = "application/json"
    "Authorization" = "Bearer $token"
  } `
  -Body $body
```

---

## 📊 RESPUESTA ESPERADA

```json
{
  "success": true,
  "message": "Eventos generados: 45230 eventos en 206 sesiones",
  "data": {
    "sesionesTotales": 206,
    "sesionesProcesadas": 206,
    "sesionesConError": 0,
    "totalEventosGenerados": 45230,
    "totalEventosBD": 45230,
    "resultados": [
      {
        "sessionId": "c7d24b8e-9fef-4175-a968-18bac2b8b951",
        "vehicleIdentifier": "A64-SV03",
        "eventosNuevos": 215,
        "status": "processed"
      },
      // ... más resultados
    ]
  }
}
```

---

## ⏱️ TIEMPO ESTIMADO

- **206 sesiones** con **4.6M mediciones**
- **Estimado**: 5-15 minutos dependiendo de tu hardware
- El endpoint devuelve respuesta cuando **TERMINA** (no es asíncrono)

---

## 🔍 MONITOREO

### **Durante la ejecución:**

Mira la **ventana del backend** (PowerShell) para ver el progreso:

```
🚀 Iniciando generación masiva de eventos
📊 Encontradas 206 sesiones totales
📊 Sesiones sin eventos: 206 de 206
✅ Sesión c7d24b8e-9fef-4175-a968-18bac2b8b951: 215 eventos generados
✅ Sesión 9cb5299f-3ec6-4ffb-bf5a-19868d116cf3: 18 eventos generados
...
📊 Generación masiva de eventos completada
```

---

## ✅ VERIFICACIÓN

### **1. Verificar en Base de Datos**

```sql
-- Verificar que se generaron eventos
SELECT 
    COUNT(*) as total_eventos,
    COUNT(geog) as con_geog,
    MIN(DATE(timestamp)) as fecha_min,
    MAX(DATE(timestamp)) as fecha_max
FROM stability_events;

-- Resultado esperado:
-- total_eventos | con_geog | fecha_min  | fecha_max
-- ------------- | -------- | ---------- | ----------
--         45230 |    45230 | 2025-09-30 | 2025-12-09
```

### **2. Verificar en Frontend**

1. **Recarga el frontend** → `Ctrl + Shift + R`
2. **Ve a "Puntos Negros"** 🗺️
3. **Selecciona fechas:** `2025-09-30` a `2025-12-09`
4. **Espera 5-10 segundos**
5. **Deberías ver:**
   - ✅ Mapa con puntos
   - ✅ Tabla de ranking con datos
   - ✅ Estadísticas no-cero

---

## ⚠️ NOTAS IMPORTANTES

### **¿Por qué las sesiones son de 2026-01-02 pero los datos de 2025?**

Es **NORMAL**. La fecha de creación de la sesión en la BD **NO es** la fecha de los datos.

Los archivos CSV contienen datos del **30/09/2025 al 09/12/2025**, pero fueron subidos/procesados el **02/01/2026**.

### **¿Qué hace el detector?**

El `EventDetectorWithGPS`:
1. Lee `StabilityMeasurement` (datos brutos: ax, ay, SI, roll, pitch, etc.)
2. Detecta eventos (curvas peligrosas, frenadas, exceso SI, etc.)
3. Calcula `turnDirection`, `lateralAccel`, `longitudinalAccel`, etc.
4. Guarda en `stability_events` con columna `geog` (PostGIS)

---

## 🆘 SI ALGO FALLA

### **Error: "Unauthorized"**
- ✅ Verifica que copiaste bien el token JWT
- ✅ Asegúrate de incluir "Bearer " antes del token

### **Error: "Session timeout"**
- ✅ El token expiró - obtén uno nuevo del navegador
- ✅ Reinicia la sesión en el navegador

### **Tarda mucho (>20 minutos)**
- ⚠️ Es normal con 4.6M mediciones
- ✅ Deja que termine - el endpoint devuelve cuando acaba
- ✅ Mira logs del backend para ver progreso

---

## 📞 PRÓXIMO PASO

**Ejecuta el comando** y dime:
1. ¿Cuántos eventos se generaron?
2. ¿Cuánto tardó?
3. ¿Algún error?

Después verificaremos "Puntos Negros" con las **fechas correctas** (2025-09-30 a 2025-12-09).

---

**Documento creado**: 13/01/2026 14:45  
**Autor**: Asistente Cursor AI  
**Versión**: 1.0 - Guía de Generación de Eventos
