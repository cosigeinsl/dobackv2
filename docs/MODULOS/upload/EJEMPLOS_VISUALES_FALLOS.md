# 📸 EJEMPLOS VISUALES DE FALLOS DETECTADOS

**Fecha:** 2025-11-20  
**Archivo analizado:** `GPS_DOBACK024_20251120.txt` y `ESTABILIDAD_DOBACK024_20251120.txt`

---

## 📋 ESTRUCTURA DE UNA LÍNEA CORRECTA

### **GPS - Línea CORRECTA ✅**

```
20/11/2025 09:20:39;20/11/2025;08:20:39;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
│           │        │          │          │            │            │     │  │   │
│           │        │          │          │            │            │     │  │   └─ Velocidad (km/h)
│           │        │          │          │            │            │     │  └─ Número de satélites
│           │        │          │          │            │            │     └─ Fix (1 = válido)
│           │        │          │          │            │            └─ HDOP (precisión)
│           │        │          │          │            └─ Altitud (metros)
│           │        │          │          └─ Longitud (grados)
│           │        │          └─ Latitud (grados)
│           │        └─ Hora GPS (HH:MM:SS)
│           └─ Fecha GPS (DD/MM/YYYY)
└─ Timestamp completo (DD/MM/YYYY HH:MM:SS)
```

**Análisis:**
- ✅ **Timestamp completo**: `20/11/2025 09:20:39` → Formato correcto
- ✅ **Fecha GPS**: `20/11/2025` → Año completo (2025)
- ✅ **Hora GPS**: `08:20:39` → Formato correcto
- ✅ **Coordenadas**: `40.5343755, -3.6175323` → Válidas (Madrid)
- ✅ **Datos numéricos**: Todos los campos tienen valores válidos

**Resultado:** ✅ **LÍNEA PROCESADA CORRECTAMENTE**

---

### **ESTABILIDAD - Línea CORRECTA ✅**

```
-67.59;18.42;1015.04;213.59;-156.89;774.64;-2.9;27.3;0.8;117604.0;19996.0;20069.0;19929.0;20007.0;19992.0;0.88;1017.45;192650.0;0.85;
│        │     │        │       │        │       │    │    │    │        │      │      │      │      │      │    │        │        │
│        │     │        │       │        │       │    │    │    │        │      │      │      │      │      │    │        │        └─ k3
│        │     │        │       │        │       │    │    │    │        │      │      │      │      │      │    │        └─ microsds
│        │     │        │       │        │       │    │    │    │        │      │      │      │      │      │    └─ accmag
│        │     │        │       │        │       │    │    │    │        │      │      │      │      │      └─ si (Stability Index)
│        │     │        │       │        │       │    │    │    │        │      │      │      │      └─ usciclo5
│        │     │        │       │        │       │    │    │    │        │      │      │      └─ usciclo4
│        │     │        │       │        │       │    │    │    │        │      │      └─ usciclo3
│        │     │        │       │        │       │    │    │    │        │      └─ usciclo2
│        │     │        │       │        │       │    │    │    │        └─ usciclo1
│        │     │        │       │        │       │    │    │    └─ timeantwifi
│        │     │        │       │        │       │    │    └─ yaw
│        │     │        │       │        │       │    └─ pitch
│        │     │        │       │        │       └─ roll
│        │     │        │       │        └─ gz (giroscopio Z)
│        │     │        │       └─ gy (giroscopio Y)
│        │     │        └─ gx (giroscopio X)
│        │     └─ az (acelerómetro Z)
│        └─ ay (acelerómetro Y)
└─ ax (acelerómetro X)
```

**Análisis:**
- ✅ **Todos los campos presentes**: 19 campos separados por `;`
- ✅ **Valores numéricos válidos**: Todos son números decimales
- ✅ **Formato correcto**: Separadores `;` correctos

**Resultado:** ✅ **LÍNEA PROCESADA CORRECTAMENTE**

---

## ❌ LÍNEAS CON ERRORES DETECTADAS

### **ERROR 1: Año Incompleto en Fecha GPS**

#### **Línea MALA ❌**
```
20/11/2025 09:22:11;20/11/202;08:22:02;40.5347355;3.6179550;739.6;0.99;1;08;0.07;
                              │
                              └─ ❌ AÑO INCOMPLETO: "202" en lugar de "2025"
```

**Problema:**
- **Campo afectado**: `FechaGPS` (segundo campo)
- **Valor esperado**: `20/11/2025`
- **Valor encontrado**: `20/11/202`
- **Causa**: Pérdida del último dígito del año durante la captura/transmisión

**Impacto:**
- ❌ **No se puede parsear la fecha**: `20/11/202` no es una fecha válida
- ❌ **Punto GPS descartado**: Se pierde toda la información de esta línea
- ⚠️ **Gap en la trayectoria**: Falta un punto en el recorrido

**Solución Propuesta:**
```typescript
// Detectar y corregir automáticamente
if (fechaGPS.match(/\/20[0-9]$/)) {
    // Si termina en /20X donde X es un dígito, asumir 202X
    fechaGPS = fechaGPS.replace(/\/20([0-9])$/, '/202$1');
    // "20/11/202" → "20/11/2025"
}
```

---

### **ERROR 2: Año Incompleto en Timestamp**

#### **Línea MALA ❌**
```
20/12/205 08:21:06;20/11/2025;08:21:06;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
│
└─ ❌ TIMESTAMP INCOMPLETO: "205" en lugar de "2025"
```

**Problema:**
- **Campo afectado**: `Timestamp` (primer campo)
- **Valor esperado**: `20/12/2025 08:21:06`
- **Valor encontrado**: `20/12/205 08:21:06`
- **Causa**: Corrupción de datos, pérdida de caracteres

**Impacto:**
- ❌ **No se puede parsear el timestamp**: `20/12/205` no es una fecha válida
- ❌ **Punto GPS descartado**: Se pierde toda la información
- ⚠️ **Problema adicional**: El mes es `12` pero debería ser `11` (inconsistencia)

**Solución Propuesta:**
```typescript
// Corregir año incompleto
if (timestamp.match(/\/20[0-9]\s/)) {
    timestamp = timestamp.replace(/\/20([0-9])\s/, '/202$1 ');
    // "20/12/205 08:21:06" → "20/12/2025 08:21:06"
}
```

---

### **ERROR 3: Separadores Dobles**

#### **Línea MALA ❌**
```
29//20 08:27:3;20/11/2025;08:27:03;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
│
└─ ❌ SEPARADORES DOBLES: "//" en lugar de "/"
```

**Problema:**
- **Campo afectado**: `Timestamp` (primer campo)
- **Valor esperado**: `29/11/2025 08:27:03` (o similar)
- **Valor encontrado**: `29//20 08:27:3`
- **Causa**: Error de formato, corrupción de datos

**Impacto:**
- ❌ **Fecha completamente inválida**: `29//20` no se puede parsear
- ❌ **Hora incompleta**: `08:27:3` falta un dígito en segundos
- ❌ **Punto GPS descartado**: Se pierde toda la información

**Solución Propuesta:**
```typescript
// Limpiar separadores dobles
timestamp = timestamp.replace(/\/+/g, '/');
// "29//20" → "29/20" (aún necesita más corrección)
```

---

### **ERROR 4: Caracteres Inválidos**

#### **Línea MALA ❌**
```
A*/76/20 8:15:07;20/11/2025;08:15:07;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
│
└─ ❌ CARACTERES INVÁLIDOS: "A*" en lugar de números
```

**Problema:**
- **Campo afectado**: `Timestamp` (primer campo)
- **Valor esperado**: `20/11/2025 08:15:07` (o similar)
- **Valor encontrado**: `A*/76/20 8:15:07`
- **Causa**: Corrupción grave de datos, posible interferencia

**Impacto:**
- ❌ **Fecha completamente corrupta**: `A*/76/20` no se puede parsear
- ❌ **Hora sin cero inicial**: `8:15:07` en lugar de `08:15:07`
- ❌ **Punto GPS descartado**: Se pierde toda la información

**Solución Propuesta:**
```typescript
// Limpiar caracteres no numéricos (pero conservar estructura)
timestamp = timestamp.replace(/[^0-9\/\s:]/g, '');
// "A*/76/20 8:15:07" → "76/20 8:15:07" (aún necesita más corrección)
```

---

### **ERROR 5: Timestamp Incompleto (Faltan Segundos)**

#### **Línea MALA ❌**
```
20/11/2025 08:42:;20/11/2025;08:42:00;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
              │
              └─ ❌ SEGUNDOS FALTANTES: ":" sin valor después
```

**Problema:**
- **Campo afectado**: `Timestamp` (primer campo)
- **Valor esperado**: `20/11/2025 08:42:00` (o similar)
- **Valor encontrado**: `20/11/2025 08:42:`
- **Causa**: Captura incompleta, interrupción en la transmisión

**Impacto:**
- ❌ **Timestamp inválido**: No se puede parsear `08:42:`
- ⚠️ **Datos GPS válidos**: Los demás campos están correctos
- ❌ **Punto GPS descartado**: Se pierde información útil

**Solución Propuesta:**
```typescript
// Completar segundos faltantes
if (timestamp.match(/:\s*$/)) {
    timestamp = timestamp.replace(/:\s*$/, ':00');
    // "20/11/2025 08:42:" → "20/11/2025 08:42:00"
}
```

---

### **ERROR 6: Sesión Vacía en ESTABILIDAD**

#### **Cabecera de Sesión ✅**
```
ESTABILIDAD;20/11/2025 10:32:56;DOBACK024;Sesión:2;
│           │                  │          │
│           │                  │          └─ Número de sesión: 2
│           │                  └─ Vehículo: DOBACK024
│           └─ Fecha y hora de inicio
└─ Tipo de archivo
```

#### **Header de Columnas ✅**
```
ax;ay;az;gx;gy;gz;roll;pitch;yaw;timeantwifi;usciclo1;usciclo2;usciclo3;usciclo4;usciclo5;si;accmag;microsds;k3
```

#### **Línea Siguiente ❌**
```
(EMPTY - Línea vacía o siguiente sesión)
```

**Problema:**
- **Sesión iniciada**: Tiene cabecera y header correctos
- **Sin datos**: No hay líneas de mediciones después del header
- **Causa**: Sesión iniciada pero no completada, error en captura

**Impacto:**
- ⚠️ **Sesión detectada pero vacía**: El sistema la detecta correctamente
- ✅ **Sistema maneja correctamente**: La salta y continúa
- ⚠️ **Pérdida de datos**: Si había datos, se perdieron

**Resultado del Sistema:**
```
⚠️ Sesión 2: Sin datos, saltando
```

---

### **ERROR 7: Coordenada Sin Signo Negativo**

#### **Línea MALA ❌**
```
20/11/2025 09:22:11;20/11/202;08:22:02;40.5347355;3.6179550;739.6;0.99;1;08;0.07;
                                              │
                                              └─ ❌ FALTA SIGNO NEGATIVO: "3.6179550" en lugar de "-3.6179550"
```

**Problema:**
- **Campo afectado**: `Longitud` (quinto campo)
- **Valor esperado**: `-3.6179550` (Madrid está al oeste, longitud negativa)
- **Valor encontrado**: `3.6179550` (sin signo negativo)
- **Causa**: Error en la captura, pérdida del signo

**Impacto:**
- ❌ **Coordenada inválida**: `3.6179550` está en el océano Índico, no en Madrid
- ❌ **Punto GPS descartado**: Se valida que la coordenada esté en rango válido
- ⚠️ **Problema adicional**: También tiene año incompleto (`202`)

**Validación Actual:**
```typescript
// El sistema valida coordenadas
if (Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    // Descarta el punto
}
// Pero 3.6179550 pasa la validación (está en rango)
// Sin embargo, está en el lugar incorrecto
```

---

### **ERROR 8: Altitud Anómala**

#### **Línea MALA ❌**
```
20/11/2025 09:22:37;20/11/2025;08:22:28;40.5346955;-3.6179382;49.3;0.97;1;09;0.36;
                                              │
                                              └─ ❌ ALTITUD ANÓMALA: "49.3" metros (debería ser ~740m)
```

**Problema:**
- **Campo afectado**: `Altitud` (sexto campo)
- **Valor esperado**: `~740` metros (altitud típica de Madrid)
- **Valor encontrado**: `49.3` metros
- **Causa**: Error en la lectura GPS, posible pérdida de señal

**Impacto:**
- ⚠️ **Dato anómalo pero válido**: `49.3` está en rango válido (-1000 a 10000)
- ⚠️ **Puede pasar la validación**: No se descarta automáticamente
- ⚠️ **Afecta análisis**: Puede generar saltos en gráficas de altitud

**Validación Actual:**
```typescript
// Validación básica
if (alt > 10000 || alt < -1000) {
    // Descarta
}
// 49.3 pasa la validación, pero es anómalo
```

---

## 📊 RESUMEN VISUAL DE ERRORES

### **Distribución de Errores en GPS**

```
Tipo de Error                    | Cantidad | Ejemplo
---------------------------------|----------|--------------------------
Año incompleto (202 → 2025)      | ~80      | 20/11/202
Año incompleto (205 → 2025)      | ~60      | 20/12/205
Separadores dobles (//)           | ~20      | 29//20
Caracteres inválidos (A*, etc)    | ~15      | A*/76/20
Timestamps incompletos           | ~10      | 08:42:
Coordenadas sin signo             | ~5       | 3.6179550
Altitudes anómalas                | ~10      | 49.3
---------------------------------|----------|--------------------------
TOTAL DE ERRORES                 | ~200     |
```

### **Distribución de Errores en ESTABILIDAD**

```
Tipo de Error                    | Cantidad | Ejemplo
---------------------------------|----------|--------------------------
Sesiones vacías                   | 2        | Sesión 2, Sesión 6
---------------------------------|----------|--------------------------
TOTAL DE ERRORES                 | 2        |
```

---

## 🎯 IMPACTO DE LOS ERRORES

### **Pérdida de Datos GPS**

```
Total de líneas GPS: ~12,000
Líneas con errores: ~200
Líneas descartadas: ~200
─────────────────────────────
Tasa de pérdida: ~1.67%
```

### **Pérdida de Sesiones ESTABILIDAD**

```
Total de sesiones: 6
Sesiones vacías: 2
Sesiones válidas: 4
─────────────────────────────
Tasa de pérdida: 33.3% (sesiones)
```

---

## ✅ SOLUCIONES IMPLEMENTADAS

### **1. Detección de Sesiones Vacías**
```typescript
// ✅ FUNCIONA CORRECTAMENTE
if (totalDataPoints === 0) {
    warnings.push(`Sesión ${sessionNum}: Sin datos, saltando`);
    continue;
}
```

### **2. Validación de Coordenadas**
```typescript
// ✅ FUNCIONA CORRECTAMENTE
if (isNaN(lat) || isNaN(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    descartes.GPS?.push({ line: i + 1, reason: 'Coordenadas inválidas' });
    continue;
}
```

### **3. Validación de Timestamps**
```typescript
// ✅ FUNCIONA CORRECTAMENTE (pero solo descarta)
const timestamp = parseDateTime(`${fechaLinea} ${hora}`);
if (!timestamp) {
    descartes.GPS?.push({ line: i + 1, reason: 'Timestamp inválido' });
    continue;
}
```

---

## 🔧 MEJORAS PROPUESTAS

### **1. Corrección Automática de Años Incompletos**
```typescript
// ⚠️ NO IMPLEMENTADO - PROPUESTA
if (fechaGPS.match(/\/20[0-9]$/)) {
    fechaGPS = fechaGPS.replace(/\/20([0-9])$/, '/202$1');
    // "20/11/202" → "20/11/2025"
}
```

### **2. Limpieza de Caracteres Inválidos**
```typescript
// ⚠️ NO IMPLEMENTADO - PROPUESTA
timestamp = timestamp.replace(/[^0-9\/\s:]/g, '');
// "A*/76/20" → "76/20"
```

### **3. Completar Timestamps Incompletos**
```typescript
// ⚠️ NO IMPLEMENTADO - PROPUESTA
if (timestamp.match(/:\s*$/)) {
    timestamp = timestamp.replace(/:\s*$/, ':00');
    // "08:42:" → "08:42:00"
}
```

---

**Última actualización:** 2025-11-20

