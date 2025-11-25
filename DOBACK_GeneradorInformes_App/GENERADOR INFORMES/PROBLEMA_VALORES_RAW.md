# 🚨 Guía: Problema de Valores RAW sin Convertir

## ❗ Problema Identificado

Tu archivo **000041.txt** contiene valores **RAW del sensor** (en LSB - Least Significant Bit) sin convertir a unidades físicas.

### 📊 Evidencia

**En tu archivo**:
```
roll = 0.67, 0.67, 0.66 ... luego 900, 1467°
gy = 2778, 339.85, 4991.79 °/s
```

**Problema**: 
- ❌ Roll de 1467° → ¡Imposible! (un vehículo vuelca a ~45°)
- ❌ gy de 4991 °/s → ¡Imposible! (valores normales < 100 °/s)
- ❌ Estos son valores **digitales sin procesar**

---

## 🔬 ¿Qué son los Valores RAW?

Los sensores IMU (acelerómetros, giroscopios) entregan valores **digitales** que deben convertirse:

```
Sensor ADC → Valor RAW (LSB) → × Factor → Valor Físico (°, °/s, g)
             ↑                              ↑
         16384 LSB                      100.5 °/s
```

**Sin conversión**: Obtienes números como 1647, 4991, etc.  
**Con conversión**: Obtienes grados reales: 0.67°, 15.3°, etc.

---

## 🎯 Solución en 3 Pasos

### **PASO 0: Identificar el Sensor**

Primero necesitas saber **qué sensor IMU usa tu sistema DOBACK**:
- MPU6050
- MPU9250
- BMI160
- Otro

📞 **Contacta al proveedor** del sistema DOBACK para obtener:
1. Modelo del sensor IMU
2. Rango configurado (±250, ±500, ±1000, ±2000 °/s)
3. Factor de conversión exacto

---

### **PASO 1: Calcular el Factor de Conversión**

Factores típicos según rango del giroscopio:

| Rango | Sensibilidad (LSB/°/s) | Factor (1/sensibilidad) |
|-------|------------------------|------------------------|
| ±250 °/s | 131 LSB/°/s | **0.00763** |
| ±500 °/s | 65.5 LSB/°/s | **0.01527** |
| ±1000 °/s | 32.8 LSB/°/s | **0.03049** |
| ±2000 °/s | 16.4 LSB/°/s | **0.06098** |

**Ejemplo de cálculo**:
```
Si tu sensor es MPU6050 en rango ±2000 °/s:
Factor = 1 / 16.384 = 0.0610

Conversión:
4991 LSB × 0.0610 = 304.4 °/s (¡aún muy alto para vehículo!)
```

---

### **PASO 2: Aplicar la Conversión en la App**

1. **Carga tu archivo** en la aplicación
2. Verás el mensaje: 🚨 **ADVERTENCIA: Se detectaron valores RAW**
3. Expande **"🔧 Especificar factores de conversión"**
4. **Introduce los factores correctos**:
   - Factor ángulos: `0.0610` (para ±2000°/s range)
   - Factor gyro: `0.0610`
   - Factor accel: `1.0` (si ya está en mg)
5. Pulsa **"✅ Aplicar conversión"**
6. Los datos se convertirán automáticamente

---

### **PASO 3: Verificar la Conversión**

Después de aplicar, verifica que los valores sean razonables:

```
✅ Roll: -30° a +30° (máximo ±45°)
✅ Pitch: -20° a +20°
✅ Velocidades angulares: < 100 °/s (conducción normal)
❌ Si aún ves 500°, 1000°: factor incorrecto
```

---

## 📐 Ejemplo Real con tus Datos

### **Tus valores originales**:
```
roll (raw): 0.67, 900, 1467
gy (raw): 2778, 4991
```

### **Aplicando factor 0.0610**:
```
roll convertido:
  0.67 × 0.0610 = 0.041° ✅
  900 × 0.0610 = 54.9° ❌ (aún muy alto)
  1467 × 0.0610 = 89.5° ❌ (imposible para vehículo)

gy convertido:
  2778 × 0.0610 = 169.5 °/s ❌ (muy alto)
  4991 × 0.0610 = 304.4 °/s ❌ (imposible)
```

**Conclusión**: 
- ❌ Incluso con conversión, los valores son **irreales**
- 🔍 Posibles causas:
  1. El sensor tiene **errores/saltos** en esas muestras
  2. El factor de conversión es diferente
  3. Hay **corrupción de datos** en el archivo

---

## 🛠️ Solución Recomendada para tu Caso

### **Opción 1: Limpiar Datos Espurios** (Recomendado)

Dado que tienes saltos a 900-1467° que son **físicamente imposibles**:

1. **Aplica conversión** con factor correcto
2. **Activa "Recortar outliers"** en el sidebar
   - Esto eliminará valores extremos (1%-99% percentil)
   - Los saltos masivos se filtrarán
3. **Verifica** que las gráficas ahora muestren valores razonables

### **Opción 2: Verificar el Archivo Origen**

1. Contacta al sistema DOBACK
2. Solicita archivo con **valores ya convertidos**
3. O solicita documentación con factores de conversión exactos

### **Opción 3: Análisis Solo de SI**

Si roll y gy tienen datos corruptos:
1. Analiza solo el **Índice de Estabilidad (SI)**
2. SI parece estar bien (0.90 ≈ 90%)
3. Desmarca checkboxes de Roll y Roll rate en visualización

---

## 🎯 Flujo de Trabajo con Valores RAW

```
1. CARGAR archivo
   ↓
2. VER ADVERTENCIA: "Valores RAW detectados"
   ↓
3. CONSULTAR documentación del sensor
   ↓
4. ESPECIFICAR factores correctos
   ↓
5. APLICAR conversión
   ↓
6. VERIFICAR valores (deben ser < 45° para roll)
   ↓
7. SI HAY OUTLIERS: Activar "Recortar outliers"
   ↓
8. CONTINUAR con análisis normal
```

---

## 📋 Tabla de Referencia Rápida

### **Rangos Físicos Razonables**:

| Variable | Unidad | Rango normal | Rango máximo | Raw típico |
|----------|--------|--------------|--------------|------------|
| roll | grados | ±15° | ±30° | 0-500 LSB |
| pitch | grados | ±10° | ±20° | 0-300 LSB |
| yaw | grados | -180 a +180 | -180 a +180 | -3000 a +3000 LSB |
| gx, gy, gz | °/s | ±50 | ±150 | 0-2500 LSB |
| ax, ay, az | mg | ±1000 | ±3000 | -16384 a +16384 LSB |
| SI | 0..1 | 0.5-1.0 | 0-1 | N/A |

**Si tus valores están en la columna "Raw típico" → Necesitas conversión**

---

## 🔍 Cómo Identificar Valores RAW

### ✅ **Valores Ya Convertidos** (correcto):
```
roll: 0.67, -2.15, 1.99, 0.13, 1.17, -0.91...
gy: 6.24, 3.44, 9.83, -7.74, -1.33, -2.31...
```

### ❌ **Valores RAW** (necesita conversión):
```
roll: 0.67, 900.45, 1467.29, 823.12...
gy: 2778.45, 4991.79, 339.85, 1523.44...
```

**Indicador clave**: Si el máximo es > 100 para ángulos o > 500 para velocidades angulares.

---

## 🧮 Cálculo del Factor Correcto

### **Método 1: Por Especificaciones**
```
Factor = 1 / Sensibilidad_del_sensor

Ejemplo MPU6050 ±2000°/s:
Factor = 1 / 16.384 = 0.0610
```

### **Método 2: Por Calibración** (si tienes maniobra conocida)
```
Si sabes que en cierto momento el vehículo hizo una curva de ~10°:

Factor = Ángulo_real / Valor_raw_en_archivo
Factor = 10° / 163.84 = 0.0610
```

---

## 📞 Información para Solicitar al Proveedor

Al contactar con el proveedor de DOBACK, pregunta:

1. **¿El archivo ya tiene valores convertidos?**
   - SÍ → Tu archivo está corrupto (valores de 1467° no son normales)
   - NO → Necesitas factores de conversión

2. **¿Qué sensor IMU usa?**
   - Modelo: MPU____, BMI____, etc.

3. **¿Qué rango está configurado?**
   - Giroscopio: ±250, ±500, ±1000, ±2000 °/s
   - Acelerómetro: ±2g, ±4g, ±8g, ±16g

4. **¿Factor de conversión?**
   - LSB to degrees: _____
   - LSB to °/s: _____
   - LSB to mg: _____

---

## ⚠️ Advertencia Importante

**NO uses** la aplicación para análisis crítico hasta resolver este problema.

Los valores de 900-1467° para roll son:
- ❌ **Físicamente imposibles** (el vehículo se habría volcado a 45°)
- ❌ **No confiables** para diagnóstico de vuelco
- ❌ **Requieren** investigación del origen de los datos

**Posibles causas de los saltos**:
1. Errores en la lectura del sensor (buffer overflow)
2. Pérdida de sincronización en la trama de datos
3. Valores raw mezclados con valores convertidos
4. Corrupción del archivo

---

## 💡 Mientras Tanto

Para probar la aplicación con datos válidos:

1. Usa el `sample_data.csv` incluido (valores ya convertidos)
2. O solicita archivos de prueba al proveedor DOBACK
3. O genera datos sintéticos para validar el flujo

---

**Siguiente paso recomendado**:  
📞 **Contacta al proveedor DOBACK** para aclarar el formato de datos y obtener factores de conversión correctos.

