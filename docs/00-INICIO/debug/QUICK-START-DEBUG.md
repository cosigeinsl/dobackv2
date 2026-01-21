# ⚡ Quick Start: Modo DEBUG en 3 Pasos

**Guía rápida para empezar a usar el modo DEBUG ahora mismo**

---

## 🚀 Paso 1: Activar (30 segundos)

```powershell
# Abre PowerShell en la carpeta del backend
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"

# Activa el modo DEBUG
$env:DEBUG_MODE="true"

# Limpia logs anteriores (opcional pero recomendado)
Remove-Item ..\.cursor\debug.log -ErrorAction SilentlyContinue

# Inicia el backend
npm run dev
```

✅ **Listo:** El modo DEBUG está activo

---

## 🔍 Paso 2: Reproducir el Problema (2 minutos)

**Haz lo que normalmente haces cuando encuentras el problema:**

- 📤 **Si es upload:** Sube un archivo
- 📊 **Si es KPIs:** Ve al Panel y calcula KPIs
- ⚠️ **Si es eventos:** Ve al módulo de Estabilidad

**Espera a que termine la operación.**

---

## 📖 Paso 3: Ver los Logs (1 minuto)

### **Opción A: Ver Todo (Archivo Pequeño)**
```powershell
# Ver todo el archivo
Get-Content ..\.cursor\debug.log
```

### **Opción B: Ver Solo Errores (Recomendado)**
```powershell
# Ver solo errores
Get-Content ..\.cursor\debug.log | Select-String "Error|error"
```

### **Opción C: Ver por Área**
```powershell
# Upload
Get-Content ..\.cursor\debug.log | Select-String "UnifiedFileProcessorV2"

# KPIs
Get-Content ..\.cursor\debug.log | Select-String "KPIsSummaryService"

# Eventos
Get-Content ..\.cursor\debug.log | Select-String "EventDetectorWithGPS"
```

---

## 🎯 ¿Qué Buscar?

### **Si el problema es Upload:**
Busca:
- `"archivosCount"` → ¿Se recibieron los archivos?
- `"gruposCount"` → ¿Se agruparon correctamente?
- `"correlatedSessionsCount"` → ¿Se correlacionaron?
- `"validSessionsCount"` → ¿Se validaron?

### **Si el problema es KPIs:**
Busca:
- `"sessionIdsCount"` → ¿Hay sesiones?
- `"totalSeconds"` → ¿Hay tiempo calculado?
- `"diff"` → ¿Hay inconsistencias?
- `"kmTotal"` → ¿Los valores son correctos?

### **Si el problema es Eventos:**
Busca:
- `"estabilidadConGPSCount"` → ¿Hay datos?
- `"si_clamped"` → ¿El SI es válido?
- `"guardados"` → ¿Se guardaron los eventos?

---

## 📊 Ejemplo Rápido

### **Problema:** "Upload no crea sesiones"

```powershell
# 1. Activar
$env:DEBUG_MODE="true"
Remove-Item ..\.cursor\debug.log -ErrorAction SilentlyContinue

# 2. Subir archivo (desde frontend)

# 3. Ver logs
Get-Content ..\.cursor\debug.log | Select-String "sesionesCreadas"
```

**Resultado esperado:**
```json
{
  "message": "Function exit: procesarArchivos",
  "data": {
    "sesionesCreadas": 0
  }
}
```

**Ahora busca por qué:**
```powershell
# Ver detección de sesiones
Get-Content ..\.cursor\debug.log | Select-String "Session detection"
```

---

## 🆘 Ayuda Rápida

### **"No veo el archivo debug.log"**
- ✅ Verifica que `DEBUG_MODE=true` esté activado
- ✅ Verifica que el backend esté corriendo
- ✅ Verifica la ruta: `.cursor/debug.log`

### **"Los logs están vacíos"**
- ✅ Asegúrate de haber reproducido el problema
- ✅ Verifica que estás ejecutando la operación correcta

### **"Los logs son muy largos"**
- ✅ Filtra por área específica (ver Opción C arriba)
- ✅ Busca solo errores (Opción B)

---

## 📚 Documentación Completa

Para más detalles, consulta:
- `GUIA-PRACTICA-USO-DEBUG-MODE.md` - Guía completa paso a paso
- `EJEMPLOS-PRACTICOS-DEBUG.md` - Ejemplos reales detallados

---

**¡Empieza ahora mismo!** 🚀
