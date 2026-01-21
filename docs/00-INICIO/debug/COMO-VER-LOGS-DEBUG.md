# 📖 Cómo Ver los Logs de DEBUG

**Guía rápida para ver los logs una vez que el backend esté corriendo**

---

## ✅ Verificación Inicial

### **1. ¿El Backend Está Corriendo?**

```powershell
# Verificar procesos Node
Get-Process -Name node -ErrorAction SilentlyContinue
```

Si no hay procesos, **necesitas iniciar el backend primero:**
```powershell
cd backend
npm run dev
```

### **2. ¿El Modo DEBUG Está Activo?**

Verifica en `backend/config.env`:
```bash
DEBUG_MODE=true
```

Si está en `false` o no existe, cámbialo a `true` y reinicia el backend.

---

## 🔍 Ver los Logs

### **Opción 1: Ver Todo el Archivo**

```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft"
Get-Content .cursor\debug.log
```

### **Opción 2: Ver Solo Errores (Recomendado)**

```powershell
Get-Content .cursor\debug.log | Select-String "Error|error"
```

### **Opción 3: Ver en Tiempo Real (Mientras se Ejecuta)**

```powershell
Get-Content .cursor\debug.log -Wait -Tail 20
```

### **Opción 4: Ver por Área Específica**

```powershell
# Upload
Get-Content .cursor\debug.log | Select-String "UnifiedFileProcessorV2"

# KPIs
Get-Content .cursor\debug.log | Select-String "KPIsSummaryService"

# Eventos
Get-Content .cursor\debug.log | Select-String "EventDetectorWithGPS"
```

### **Opción 5: Ver por Hipótesis**

```powershell
# Hipótesis A (Entry points)
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"A"'

# Hipótesis B (Correlación)
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"B"'

# Hipótesis D (Detección)
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"D"'
```

---

## 📊 Formatear los Logs (Si Tienes jq)

Si tienes `jq` instalado, puedes formatear los logs:

```powershell
Get-Content .cursor\debug.log | ForEach-Object {
    try {
        $_ | ConvertFrom-Json | ConvertTo-Json -Depth 5
    } catch {
        $_
    }
}
```

---

## 🎯 Ejemplos de Uso

### **Ejemplo 1: Ver Errores de Upload**

```powershell
Get-Content .cursor\debug.log | Select-String "UnifiedFileProcessorV2" | Select-String "Error|error"
```

### **Ejemplo 2: Ver Cálculo de KPIs**

```powershell
Get-Content .cursor\debug.log | Select-String "KPIsSummaryService" | Select-String "After"
```

### **Ejemplo 3: Ver Detección de Eventos**

```powerscript
Get-Content .cursor\debug.log | Select-String "EventDetectorWithGPS" | Select-String "Event created"
```

---

## ⚠️ Si el Archivo No Existe

Si ves el error:
```
No se encuentra la ruta de acceso '...debug.log' porque no existe.
```

**Significa que:**
1. El backend no está corriendo, O
2. El modo DEBUG no está activo, O
3. Aún no has ejecutado ninguna operación que genere logs

**Solución:**
1. Verifica que `DEBUG_MODE=true` en `backend/config.env`
2. Reinicia el backend
3. Ejecuta alguna operación (upload, KPIs, eventos)
4. El archivo se creará automáticamente

---

## 📝 Estructura de un Log

Cada línea es un objeto JSON independiente:

```json
{
  "location": "UnifiedFileProcessorV2.ts:103",
  "message": "Function entry: procesarArchivos",
  "data": {
    "archivosCount": 3,
    "organizationId": "org-123"
  },
  "hypothesisId": "A",
  "sessionId": "debug-session",
  "runId": "run1",
  "timestamp": 1734567890123
}
```

---

## 🔧 Scripts Útiles

### **Contar Logs por Tipo**

```powershell
# Contar total de logs
(Get-Content .cursor\debug.log | Measure-Object -Line).Lines

# Contar logs de errores
(Get-Content .cursor\debug.log | Select-String "Error|error" | Measure-Object).Count

# Contar por hipótesis
(Get-Content .cursor\debug.log | Select-String '"hypothesisId":"A"' | Measure-Object).Count
```

### **Ver Últimos 10 Logs**

```powershell
Get-Content .cursor\debug.log -Tail 10
```

### **Buscar un Valor Específico**

```powershell
# Buscar un sessionId específico
Get-Content .cursor\debug.log | Select-String "session-123"

# Buscar un organizationId
Get-Content .cursor\debug.log | Select-String "org-456"
```

---

## ✅ Checklist

- [ ] Backend está corriendo
- [ ] DEBUG_MODE=true en config.env
- [ ] Backend reiniciado después de cambiar config.env
- [ ] Operación ejecutada (upload/KPIs/eventos)
- [ ] Archivo .cursor/debug.log existe
- [ ] Logs se pueden leer

---

**¡Listo para analizar logs!** 🚀
