# ✅ CÓMO VERIFICAR "PUNTOS NEGROS"

## 🎯 ESTADO ACTUAL

✅ **575 eventos** generados con coordenadas PostGIS  
✅ **15 clusters** detectados en la base de datos  
🔄 **Sistema reiniciado** - Backend compilando  

---

## 📋 PASOS DE VERIFICACIÓN

### **1. Verificar que el backend está funcionando**

Abre PowerShell y ejecuta:

```powershell
Invoke-RestMethod -Method GET -Uri "http://localhost:9998/api/auth/verify" -Headers @{ "Authorization" = "Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjdhMWEzMWEyLThkMTAtNDQ3MC04ZmQxLTQ5NWU1MGY1MmEzMyIsImVtYWlsIjoiYWhlcm1vc29AcnVnZXhwb3J0LmRlIiwicm9sZSI6IkFETUlOIiwib3JnYW5pemF0aW9uSWQiOiJhNWRmYjBiNC1jNjA4LTRhOWUtYjQ3Yi1kNTdhMmU0ZDhjMjYiLCJpYXQiOjE3NjgyOTYzMDksImV4cCI6MTc2ODM4MjcwOX0.YsZl_pAL-yMP5JWCRLQ5kDYS05fn-oB-AfvHtYdjwd4" }
```

**Respuesta esperada:**
```json
{
  "success": true,
  "user": {
    "id": "7a1a31a2-8d10-4470-8fd1-495e50f52a33",
    "email": "ahermoso@rugexport.de",
    "role": "ADMIN"
  }
}
```

---

### **2. Abrir el navegador**

1. Abre **Chrome/Edge** en modo normal (no incógnito)
2. Navega a: `http://localhost:5174`
3. **Presiona `Ctrl + Shift + R`** para limpiar caché

---

### **3. Ir a "Puntos Negros"**

1. Menú lateral → **Operaciones**
2. Click en **"Puntos Negros"** 🗺️

---

### **4. Configurar filtros correctos**

**⚠️ IMPORTANTE: Usa las fechas correctas**

```
Fecha inicio: 04/10/2025
Fecha fin:    09/12/2025  
Frecuencia mínima: 2
Radio de clustering: 30 metros
Modo: Clustering
```

---

### **5. Esperar carga**

- ⏳ **5-10 segundos** para que carguen los datos
- El backend ejecuta query PostGIS (puede tardar)

---

### **6. Verificar resultados esperados**

✅ **Mapa:**
- **15 marcadores** (clusters) en el mapa
- Colores: 🟢 Verde (leves), 🟡 Amarillo (moderadas), 🔴 Rojo (graves)
- Concentración en:
  - Alcobendas (zona 40.460775, -3.866187)
  - Las Rozas (zona 40.520112, -3.887581)

✅ **Tabla de Ranking:**
- **15 filas** con clusters ordenados por frecuencia
- Columnas: Ubicación, Frecuencia, Última Ocurrencia, Severidad

✅ **Estadísticas:**
```
Total eventos: 575
Clusters: 15
Graves: ~50-100
Moderadas: ~200-300
Leves: ~200-300
```

---

## 🚨 SI NO SE MUESTRA NADA

### **Diagnóstico 1: Backend no responde**

```powershell
# Verificar si el backend está funcionando
Invoke-WebRequest -Uri "http://localhost:9998/api/auth/verify" -UseBasicParsing
```

Si falla → **Espera 2-3 minutos más** para compilación inicial.

---

### **Diagnóstico 2: Error TDZ persiste**

Abre DevTools del navegador (`F12`) y busca en Console:

```
Cannot access 'events' before initialization
```

Si aparece → El backend sigue con código en caché.

**Solución:**
```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
.\REINICIAR_BACKEND_AHORA.ps1
```

---

### **Diagnóstico 3: Fechas incorrectas**

Si usaste fechas diferentes a **04/10/2025 - 09/12/2025**, no verás datos.

Los eventos están **SOLO** en ese rango de fechas.

---

## 📊 CONSULTA DIRECTA EN BD (OPCIONAL)

Si quieres verificar directamente en la base de datos:

```sql
-- Verificar eventos
SELECT 
    COUNT(*) as total_events,
    COUNT(geog) as con_geog,
    MIN(DATE(timestamp)) as fecha_min,
    MAX(DATE(timestamp)) as fecha_max
FROM stability_events
WHERE session_id IN (
    SELECT id FROM "Session" 
    WHERE "organizationId" = 'a5dfb0b4-c608-4a9e-b47b-d57a2e4d8c26'
);

-- Resultado esperado:
-- total_events: 575
-- con_geog: 575
-- fecha_min: 2025-10-04
-- fecha_max: 2025-12-09
```

---

## ✅ CONFIRMACIÓN FINAL

Una vez que veas datos en "Puntos Negros", responde con:

```
✅ FUNCIONANDO - Veo X clusters en el mapa
```

O si hay problemas:

```
❌ NO FUNCIONA - [descripción del problema]
```

---

**Última actualización**: 13/01/2026 15:25  
**Versión**: 1.0 - Guía de Verificación
