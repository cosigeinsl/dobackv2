# 📖 Guía Práctica: Cómo Usar el Modo DEBUG

**Fecha:** 2026-01-13  
**Para:** Desarrolladores y usuarios técnicos de DobackSoft

---

## 🎯 ¿Qué es el Modo DEBUG?

El modo DEBUG es un sistema que **registra información detallada** de lo que ocurre en tiempo real cuando ejecutas operaciones críticas (subir archivos, detectar eventos, calcular KPIs). 

**En lugar de adivinar qué falla, verás exactamente qué está pasando.**

---

## 🚀 Paso 1: Activar el Modo DEBUG

### **Opción A: Variable de Entorno Temporal (Recomendado para pruebas)**

```powershell
# En PowerShell, antes de iniciar el backend
$env:DEBUG_MODE="true"
npm run dev
```

### **Opción B: Añadir a config.env (Para sesiones largas)**

1. Abre el archivo `backend/config.env` (o `.env`)
2. Añade esta línea:
   ```bash
   DEBUG_MODE=true
   ```
3. Reinicia el backend

### **Opción C: Al iniciar con iniciar.ps1**

Modifica temporalmente `iniciar.ps1` para incluir:
```powershell
$env:DEBUG_MODE="true"
```

---

## 📝 Paso 2: Reproducir el Problema

Una vez activado el modo DEBUG, **reproduce el problema** que quieres investigar:

### **Ejemplo 1: Problema con Upload**
1. Ve al módulo de Upload en el frontend
2. Sube un archivo que sabes que tiene problemas
3. Espera a que termine el procesamiento

### **Ejemplo 2: Problema con KPIs**
1. Ve al Panel de Control o módulo de KPIs
2. Selecciona filtros (fechas, vehículos)
3. Observa si los valores son incorrectos

### **Ejemplo 3: Problema con Eventos**
1. Ve al módulo de Estabilidad o Eventos
2. Busca eventos que deberían estar pero no aparecen
3. O eventos con severidad incorrecta

---

## 🔍 Paso 3: Encontrar los Logs

Los logs se guardan en:
```
.cursor/debug.log
```

**Ruta completa:**
```
c:\Users\Cosigein SL\Desktop\DobackSoft\.cursor\debug.log
```

---

## 📊 Paso 4: Leer los Logs

### **Formato de los Logs**

Los logs están en formato **NDJSON** (una línea JSON por log). Cada línea es un objeto JSON independiente.

### **Estructura de un Log:**

```json
{
  "location": "UnifiedFileProcessorV2.ts:103",
  "message": "Function entry: procesarArchivos",
  "data": {
    "archivosCount": 3,
    "organizationId": "org-123",
    "userId": "user-456"
  },
  "hypothesisId": "A",
  "sessionId": "debug-session",
  "runId": "run1",
  "timestamp": 1734567890123
}
```

### **Campos Importantes:**

- **`location`**: Archivo y línea donde ocurrió el log
- **`message`**: Descripción de lo que está pasando
- **`data`**: Valores relevantes (parámetros, resultados, etc.)
- **`hypothesisId`**: Letra que identifica la hipótesis (A, B, C, etc.)
- **`timestamp`**: Momento exacto en milisegundos

---

## 🛠️ Paso 5: Analizar los Logs

### **Método 1: Leer Directamente (Archivo Pequeño)**

Si el archivo es pequeño (<1000 líneas):

```powershell
# Ver todo el archivo
Get-Content .cursor/debug.log

# Ver últimas 50 líneas
Get-Content .cursor/debug.log -Tail 50
```

### **Método 2: Filtrar por Hipótesis (Recomendado)**

Si quieres ver solo logs de una hipótesis específica:

```powershell
# Ver solo logs de hipótesis A (Entry point)
Get-Content .cursor/debug.log | Select-String '"hypothesisId":"A"'

# Ver solo logs de hipótesis D (Detección de sesiones)
Get-Content .cursor/debug.log | Select-String '"hypothesisId":"D"'
```

### **Método 3: Filtrar por Ubicación**

Si quieres ver solo logs de un archivo específico:

```powershell
# Ver solo logs de UnifiedFileProcessorV2
Get-Content .cursor/debug.log | Select-String "UnifiedFileProcessorV2"

# Ver solo logs de KPIsSummaryService
Get-Content .cursor/debug.log | Select-String "KPIsSummaryService"
```

### **Método 4: Buscar Errores**

```powershell
# Ver solo logs de errores
Get-Content .cursor/debug.log | Select-String "Error|error"
```

### **Método 5: Usar jq (Si está instalado)**

Si tienes `jq` instalado, puedes formatear los logs:

```powershell
# Ver logs formateados
Get-Content .cursor/debug.log | ForEach-Object { $_ | ConvertFrom-Json | ConvertTo-Json -Depth 10 }
```

---

## 📋 Paso 6: Interpretar los Logs

### **Ejemplo Real: Problema con Upload**

Imagina que subiste 3 archivos pero solo se crearon 2 sesiones. Los logs te mostrarán:

#### **1. Entry Point (Hipótesis A):**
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
**Interpretación:** ✅ Se recibieron 3 archivos correctamente

#### **2. Agrupación (Hipótesis B):**
```json
{
  "location": "UnifiedFileProcessorV2.ts:153",
  "message": "After File grouping",
  "data": {
    "gruposCount": 2
  },
  "hypothesisId": "B"
}
```
**Interpretación:** ⚠️ Solo se crearon 2 grupos (deberían ser 3)

#### **3. Detección de Sesiones (Hipótesis D):**
```json
{
  "location": "UnifiedFileProcessorV2.ts:333",
  "message": "After Session detection",
  "data": {
    "estSessionsCount": 2,
    "gpsSessionsCount": 2,
    "rotSessionsCount": 1
  },
  "hypothesisId": "D"
}
```
**Interpretación:** ⚠️ El tercer archivo no tiene sesiones detectadas

**Conclusión:** El problema está en la detección de sesiones del tercer archivo.

---

## 🎯 Casos de Uso Comunes

### **Caso 1: "Los KPIs no coinciden con los datos"**

**Pasos:**
1. Activa `DEBUG_MODE=true`
2. Calcula KPIs desde el frontend
3. Busca en logs:
   ```powershell
   Get-Content .cursor/debug.log | Select-String "KPIsSummaryService"
   ```
4. Revisa:
   - **Hipótesis D:** Validación de consistencia (¿hay diferencias?)
   - **Hipótesis F:** Cálculo de actividad (¿km_total correcto?)
   - **Hipótesis G:** Cálculo de estabilidad (¿total_incidents correcto?)

**Qué buscar:**
- Inconsistencias en `sumOfAllKeys vs timelineTotal`
- Valores intermedios que no coinciden
- Errores en cálculos específicos

---

### **Caso 2: "No se detectan eventos cuando deberían"**

**Pasos:**
1. Activa `DEBUG_MODE=true`
2. Procesa una sesión con eventos conocidos
3. Busca en logs:
   ```powershell
   Get-Content .cursor/debug.log | Select-String "EventDetectorWithGPS"
   ```
4. Revisa:
   - **Hipótesis B:** ¿Hay datos correlacionados?
   - **Hipótesis C:** ¿El SI es válido? (¿si_clamped < 0.50?)
   - **Hipótesis D:** ¿Se crean eventos pero no se guardan?

**Qué buscar:**
- `estabilidadConGPSCount: 0` → No hay datos
- `si_clamped: 0.60` → SI demasiado alto (no se crea evento)
- `guardados: 0` → Eventos detectados pero no guardados

---

### **Caso 3: "El upload falla sin error claro"**

**Pasos:**
1. Activa `DEBUG_MODE=true`
2. Sube el archivo problemático
3. Busca en logs:
   ```powershell
   Get-Content .cursor/debug.log | Select-String "UnifiedFileProcessorV2"
   ```
4. Revisa:
   - **Hipótesis A:** ¿Foreign keys válidas?
   - **Hipótesis B:** ¿Archivos agrupados correctamente?
   - **Hipótesis E:** ¿Correlación temporal funciona?
   - **Hipótesis F:** ¿Validación rechaza sesiones?

**Qué buscar:**
- `valid: false` en foreign keys
- `correlatedSessionsCount: 0` → Correlación falló
- `invalidSessionsCount > 0` → Sesiones rechazadas (ver razones)

---

## 🔧 Herramientas Útiles

### **1. Limpiar Logs Antes de Cada Prueba**

```powershell
# Borrar logs anteriores
Remove-Item .cursor/debug.log -ErrorAction SilentlyContinue
```

### **2. Contar Logs por Hipótesis**

```powershell
# Contar cuántos logs de cada hipótesis
Get-Content .cursor/debug.log | Select-String '"hypothesisId":"A"' | Measure-Object
Get-Content .cursor/debug.log | Select-String '"hypothesisId":"B"' | Measure-Object
```

### **3. Extraer Solo los Datos Relevantes**

```powershell
# Ver solo los valores de data
Get-Content .cursor/debug.log | Select-String '"data":' | ForEach-Object {
    $json = $_ | ConvertFrom-Json
    Write-Host "$($json.location): $($json.message)"
    $json.data | ConvertTo-Json
}
```

---

## 📊 Mapa de Hipótesis

### **Upload (UnifiedFileProcessorV2):**
- **A:** Entry point, validación foreign keys
- **B:** Agrupación de archivos, filtros
- **C:** Procesamiento de grupos
- **D:** Detección de sesiones
- **E:** Correlación temporal
- **F:** Validación de sesiones

### **Eventos (EventDetectorWithGPS):**
- **A:** Entry point
- **B:** Correlación de datos
- **B1:** Creación de mapa de rotativo
- **B2:** Búsqueda de estado rotativo
- **C:** Validación de SI
- **D:** Creación de eventos
- **E:** Guardado en BD

### **KPIs (KPIsSummaryService):**
- **A:** Entry point
- **B:** KPIs precomputados
- **C:** Cálculo de timeline
- **D:** Validación de consistencia
- **E:** Validación diaria
- **F:** Cálculo de actividad
- **G:** Cálculo de estabilidad
- **H:** Cálculo de quality
- **I:** Construcción del resumen

---

## ⚠️ Consejos Importantes

### **1. Limpia Logs Antes de Cada Prueba**
```powershell
Remove-Item .cursor/debug.log -ErrorAction SilentlyContinue
```
Esto evita confusión con logs antiguos.

### **2. Activa Solo Cuando Necesites**
El modo DEBUG añade overhead (aunque mínimo). Actívalo solo cuando:
- Tienes un problema específico
- Quieres verificar un fix
- Estás desarrollando una nueva feature

### **3. Desactiva en Producción**
```bash
# Asegúrate de que NO esté activado en producción
DEBUG_MODE=false  # o simplemente no definirlo
```

### **4. Los Logs Pueden Ser Grandes**
Si procesas muchos archivos o sesiones, el archivo puede crecer. Considera:
- Limpiar después de cada análisis
- Filtrar solo lo que necesitas
- Usar herramientas de análisis (jq, grep, etc.)

---

## 🎓 Ejemplo Completo: Debugging de KPIs

### **Problema:** "Los KPIs muestran 0 horas de conducción cuando deberían ser 5 horas"

### **Pasos:**

1. **Activar DEBUG:**
   ```powershell
   $env:DEBUG_MODE="true"
   Remove-Item .cursor/debug.log -ErrorAction SilentlyContinue
   ```

2. **Reproducir:**
   - Ir al Panel de Control
   - Seleccionar fechas y vehículo
   - Ver KPIs (muestran 0 horas)

3. **Analizar Logs:**
   ```powershell
   # Ver timeline calculation
   Get-Content .cursor/debug.log | Select-String "Timeline calculation"
   ```

4. **Encontrar el Problema:**
   ```json
   {
     "location": "KPIsSummaryService.ts:116",
     "message": "After Timeline calculation",
     "data": {
       "totalSeconds": 0,
       "durationsKeys": []
     }
   }
   ```
   **Problema encontrado:** `totalSeconds: 0` → No hay datos de timeline

5. **Investigar Más:**
   ```powershell
   # Ver qué sessionIds se pasaron
   Get-Content .cursor/debug.log | Select-String "getSummary" | Select-String "sessionIdsCount"
   ```
   ```json
   {
     "data": {
       "sessionIdsCount": 0
     }
   }
   ```
   **Causa raíz:** No se están pasando sessionIds al cálculo de KPIs

6. **Solución:** Verificar que el frontend esté pasando sessionIds correctamente

---

## ✅ Checklist de Uso

- [ ] Activar `DEBUG_MODE=true`
- [ ] Limpiar logs anteriores
- [ ] Reproducir el problema
- [ ] Leer logs relevantes
- [ ] Identificar la causa
- [ ] Aplicar fix
- [ ] Verificar con logs post-fix
- [ ] Desactivar DEBUG_MODE

---

## 🆘 Troubleshooting

### **Problema: "No veo el archivo debug.log"**
- Verifica que `DEBUG_MODE=true` esté activado
- Verifica que el backend esté corriendo
- Verifica la ruta: `.cursor/debug.log` (relativa al workspace)

### **Problema: "Los logs están vacíos"**
- Asegúrate de haber reproducido el problema después de activar DEBUG
- Verifica que estás ejecutando la operación correcta (upload, KPIs, eventos)

### **Problema: "Los logs son demasiado largos"**
- Filtra por hipótesis específica
- Filtra por ubicación (archivo)
- Limpia logs y reproduce solo el problema específico

---

## 📚 Referencias

- `ANALISIS-IMPLEMENTACION-DEBUG-MODE.md` - Análisis técnico completo
- `IMPLEMENTACION-DEBUG-MODE-COMPLETADA.md` - Detalles de implementación
- `RECOMENDACIONES-PRACTICAS.md` - Recomendaciones de uso

---

**Autor:** Auto (Cursor AI)  
**Fecha:** 2026-01-13  
**Versión:** 1.0
