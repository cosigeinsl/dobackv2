# 🔧 Guía de Corrección de Drift de Roll

## ❓ ¿Qué es el drift de roll?

El **drift** es un error acumulativo que hace que la señal de roll se aleje progresivamente de su valor real. Esto puede deberse a:

- 🔴 Errores de integración del giroscopio
- 🔴 Deriva térmica del sensor
- 🔴 Falta de filtro complementario en tiempo real
- 🔴 Errores de calibración

**Síntoma visual**: La señal de roll empieza en un valor (ej: 0°) y termina en otro muy diferente (ej: +25°), cuando debería volver a valores cercanos al inicio.

---

## 📐 Método de Corrección Implementado

### **Fórmula Matemática**

Dado un vector `roll = [r₀, r₁, r₂, ..., rₙ]`:

**Paso 1**: Construir línea de drift

```
drift_i = r₀ + (i/n) × (rₙ - r₀)    para cada i ∈ [0, n]
```

**Paso 2**: Corregir el valor

```
roll_corregido_i = r_i - drift_i + r₀
```

**Resultado**:
- ✅ Elimina la tendencia lineal
- ✅ Mantiene el punto de partida original
- ✅ Preserva las variaciones de alta frecuencia

---

## 🎯 Cuándo Usar Esta Corrección

### ✅ **USA LA CORRECCIÓN SI**:

1. **Drift visual evidente**:
   - La señal empieza cerca de 0° y termina en +20° o -20°
   - No hay razón física para este cambio (no hubo curva sostenida en una dirección)

2. **Diferencia significativa** (> 10°):
   - `|r₀ - rₙ| > 10°` (configurable)

3. **Tendencia lineal**:
   - La desviación crece de forma aproximadamente lineal en el tiempo

### ❌ **NO USES LA CORRECCIÓN SI**:

1. **La diferencia es pequeña** (< 5°)
   - Es variación normal de la señal

2. **Hay razón física para el cambio**:
   - El vehículo hizo curvas sostenidas en una dirección
   - Hay pendientes laterales en el terreno

3. **El cambio no es lineal**:
   - Si hay saltos bruscos o cambios no lineales

---

## 🚀 Cómo Usar en la Aplicación

### **Paso a Paso**:

1. **Carga tus archivos** normalmente

2. Ve a la sección **"🔧 Corrección de Drift de Roll"**

3. **Ajusta el umbral** (opcional):
   - Por defecto: 10°
   - Aumenta si solo quieres corregir drifts muy grandes
   - Disminuye para ser más sensible

4. Haz clic en **"🔧 Corregir drift de roll"**

5. Verás uno de estos mensajes:

   **✅ Si hay drift**:
   ```
   ✅ Corrección aplicada a 1 archivo(s):
     - archivo.txt: Drift detectado = 22.45° (de 2.30° a 24.75°).
       Nueva columna: roll_corregido
   
   💡 La columna roll_corregido se usará automáticamente...
   ```

   **ℹ️ Si NO hay drift**:
   ```
   ℹ️ 1 archivo(s) sin drift significativo (< 10°):
     - archivo.txt: Drift = 3.25° (no requiere corrección)
   ```

6. **Las gráficas se actualizarán automáticamente** usando `roll_corregido`

---

## 📊 Ejemplo Visual

### **ANTES de la corrección**:

```
Roll angle φ [°]
    30 |                                    ╱────
    20 |                              ╱────╱
    10 |                        ╱────╱  ← Drift acumulado
     0 |──╲╱╲╱╲╱╲╱╲╱╲────╱────╱
   -10 |
       └────────────────────────────────────→ Tiempo
       ↑                                    ↑
     r₀=0°                              rₙ=28°
     
   Problema: Señal se aleja del 0 sin razón física
```

### **DESPUÉS de la corrección**:

```
Roll angle φ [°]
    15 |    ╱\
    10 | ╱─╱  \╲──╲
     5 |╱          ╲╲
     0 |─────────────╲─╲─────────────────
    -5 |              ╲╱
   -10 |
       └────────────────────────────────────→ Tiempo
       ↑                                    ↑
     r₀=0°                              r'ₙ≈0°
     
   ✅ Señal centrada, variaciones reales visibles
```

---

## 🧮 Ejemplo Numérico

### **Datos originales**:
```
i  | roll_i | drift_i | roll_corregido_i
---|--------|---------|------------------
0  |  2.0°  |  2.0°   |  2.0°   (= 2 - 2 + 2)
1  | -3.5°  |  4.5°   | -6.0°   (= -3.5 - 4.5 + 2)
2  |  8.2°  |  7.0°   |  3.2°   (= 8.2 - 7 + 2)
3  | 15.8°  |  9.5°   |  8.3°   (= 15.8 - 9.5 + 2)
4  | 22.0°  | 12.0°   | 12.0°   (= 22 - 12 + 2)
5  | 27.0°  | 14.5°   | 14.5°   (= 27 - 14.5 + 2)
...
10 | 32.0°  | 32.0°   |  2.0°   (= 32 - 32 + 2)
```

**Observa**:
- El drift crece linealmente de 2° a 32°
- Los valores corregidos oscilan alrededor del valor inicial
- Se eliminó la tendencia, conservando las variaciones

---

## ⚙️ Parámetros Configurables

| Parámetro | Default | Rango | Descripción |
|-----------|---------|-------|-------------|
| Umbral de drift | 10° | 1-50° | Diferencia mínima \|r₀ - rₙ\| para aplicar corrección |

---

## 🔄 Flujo de Trabajo Recomendado

```
1. CARGAR archivos
   ↓
2. VISUALIZAR gráficas
   ↓
3. ¿Detectas drift en roll? (señal se aleja del inicio)
   ↓
   SÍ → 4a. Ajustar umbral de drift
         4b. Clic en "Corregir drift de roll"
         4c. Verificar en gráficas que se corrigió
   ↓
   NO → 5. Continuar con detección de eventos
   ↓
6. SELECCIONAR eventos
   ↓
7. GENERAR informe
```

---

## ⚠️ Limitaciones

1. **Solo corrige drift lineal**: Si el drift no es lineal, la corrección será parcial

2. **Asume que r₀ es correcto**: Si el primer valor ya está con error, ese error se propagará

3. **No corrige otras fuentes de error**:
   - Ruido de alta frecuencia
   - Saltos bruscos
   - Errores no lineales

4. **Requiere recorrido completo**: No funciona bien con recorridos muy cortos (< 10s)

---

## 💡 Consejos

### **Para Mejores Resultados**:

1. **Aplica la corrección ANTES de detectar eventos**
   - Así los umbrales de roll serán más precisos

2. **Verifica visualmente**:
   - Mira la gráfica antes y después
   - El final debería volver cerca del inicio

3. **Ajusta el umbral**:
   - Si detecta drift donde no lo hay: aumenta el umbral (ej: 15°)
   - Si no detecta drift evidente: reduce el umbral (ej: 5°)

4. **Combina con suavizado**:
   - La corrección de drift + suavizado = señal limpia

---

## 📝 Información Técnica

### **Columnas Creadas**:
- `roll_corregido`: Nueva columna con drift eliminado
- `roll_original`: Respaldo del roll original (solo si ya existía `roll`)

### **Columnas Usadas**:
- Después de la corrección, todas las funciones usan automáticamente `roll_corregido`
- Los informes generados incluirán el roll corregido

### **Persistencia**:
- La corrección se mantiene durante toda la sesión
- Si recargas archivos, debes volver a aplicar la corrección

---

## 🎓 Fundamento Científico

El drift del giroscopio es un problema común en sistemas IMU. La integración de la velocidad angular introduce errores acumulativos:

```
φ(t) = φ₀ + ∫ω(τ)dτ
                ↑
         Error se acumula aquí
```

Soluciones estándar:
- **Filtro complementario** (fusiona acelerómetro + giroscopio)
- **Filtro de Kalman** (estimación óptima)
- **Corrección lineal** ← Lo que implementamos (simple y efectivo)

---

**Versión**: 2.0.2  
**Implementado**: 27 de octubre de 2025

