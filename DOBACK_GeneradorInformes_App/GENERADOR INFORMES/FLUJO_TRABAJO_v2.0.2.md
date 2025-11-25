# 🔄 Flujo de Trabajo - DOBACK v2.0.2

## 📋 Proceso Paso a Paso

```
┌─────────────────────────────────────────────────────────┐
│                  INICIO                                 │
│         Abrir http://localhost:8501                     │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  📁 CARGAR ARCHIVOS (Sidebar)                           │
│  • Sube 1-5 archivos DOBACK (.txt o .csv)              │
│  • Ajusta "Muestras/segundo" si NO tienen marcas       │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  🔧 PASO 1: CORRECCIÓN DE DRIFT                         │
│                                                         │
│  Pre-análisis automático:                               │
│  🔴 archivo1.txt: Drift = 22.4° ↗️ (REQUIERE)          │
│  🟢 archivo2.txt: Drift = 3.2° (NO requiere)           │
│                                                         │
│  Decisión:                                              │
│  [✅ SÍ, corregir]  [⏭️ NO corregir, continuar]        │
│                                                         │
│  ⚠️ Las gráficas NO se muestran hasta que decidas      │
└─────────────────────────────────────────────────────────┘
                        ↓
        ┌───────────────┴───────────────┐
        │                               │
        ↓                               ↓
┌──────────────┐              ┌─────────────────┐
│ CORREGIR SÍ  │              │ NO CORREGIR     │
│              │              │                 │
│ • Aplica     │              │ • Usa datos     │
│   regresión  │              │   originales    │
│ • Crea       │              │ • Continúa      │
│   roll_      │              │   directo       │
│   corregido  │              │                 │
└──────────────┘              └─────────────────┘
        │                               │
        └───────────────┬───────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  📈 PASO 2: VISUALIZACIÓN                               │
│                                                         │
│  Por cada archivo:                                      │
│  ┌────────────────────────────────────────────────┐    │
│  │ 📁 archivo1.txt (Drift corregido: 22.4°)      │    │
│  │                                                │    │
│  │  Gráfica con 3 ejes Y:                        │    │
│  │  🔵 SI [0-100%]      🔴 Roll [-15,15°]        │    │
│  │  (izquierda)         🟢 Rate [-30,30°/s]      │    │
│  │                      (derecha)                 │    │
│  │                                                │    │
│  │  ☑ Stability  ☑ Roll  ☑ Pitch  ☑ Rotation    │    │
│  └────────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  🔎 PASO 3: DETECCIÓN DE EVENTOS                        │
│                                                         │
│  Tabla de eventos detectados:                           │
│  ┌──────────────────────────────────────────────┐      │
│  │ ID  │ SI mín │ Categoría │ Tipo vuelco      │      │
│  ├──────────────────────────────────────────────┤      │
│  │ #1  │ 23.5%  │ 🔴 Grave  │ Inclinación...   │      │
│  │ #2  │ 42.1%  │ 🟡 Moderado│ Curva alta...   │      │
│  │ #3  │ 65.8%  │ 🟢 Leve   │ No determinada  │      │
│  └──────────────────────────────────────────────┘      │
│                                                         │
│  💡 Categorías por riesgo: 🟢 🟡 🔴                    │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  📋 PASO 4: SELECCIÓN PARA INFORME                      │
│                                                         │
│  Por cada día:                                          │
│  🗓️ Día 26/06/2025                                     │
│  ☑ #1 (SI: 23.5%) ← Preseleccionado                   │
│  ☑ #2 (SI: 42.1%) ← Preseleccionado                   │
│  ☐ #3 (SI: 65.8%)                                      │
│                                                         │
│  Máximo 4 eventos por día                               │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  📄 PASO 5: GENERAR INFORME                             │
│                                                         │
│  Metadatos:                                             │
│  • Título: [Informe de Conducción...]                  │
│  • Cliente: [___________________]                       │
│  • Vehículo: [___________________]                     │
│  • Autor: [___________________]                         │
│  • Fecha: [27/10/2025]                                  │
│  ☐ Exportar también CSV                                │
│                                                         │
│  [📥 Generar y descargar informe]                      │
└─────────────────────────────────────────────────────────┘
                        ↓
┌─────────────────────────────────────────────────────────┐
│  ⬇️ DESCARGA                                            │
│  • Informe_DOBACK_20251027_113045.docx                 │
│  • eventos_20251027_113045.csv (opcional)              │
└─────────────────────────────────────────────────────────┘
```

---

## 🎯 Ventajas del Nuevo Flujo

### ✅ **Decisión Consciente**
- El usuario **DEBE** decidir sobre el drift antes de continuar
- No hay confusión sobre si se aplicó o no la corrección
- Pre-análisis automático muestra qué archivos tienen drift

### ✅ **Flujo Claro y Secuencial**
- **Paso 1**: Corrección de drift (obligatorio decidir)
- **Paso 2**: Visualización (con datos correctos)
- **Paso 3**: Detección de eventos (con datos correctos)
- **Paso 4**: Selección para informe
- **Paso 5**: Generación de informe

### ✅ **Sin Confusión**
- Las gráficas SOLO aparecen después de decidir
- No hay "doble visualización" (antes/después)
- Todo coherente desde el inicio

---

## 🔧 Pre-análisis de Drift

Antes de decidir, verás:

```
📊 Pre-análisis de drift
────────────────────────────────────────
🔴 archivo_dia1.txt: Inicio: 0.67° → Fin: 21.20° | Drift: 20.53° ↗️
🟢 archivo_dia2.txt: Inicio: -1.2° → Fin: 0.85° | Drift: 2.05° ↗️
🔴 archivo_dia3.txt: Inicio: 15.3° → Fin: -8.40° | Drift: 23.70° ↘️

────────────────────────────────────────
```

**Interpretación**:
- 🔴 **Rojo**: Drift ≥ 10° → **Requiere corrección**
- 🟢 **Verde**: Drift < 10° → No requiere corrección

---

## 💡 Recomendaciones de Uso

### **¿Cuándo CORREGIR drift?**

✅ **SÍ corregir si**:
- Ves 🔴 en el pre-análisis (drift ≥ 10°)
- Roll empieza cerca de 0° y termina lejos (sin razón física)
- Quieres analizar **variaciones relativas** de roll

❌ **NO corregir si**:
- Todo está 🟢 (drift < 10°)
- El cambio tiene razón física (curvas sostenidas, pendientes)
- Quieres conservar valores absolutos originales

### **¿No estás seguro?**

1. Pulsa "NO corregir, continuar"
2. Mira las gráficas del Paso 2
3. Si ves que roll se dispara sin razón:
   - Pulsa el botón **🔄 Reiniciar** (arriba a la derecha del Paso 1)
   - Vuelve a cargar los archivos
   - Esta vez pulsa "SÍ, corregir drift"

---

## 🎨 Ejemplo de Decisión

### **Caso 1: Drift evidente**
```
Pre-análisis:
🔴 recorrido.txt: Drift = 22.4° ↗️

Decisión: [✅ SÍ, corregir]

Resultado:
✅ Corrección aplicada
→ Gráficas muestran roll centrado
→ Análisis más preciso
```

### **Caso 2: Sin drift**
```
Pre-análisis:
🟢 recorrido.txt: Drift = 3.2° ↗️

Decisión: [⏭️ NO corregir, continuar]

Resultado:
✅ Datos originales preservados
→ Gráficas con valores absolutos
→ Análisis directo
```

### **Caso 3: Múltiples archivos mixtos**
```
Pre-análisis:
🔴 dia1.txt: Drift = 20.5° ↗️
🟢 dia2.txt: Drift = 2.1° ↗️
🔴 dia3.txt: Drift = 18.3° ↘️

Decisión: [✅ SÍ, corregir] (umbral: 10°)

Resultado:
✅ Corrección aplicada a 2 archivo(s):
  - dia1.txt: ✓
  - dia3.txt: ✓
ℹ️ 1 archivo sin drift (dia2.txt)
```

---

## 🔄 Botón de Reinicio

Si ya tomaste una decisión pero quieres cambiarla:

1. Mira arriba a la derecha del **Paso 1**
2. Verás un botón **🔄 Reiniciar**
3. Púlsalo para volver al pre-análisis
4. Toma una nueva decisión

**Nota**: Esto NO recarga los archivos, solo te permite redecir sobre el drift.

---

## ⚡ Flujo Rápido (Sin drift)

Si sabes que tus archivos **NO tienen drift**:

```
1. Cargar archivos
2. Ver pre-análisis (todo 🟢)
3. Clic en "⏭️ NO corregir, continuar"
4. ¡Listo! Continúa con visualización
```

**Tiempo**: < 5 segundos

---

## 🎯 Flujo Completo (Con drift)

```
1. Cargar archivos
2. Ver pre-análisis (algunos 🔴)
3. Ajustar umbral si es necesario
4. Clic en "✅ SÍ, corregir drift"
5. Ver mensaje de corrección
6. Visualización con datos corregidos
7. Detección de eventos (con datos corregidos)
8. Selección de eventos
9. Generar informe (con datos corregidos)
```

**Tiempo**: 2-3 minutos (incluye análisis)

---

**Versión**: 2.0.2  
**Flujo**: Secuencial obligatorio  
**Control**: Total del usuario

