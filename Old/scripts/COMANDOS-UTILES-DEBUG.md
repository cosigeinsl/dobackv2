# 🔧 Comandos Útiles para DEBUG

**Comandos listos para copiar y pegar**

---

## 🔍 Ver Errores

### **Básico:**
```powershell
Get-Content .cursor\debug.log | Select-String "Error|error"
```

### **Mejorado (con contador):**
```powershell
$errores = Get-Content .cursor\debug.log | Select-String "Error|error"
$errores | ForEach-Object { Write-Host $_ }
Write-Host "Total de errores: $($errores.Count)"
```

### **Con colores:**
```powershell
Get-Content .cursor\debug.log | Select-String "Error|error" | ForEach-Object {
    if ($_ -match "Error") {
        Write-Host $_ -ForegroundColor Red
    } else {
        Write-Host $_
    }
}
```

---

## 📊 Ver por Área

### **Upload:**
```powershell
Get-Content .cursor\debug.log | Select-String "UnifiedFileProcessorV2"
```

### **KPIs:**
```powershell
Get-Content .cursor\debug.log | Select-String "KPIsSummaryService"
```

### **Eventos:**
```powershell
Get-Content .cursor\debug.log | Select-String "EventDetectorWithGPS"
```

---

## 🎯 Ver por Hipótesis

### **Hipótesis A (Entry points):**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"A"'
```

### **Hipótesis B (Correlación):**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"B"'
```

### **Hipótesis D (Detección):**
```powershell
Get-Content .cursor\debug.log | Select-String '"hypothesisId":"D"'
```

---

## 📈 Ver en Tiempo Real

### **Últimas 20 líneas en tiempo real:**
```powershell
Get-Content .cursor\debug.log -Wait -Tail 20
```

### **Solo errores en tiempo real:**
```powershell
Get-Content .cursor\debug.log -Wait | Select-String "Error|error"
```

---

## 🔢 Estadísticas

### **Contar total de logs:**
```powershell
(Get-Content .cursor\debug.log | Measure-Object -Line).Lines
```

### **Contar errores:**
```powershell
(Get-Content .cursor\debug.log | Select-String "Error|error" | Measure-Object).Count
```

### **Contar por hipótesis:**
```powershell
# Hipótesis A
(Get-Content .cursor\debug.log | Select-String '"hypothesisId":"A"' | Measure-Object).Count

# Hipótesis B
(Get-Content .cursor\debug.log | Select-String '"hypothesisId":"B"' | Measure-Object).Count
```

---

## 🔍 Buscar Valores Específicos

### **Buscar sessionId:**
```powershell
Get-Content .cursor\debug.log | Select-String "session-123"
```

### **Buscar organizationId:**
```powershell
Get-Content .cursor\debug.log | Select-String "org-456"
```

### **Buscar por mensaje:**
```powershell
Get-Content .cursor\debug.log | Select-String "Function entry"
```

---

## 📋 Ver Últimas Líneas

### **Últimas 10:**
```powershell
Get-Content .cursor\debug.log -Tail 10
```

### **Últimas 50:**
```powershell
Get-Content .cursor\debug.log -Tail 50
```

---

## 🎨 Formatear JSON (Si Tienes jq)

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

## 🚀 Script Completo

Usa el script `scripts\ver-logs-debug.ps1`:

```powershell
# Ver errores
.\scripts\ver-logs-debug.ps1

# Ver por área
.\scripts\ver-logs-debug.ps1 -Area "KPIsSummaryService"

# Ver últimas 20 líneas
.\scripts\ver-logs-debug.ps1 -Ultimas 20

# Ver errores de KPIs
.\scripts\ver-logs-debug.ps1 -Filtro "Error|error" -Area "KPIsSummaryService"
```

---

## 💡 Tips

1. **Guarda comandos favoritos** en un archivo `.ps1` para reutilizarlos
2. **Usa alias** para comandos largos:
   ```powershell
   Set-Alias -Name debug -Value "Get-Content .cursor\debug.log"
   debug | Select-String "Error"
   ```
3. **Combina filtros** para búsquedas específicas
4. **Usa -Wait** para monitoreo en tiempo real

---

**¡Copia y pega estos comandos cuando los necesites!** 🚀
