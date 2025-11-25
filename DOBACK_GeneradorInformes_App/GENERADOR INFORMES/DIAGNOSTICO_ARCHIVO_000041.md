# 🔍 Diagnóstico: Archivo 000041.txt

## 🚨 Problema Principal Identificado

Tu archivo **000041.txt** tiene **valores RAW sin convertir** del sensor IMU, lo que causa múltiples problemas en el análisis.

---

## 📊 Análisis de tus Datos

### **Roll (columna 7)**

**Valores que reportas**:
```
Inicio: 0.67°
Medio: 900°, 1467.29°
Fin: vuelve a bajar
```

**Diagnóstico**:
- ✅ **0.67°** → Valor razonable (ya convertido)
- ❌ **900°, 1467°** → Valores RAW (sin convertir)
- 🤔 **Mezcla** de valores convertidos y raw

**¿Por qué pasa esto?**:
1. El sistema DOBACK convierte **algunas** muestras pero no todas
2. Hay **overflow** del buffer que genera valores espurios
3. Pérdida de **sincronización** en la trama de datos

---

### **Roll Rate / gy (velocidad angular)**

**Valores que reportas**:
```
gy: 2778, 339.85, 4991.79 °/s
```

**Diagnóstico**:
- ❌ **4991 °/s** → ¡125 revoluciones por segundo! (Imposible)
- ❌ Claramente son valores **RAW en LSB**

**Conversión estimada**:
```
Si factor = 0.0610:
  4991 LSB × 0.0610 = 304.4 °/s (aún muy alto)
  2778 LSB × 0.0610 = 169.5 °/s (muy alto)

Valores esperados en conducción:
  Curva suave: 5-15 °/s
  Curva brusca: 30-50 °/s
  Maniobra emergencia: 80-120 °/s
```

---

## ❓ ¿Por Qué la Corrección de Drift No Funciona?

### **Problema 1: Valores Mixtos**
```
roll = [0.67, 0.67, 0.66, ..., 900, 1467, ..., 1.2]
       ↑                          ↑          ↑
    Convertido                  RAW      Convertido
```

La regresión lineal intenta ajustar **todo**, incluyendo los saltos masivos, resultando en:
- Pendiente muy alta (por los saltos)
- Drift "detectado" de 20° pero mal calculado
- Corrección errónea que no centra la señal

### **Problema 2: Corrección se Aplica Mal**

Con valores mixtos (0.67 + 900 + 1.2), la línea de regresión:
```
drift_line ≈ 0 + (0...N) × (pendiente_alta)

roll_corregido = roll_raw - drift_line + r0
                 ↑
            Incluye 900, 1467 → Resultado absurdo
```

---

## ✅ Solución Paso a Paso

### **PASO 1: Detectar y Filtrar Outliers Primero**

Antes de aplicar corrección de drift:

```python
# En la app, en sidebar:
☑ Recortar outliers (1%-99%)  ← ACTIVAR ESTO PRIMERO
```

Esto eliminará los valores de 900-1467° como outliers.

### **PASO 2: Aplicar Conversión con Factor Correcto**

Si tienes el factor exacto de tu sensor:

1. Expande **"🔧 Especificar factores de conversión"**
2. Introduce el factor (ej: 0.0610)
3. Aplica conversión
4. Verifica que los valores queden en rango razonable

### **PASO 3: Ahora SÍ Corregir Drift**

Con outliers eliminados y valores convertidos:

1. Pre-análisis mostrará drift real
2. Aplica corrección
3. El roll corregido quedará cerca de 0±pocos grados

---

## 🎯 Configuración Recomendada para tu Archivo

```
📁 Archivos:
  └─ Muestras/segundo: 100 Hz

🛠️ Procesado:
  ├─ Resampleo: 10 Hz
  ├─ Suavizado: Media móvil, 1.0s
  ├─ ☑ Recortar outliers (1%-99%)  ← IMPORTANTE
  └─ Máx puntos: 6000

🔧 Conversión (si es necesario):
  ├─ Factor ángulos: 0.0610
  ├─ Factor gyro: 0.0610
  └─ Factor accel: 1.0

🔧 Drift:
  └─ Umbral: 10°
```

---

## 📈 Resultado Esperado Después de Correcciones

### **ANTES** (con raw y sin filtros):
```
Roll: 0.67° ... 900° ... 1467° ... 1.2°
      ↑        ↑        ↑         ↑
    OK      ERROR    ERROR      OK

Gráfica: Escala ±1000° (ilegible)
```

### **DESPUÉS** (con filtros + conversión):
```
Roll: 0.67° ... 0.82° ... -1.15° ... 1.2°
      ↑        ↑         ↑          ↑
    OK       OK        OK         OK

Gráfica: Escala ±5° (perfectamente legible)
```

---

## 🔴 Advertencia Final

**Los valores de 900-1467° en roll NO son corregibles con drift**.

Esto NO es drift (deriva lineal), es:
- 🚨 **Corrupción de datos**
- 🚨 **Valores raw intercalados**
- 🚨 **Errores del sensor o transmisión**

**Acción requerida**:
1. Contacta al proveedor DOBACK
2. Solicita archivos con datos válidos
3. O usa filtrado agresivo de outliers

---

## 📞 Preguntas para el Proveedor DOBACK

1. **¿Los archivos .txt tienen valores ya convertidos a unidades físicas?**
   - SÍ → ¿Por qué aparecen valores de 1467°?
   - NO → ¿Cuáles son los factores de conversión?

2. **¿Qué sensor IMU usa el sistema?**
   - Modelo: _______
   - Rango configurado: _______

3. **¿Los saltos masivos (900-1467°) son normales?**
   - Si NO → ¿Cómo filtrarlos?
   - Si SÍ → ¿Qué representan?

---

**Documento creado**: 27 de octubre de 2025  
**Archivo analizado**: 000041.txt  
**Estado**: Requiere intervención del proveedor o conversión manual

