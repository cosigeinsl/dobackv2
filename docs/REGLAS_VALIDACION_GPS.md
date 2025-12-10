# 📍 Reglas de Validación GPS

## 📋 Objetivo

Documentar todas las reglas que determinan si una línea GPS es **válida** o **inválida**, y por qué se descartan líneas.

---

## ✅ LÍNEAS VÁLIDAS

Una línea GPS es **válida** si cumple TODAS estas condiciones:

1. ✅ **Tiene coordenadas numéricas** (latitud y longitud)
2. ✅ **Coordenadas no son (0, 0)**
3. ✅ **Coordenadas dentro de rango global** (lat: -90 a 90, lon: -180 a 180)
4. ✅ **Coordenadas dentro de España** (lat: 36-44°N, lon: -10 a 5°E)
5. ✅ **Velocidad razonable** (< 200 km/h)
6. ✅ **Timestamp válido** (se puede parsear fecha/hora)
7. ✅ **No es un salto GPS imposible** (ver sección de saltos)

---

## ❌ LÍNEAS INVÁLIDAS

### **1. Sin Señal GPS (`GPS_SIN_SENAL`)**

**Causa:** Línea contiene el texto "sin datos GPS" o tiene coordenadas vacías

**Ejemplo:**
```
04/12/2025 09:27:51;;;;;;;;;;
```

**Comportamiento:** Se descarta completamente

**¿Es correcto?** ✅ Sí - No tiene datos GPS útiles

**Frecuencia:** ~87.5% de las líneas inválidas (normal en sistemas GPS reales)

---

### **2. Coordenadas Inválidas (`coordenadasInvalidas`)**

#### **2.1. Coordenadas No Numéricas (`COORDENADAS_NAN`)**
- **Causa:** Latitud o longitud no se pueden convertir a número
- **Ejemplo:** `lat="abc"`, `lon="xyz"`
- **Comportamiento:** Se descarta

#### **2.2. Coordenadas en Cero (`COORDENADAS_CERO`)**
- **Causa:** Latitud o longitud es exactamente 0
- **Ejemplo:** `lat=0, lon=0`
- **Comportamiento:** Se descarta
- **Razón:** (0, 0) está en el Golfo de Guinea, no en España

#### **2.3. Latitud Fuera de Rango Global (`LATITUD_INVALIDA`)**
- **Causa:** Latitud < -90 o > 90
- **Ejemplo:** `lat=95` (imposible)
- **Comportamiento:** Se descarta

#### **2.4. Longitud Fuera de Rango Global (`LONGITUD_INVALIDA`)**
- **Causa:** Longitud < -180 o > 180
- **Ejemplo:** `lon=200` (imposible)
- **Comportamiento:** Se descarta

#### **2.5. Latitud Fuera de España (`LATITUD_FUERA_ESPAÑA`)**
- **Causa:** Latitud < 36 o > 44
- **Ejemplo:** `lat=50` (Europa del Norte)
- **Comportamiento:** Se descarta
- **Razón:** Filtra datos corruptos o fuera del área de operación

#### **2.6. Longitud Fuera de España (`LONGITUD_FUERA_ESPAÑA`)**
- **Causa:** Longitud < -10 o > 5
- **Ejemplo:** `lon=-20` (Océano Atlántico)
- **Comportamiento:** Se descarta
- **Razón:** Filtra datos corruptos o fuera del área de operación

#### **2.7. Velocidad Inválida (`VELOCIDAD_INVALIDA`)**
- **Causa:** Velocidad > 200 km/h
- **Ejemplo:** `speed=250 km/h`
- **Comportamiento:** Se descarta
- **Razón:** Datos corruptos de inicialización GPS (picos de 999 km/h)

---

### **3. Timestamps Corruptos (`timestampsCorruptos`)**

**Causa:** No se puede parsear la fecha/hora

**Ejemplos:**
- `"abc/def/ghij 12:34:56"` (formato inválido)
- `"32/13/2025 25:70:80"` (valores imposibles)

**Comportamiento:** Se descarta

**¿Es correcto?** ✅ Sí - Sin timestamp no se puede usar el punto

**Frecuencia:** Muy baja (casi siempre 0)

---

### **4. Saltos GPS Filtrados (`SALTO_GPS_FILTRADO`)**

**Causa:** Saltos físicamente imposibles detectados

**Criterios de filtrado:**
1. **Distancia > 1km en < 1 segundo** (imposible físicamente)
2. **Distancia > 50km** (muy sospechoso, probablemente corrupto)
3. **Distancia > velocidad máxima razonable** (250 km/h = 69.4 m/s)

**Ejemplo:**
```
Punto anterior: 40.521, -3.883 (09:30:25)
Punto actual: 40.900, -3.500 (09:30:26)
Distancia: 281,737m en 1 segundo → FILTRADO
```

**Comportamiento:** Se filtra (no se guarda)

**¿Es correcto?** ✅ Sí - Son errores del GPS, no movimientos reales

**Frecuencia:** ~97 saltos por archivo típico

---

## 📊 ESTADÍSTICAS TÍPICAS

**Archivo ejemplo:** `GPS_DOBACK028_20251204.txt`
- **Total líneas:** 3,361
- **Líneas válidas:** 2,346 (69.8%)
- **Líneas inválidas:** 1,015 (30.2%)

**Desglose de inválidas:**
- **888 (87.5%)** - Sin señal GPS ✅ **NORMAL**
- **127 (12.5%)** - Coordenadas inválidas
- **97** - Saltos GPS filtrados
- **0** - Timestamps corruptos

---

## 🔧 CONFIGURACIÓN

### **Umbrales y Límites:**

```typescript
// Rango España
const LAT_MIN_ESPAÑA = 36;
const LAT_MAX_ESPAÑA = 44;
const LON_MIN_ESPAÑA = -10;
const LON_MAX_ESPAÑA = 5;

// Velocidad máxima razonable
const MAX_SPEED_KMH = 200;

// Saltos GPS
const SALTO_IMPOSIBLE_DISTANCIA_M = 1000; // 1km
const SALTO_IMPOSIBLE_TIEMPO_S = 1; // 1 segundo
const SALTO_MUY_GRANDE_M = 50000; // 50km
const VELOCIDAD_MAXIMA_RAZONABLE_MS = 69.4; // 250 km/h
```

---

## ✅ VALIDACIONES ADICIONALES

### **Correcciones Automáticas:**

El parser intenta **corregir automáticamente** algunos errores comunes:

1. **Año incompleto:** `/202` → `/2025`
2. **Longitud sin signo negativo:** `3.883` → `-3.883` (si está en Península Ibérica)
3. **Timestamps mal formateados:** Intenta múltiples formatos

Si la corrección falla, la línea se descarta.

---

## 📝 NOTAS IMPORTANTES

1. **Líneas sin señal GPS son normales:**
   - El 87.5% de las líneas inválidas son simplemente "sin señal GPS"
   - Esto es **normal** en sistemas GPS reales
   - El sistema las descarta correctamente

2. **Saltos GPS se filtran automáticamente:**
   - El parser detecta saltos físicamente imposibles
   - Los filtra para evitar datos corruptos
   - Solo se reportan, no se guardan

3. **Validaciones estrictas:**
   - El sistema es **conservador** (prefiere descartar que usar datos dudosos)
   - Esto asegura que solo se usen datos GPS de alta calidad

---

**Fecha de documentación:** 2025-12-09  
**Versión:** 1.0  
**Parser:** `RobustGPSParser.ts`

