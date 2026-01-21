# 💡 Ejemplos Prácticos de Uso del Modo DEBUG

**Fecha:** 2026-01-13  
**Ejemplos reales paso a paso**

---

## 📋 Ejemplo 1: "Upload no crea sesiones"

### **Situación:**
Subes 3 archivos (GPS, Estabilidad, Rotativo) pero solo se crean 2 sesiones.

### **Paso 1: Activar DEBUG**
```powershell
cd "c:\Users\Cosigein SL\Desktop\DobackSoft\backend"
$env:DEBUG_MODE="true"
Remove-Item ..\.cursor\debug.log -ErrorAction SilentlyContinue
npm run dev
```

### **Paso 2: Reproducir**
1. Ve al frontend
2. Sube los 3 archivos
3. Espera a que termine

### **Paso 3: Analizar Logs**
```powershell
# Ver entrada del procesador
Get-Content ..\.cursor\debug.log | Select-String '"hypothesisId":"A"' | Select-String "procesarArchivos"
```

**Resultado esperado:**
```json
{
  "location": "UnifiedFileProcessorV2.ts:103",
  "message": "Function entry: procesarArchivos",
  "data": {
    "archivosCount": 3,
    "organizationId": "org-123"
  },
  "hypothesisId": "A"
}
```
✅ **OK:** Se recibieron 3 archivos

### **Paso 4: Ver Agrupación**
```powershell
Get-Content ..\.cursor\debug.log | Select-String '"hypothesisId":"B"' | Select-String "File grouping"
```

**Si encuentras:**
```json
{
  "location": "UnifiedFileProcessorV2.ts:153",
  "message": "After File grouping",
  "data": {
    "gruposCount": 2
  }
}
```
⚠️ **PROBLEMA:** Solo 2 grupos (deberían ser 3)

### **Paso 5: Ver Detección de Sesiones**
```powershell
Get-Content ..\.cursor\debug.log | Select-String '"hypothesisId":"D"' | Select-String "Session detection"
```

**Si encuentras:**
```json
{
  "location": "UnifiedFileProcessorV2.ts:333",
  "message": "After Session detection",
  "data": {
    "estSessionsCount": 2,
    "gpsSessionsCount": 2,
    "rotSessionsCount": 1
  }
}
```
⚠️ **PROBLEMA:** El tercer archivo (Rotativo) no tiene sesiones detectadas

### **Conclusión:**
El archivo de Rotativo no tiene formato correcto o no tiene líneas de sesión. Revisa el archivo manualmente.

---

## 📋 Ejemplo 2: "KPIs muestran valores incorrectos"

### **Situación:**
El Panel muestra 0 horas de conducción cuando deberían ser 5 horas.

### **Paso 1: Activar DEBUG**
```powershell
$env:DEBUG_MODE="true"
Remove-Item .cursor\debug.log -ErrorAction SilentlyContinue
```

### **Paso 2: Reproducir**
1. Ve al Panel de Control
2. Selecciona fechas: 2026-01-10 a 2026-01-13
3. Selecciona un vehículo
4. Observa KPIs (muestran 0 horas)

### **Paso 3: Ver Entry Point**
```powershell
Get-Content .cursor\debug.log | Select-String "KPIsSummaryService" | Select-String '"hypothesisId":"A"'
```

**Resultado:**
```json
{
  "location": "KPIsSummaryService.ts:89",
  "message": "Function entry: getSummary",
  "data": {
    "sessionIdsCount": 0
  }
}
```
⚠️ **PROBLEMA:** No hay sessionIds

### **Paso 4: Ver Timeline**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"C"' | Select-String "Timeline calculation"
```

**Resultado:**
```json
{
  "location": "KPIsSummaryService.ts:116",
  "message": "After Timeline calculation",
  "data": {
    "totalSeconds": 0
  }
}
```
⚠️ **PROBLEMA:** Timeline está vacío porque no hay sessionIds

### **Conclusión:**
El frontend no está pasando sessionIds al backend. Revisa:
- ¿El endpoint de KPIs recibe sessionIds?
- ¿Los filtros de fecha están funcionando?
- ¿Hay sesiones en esas fechas?

---

## 📋 Ejemplo 3: "Eventos no se detectan"

### **Situación:**
Sabes que hay un evento crítico (SI = 0.15) pero no aparece en el sistema.

### **Paso 1: Activar DEBUG**
```powershell
$env:DEBUG_MODE="true"
Remove-Item .cursor\debug.log -ErrorAction SilentlyContinue
```

### **Paso 2: Reproducir**
1. Ve al módulo de Estabilidad
2. Selecciona la sesión con el evento conocido
3. Verifica que no aparece

### **Paso 3: Ver Correlación de Datos**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"B"' | Select-String "Data correlation"
```

**Resultado:**
```json
{
  "location": "EventDetectorWithGPS.ts:157",
  "message": "After Data correlation",
  "data": {
    "estabilidadConGPSCount": 0
  }
}
```
⚠️ **PROBLEMA:** No hay datos correlacionados

### **Paso 4: Ver Validación de SI**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"C"' | Select-String "SI validation"
```

**Si encuentras:**
```json
{
  "location": "EventDetectorWithGPS.ts:145",
  "message": "After SI validation",
  "data": {
    "si_raw": 0.15,
    "si_clamped": 0.15,
    "severidad": "GRAVE"
  }
}
```
✅ **OK:** El SI es válido y la severidad es correcta

### **Paso 5: Ver Creación de Eventos**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"D"' | Select-String "Event created"
```

**Si encuentras:**
```json
{
  "location": "EventDetectorWithGPS.ts:297",
  "message": "Event created",
  "data": {
    "tipo": "RIESGO_VUELCO",
    "severidad": "GRAVE",
    "si_clamped": 0.15
  }
}
```
✅ **OK:** El evento se crea

### **Paso 6: Ver Guardado en BD**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"E"' | Select-String "Database save"
```

**Si encuentras:**
```json
{
  "location": "EventDetectorWithGPS.ts:424",
  "message": "After Database save",
  "data": {
    "guardados": 0,
    "total": 1
  }
}
```
⚠️ **PROBLEMA:** El evento se detecta pero no se guarda (guardados: 0, total: 1)

### **Conclusión:**
El evento se detecta correctamente pero falla al guardarse en BD. Revisa:
- ¿Hay errores de BD en los logs?
- ¿El constraint único está rechazando el evento?
- ¿Hay problemas de conexión a BD?

---

## 📋 Ejemplo 4: "Inconsistencias en KPIs"

### **Situación:**
La suma de duraciones no coincide con el total reportado.

### **Paso 1: Activar DEBUG**
```powershell
$env:DEBUG_MODE="true"
Remove-Item .cursor\debug.log -ErrorAction SilentlyContinue
```

### **Paso 2: Reproducir**
1. Calcula KPIs
2. Observa que hay diferencia

### **Paso 3: Ver Validación de Consistencia**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"D"' | Select-String "Consistency"
```

**Resultado:**
```json
{
  "location": "KPIsSummaryService.ts:121",
  "message": "Error/Edge case: Inconsistencia en suma de claves vs timeline total: diff=3600",
  "data": {
    "sumOfAllKeys": 86400,
    "timelineTotal": 82800,
    "diff": 3600
  }
}
```
⚠️ **PROBLEMA:** Hay 3600 segundos (1 hora) de diferencia

### **Paso 4: Ver Timeline Calculation**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"C"' | Select-String "Timeline calculation"
```

**Revisa:**
- ¿Los `durations` están correctos?
- ¿Hay gaps no contabilizados?
- ¿Los `perDayTotals` suman correctamente?

### **Conclusión:**
Hay un problema en el cálculo de timeline. Revisa:
- Segmentos operacionales duplicados
- Gaps no contabilizados
- Errores de redondeo

---

## 🎯 Patrones Comunes

### **Patrón 1: "Count es 0"**
**Significa:** No hay datos en ese paso
**Solución:** Revisa el paso anterior

### **Patrón 2: "diff > threshold"**
**Significa:** Hay inconsistencia entre valores esperados y reales
**Solución:** Revisa el cálculo que genera la diferencia

### **Patrón 3: "Error/Edge case"**
**Significa:** Se detectó un error o caso edge
**Solución:** Revisa el `data` del log para ver detalles

### **Patrón 4: "found: false"**
**Significa:** No se encontró lo que se buscaba
**Solución:** Revisa los criterios de búsqueda

---

## 🔧 Scripts Útiles

### **Script 1: Ver Resumen de una Ejecución**
```powershell
# Ver todos los entry points
Get-Content .cursor\debug.log | Select-String "Function entry" | ForEach-Object {
    $json = $_ | ConvertFrom-Json
    Write-Host "$($json.location): $($json.message)"
}

# Ver todos los exit points
Get-Content .cursor\debug.log | Select-String "Function exit" | ForEach-Object {
    $json = $_ | ConvertFrom-Json
    Write-Host "$($json.location): $($json.message)"
    $json.data | ConvertTo-Json
}
```

### **Script 2: Ver Solo Errores**
```powershell
Get-Content .cursor\debug.log | Select-String "Error/Edge case" | ForEach-Object {
    $json = $_ | ConvertFrom-Json
    Write-Host "`n=== ERROR ==="
    Write-Host "Location: $($json.location)"
    Write-Host "Message: $($json.message)"
    Write-Host "Data:"
    $json.data | ConvertTo-Json -Depth 5
}
```

### **Script 3: Ver Flujo Completo de una Operación**
```powershell
# Ver flujo de upload
Get-Content .cursor\debug.log | Select-String "UnifiedFileProcessorV2" | ForEach-Object {
    $json = $_ | ConvertFrom-Json
    $time = [DateTimeOffset]::FromUnixTimeMilliseconds($json.timestamp).LocalDateTime.ToString("HH:mm:ss.fff")
    Write-Host "[$time] $($json.location): $($json.message)"
}
```

---

## ✅ Checklist de Análisis

Cuando analices logs, verifica:

- [ ] ¿Hay entry point? (¿Se llamó la función?)
- [ ] ¿Los parámetros son correctos? (¿sessionIds, archivos, etc.)
- [ ] ¿Hay datos en cada paso? (¿count > 0?)
- [ ] ¿Hay errores? (¿"Error/Edge case"?)
- [ ] ¿Los valores intermedios son correctos?
- [ ] ¿Hay inconsistencias? (¿diff > threshold?)
- [ ] ¿El exit point muestra el resultado esperado?

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13  
**Versión:** 1.0
