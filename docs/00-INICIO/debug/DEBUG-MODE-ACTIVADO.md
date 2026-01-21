# ✅ Modo DEBUG Activado

**Fecha:** 2026-01-13  
**Estado:** ✅ ACTIVADO

---

## 🎯 Configuración Aplicada

Se ha añadido `DEBUG_MODE=true` al archivo de configuración:

**Archivo:** `backend/config.env`

```bash
# Debug Mode (sistema de debugging con evidencia de runtime)
DEBUG_MODE=true
DEBUG_SERVER_ENDPOINT=http://127.0.0.1:7242/ingest/e7169320-2f0f-4413-89c6-b60dbd32ca52
DEBUG_LOG_PATH=.cursor/debug.log
```

---

## 🚀 Próximos Pasos

### **1. Reiniciar el Backend**

El modo DEBUG se activará automáticamente al reiniciar el backend:

```powershell
# Si usas iniciar.ps1
.\iniciar.ps1

# O manualmente
cd backend
npm run dev
```

### **2. Verificar que Está Activo**

Cuando el backend inicie, deberías ver en la consola que el modo DEBUG está activo (si hay logs de inicio).

### **3. Reproducir el Problema**

Ahora puedes:
- 📤 Subir archivos
- 📊 Calcular KPIs
- ⚠️ Detectar eventos

**Todos los logs se guardarán automáticamente en:**
```
.cursor/debug.log
```

---

## 📖 Ver los Logs

### **Ver en Tiempo Real:**
```powershell
# Ver últimas líneas mientras se ejecuta
Get-Content .cursor\debug.log -Wait -Tail 20
```

### **Ver Todo:**
```powershell
Get-Content .cursor\debug.log
```

### **Ver Solo Errores:**
```powershell
Get-Content .cursor\debug.log | Select-String "Error|error"
```

### **Ver por Área:**
```powershell
# Upload
Get-Content .cursor\debug.log | Select-String "UnifiedFileProcessorV2"

# KPIs
Get-Content .cursor\debug.log | Select-String "KPIsSummaryService"

# Eventos
Get-Content .cursor\debug.log | Select-String "EventDetectorWithGPS"
```

---

## 🔍 Qué Esperar

### **Cuando Subas un Archivo:**
Verás logs como:
```json
{
  "location": "UnifiedFileProcessorV2.ts:103",
  "message": "Function entry: procesarArchivos",
  "data": { "archivosCount": 3 },
  "hypothesisId": "A"
}
```

### **Cuando Calcules KPIs:**
Verás logs como:
```json
{
  "location": "KPIsSummaryService.ts:89",
  "message": "Function entry: getSummary",
  "data": { "sessionIdsCount": 10 },
  "hypothesisId": "A"
}
```

### **Cuando Detectes Eventos:**
Verás logs como:
```json
{
  "location": "EventDetectorWithGPS.ts:124",
  "message": "Function entry: detectarYGuardarEventos",
  "data": { "sessionId": "session-123" },
  "hypothesisId": "A"
}
```

---

## ⚙️ Desactivar (Si Necesitas)

Si quieres desactivar el modo DEBUG temporalmente:

### **Opción 1: Comentar en config.env**
```bash
# DEBUG_MODE=false
```

### **Opción 2: Variable de Entorno (Sobrescribe)**
```powershell
$env:DEBUG_MODE="false"
npm run dev
```

---

## 📚 Documentación

Para más información:
- `QUICK-START-DEBUG.md` - Guía rápida
- `GUIA-PRACTICA-USO-DEBUG-MODE.md` - Guía completa
- `EJEMPLOS-PRACTICOS-DEBUG.md` - Ejemplos reales

---

## ✅ Checklist

- [x] DEBUG_MODE=true añadido a config.env
- [x] Log anterior limpiado (si existía)
- [ ] Backend reiniciado (hazlo ahora)
- [ ] Problema reproducido
- [ ] Logs analizados

---

**¡El modo DEBUG está activo! Reinicia el backend y empieza a usar.** 🚀
