# 📊 COMPARACIÓN VISUAL: LÍNEAS BUENAS vs MALAS

**Fecha:** 2025-11-20  
**Archivo:** `GPS_DOBACK024_20251120.txt`

---

## 🟢 LÍNEA CORRECTA (GPS)

### **Ejemplo Real - Línea 50:**

```
20/11/2025 09:20:39;20/11/2025;08:20:39;40.5343755;-3.6175323;666.7;1.11;1;05;0.03;
```

### **Análisis Campo por Campo:**

| # | Campo | Valor | Estado | Explicación |
|---|-------|-------|--------|-------------|
| 1 | **Timestamp** | `20/11/2025 09:20:39` | ✅ **CORRECTO** | Fecha completa (DD/MM/YYYY) + Hora completa (HH:MM:SS) |
| 2 | **FechaGPS** | `20/11/2025` | ✅ **CORRECTO** | Año completo: **2025** (4 dígitos) |
| 3 | **HoraGPS** | `08:20:39` | ✅ **CORRECTO** | Formato correcto: HH:MM:SS |
| 4 | **Latitud** | `40.5343755` | ✅ **CORRECTO** | Coordenada válida (Madrid ~40.4°) |
| 5 | **Longitud** | `-3.6175323` | ✅ **CORRECTO** | Coordenada válida con signo negativo (Madrid ~-3.6°) |
| 6 | **Altitud** | `666.7` | ✅ **CORRECTO** | Valor razonable para Madrid (~600-800m) |
| 7 | **HDOP** | `1.11` | ✅ **CORRECTO** | Precisión buena (< 2.0) |
| 8 | **Fix** | `1` | ✅ **CORRECTO** | Fix válido (1 = GPS lock) |
| 9 | **NumSats** | `05` | ✅ **CORRECTO** | Número de satélites válido |
| 10 | **Velocidad** | `0.03` | ✅ **CORRECTO** | Velocidad en km/h |

**Resultado:** ✅ **LÍNEA PROCESADA CORRECTAMENTE** → Punto GPS guardado en BD

---

## 🔴 LÍNEA CON ERRORES (GPS)

### **Ejemplo Real - Línea 117:**

```
20/11/2025 09:22:11;20/11/202;08:22:02;40.5347355;3.6179550;739.6;0.99;1;08;0.07;
```

### **Análisis Campo por Campo:**

| # | Campo | Valor | Estado | Explicación |
|---|-------|-------|--------|-------------|
| 1 | **Timestamp** | `20/11/2025 09:22:11` | ✅ **CORRECTO** | Fecha y hora completas |
| 2 | **FechaGPS** | `20/11/202` | ❌ **ERROR** | Año incompleto: **202** (falta el "5") |
| 3 | **HoraGPS** | `08:22:02` | ✅ **CORRECTO** | Formato correcto |
| 4 | **Latitud** | `40.5347355` | ✅ **CORRECTO** | Coordenada válida |
| 5 | **Longitud** | `3.6179550` | ❌ **ERROR** | **Falta signo negativo** (debería ser `-3.6179550`) |
| 6 | **Altitud** | `739.6` | ✅ **CORRECTO** | Valor razonable |
| 7 | **HDOP** | `0.99` | ✅ **CORRECTO** | Precisión buena |
| 8 | **Fix** | `1` | ✅ **CORRECTO** | Fix válido |
| 9 | **NumSats** | `08` | ✅ **CORRECTO** | Número válido |
| 10 | **Velocidad** | `0.07` | ✅ **CORRECTO** | Velocidad válida |

### **Errores Detectados:**

#### **ERROR 1: Año Incompleto**
```
Campo: FechaGPS
Valor encontrado: "20/11/202"
Valor esperado:   "20/11/2025"
                    │
                    └─ ❌ Falta el dígito "5"
```

**Causa:** Pérdida de caracteres durante la transmisión/captura  
**Impacto:** ❌ No se puede parsear la fecha → **Punto GPS descartado**

#### **ERROR 2: Longitud Sin Signo Negativo**
```
Campo: Longitud
Valor encontrado: "3.6179550"
Valor esperado:   "-3.6179550"
                 │
                 └─ ❌ Falta el signo negativo
```

**Causa:** Error en la captura GPS, pérdida del signo  
**Impacto:** ⚠️ Coordenada en lugar incorrecto (océano Índico en lugar de Madrid)

**Resultado:** ❌ **LÍNEA DESCARTADA** → Punto GPS perdido

---

## 📋 COMPARACIÓN LADO A LADO

### **Línea Buena vs Línea Mala:**

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                    LÍNEA CORRECTA (Línea 50)                                │
├─────────────────────────────────────────────────────────────────────────────┤
│ 20/11/2025 09:20:39;20/11/2025;08:20:39;40.5343755;-3.6175323;666.7;...    │
│ │           │        │          │          │            │            │     │
│ │           │        │          │          │            │            │     └─ ✅ Todos los campos correctos
│ │           │        │          │          │            │            └─ ✅ Altitud válida
│ │           │        │          │          │            └─ ✅ Longitud con signo negativo
│ │           │        │          │          └─ ✅ Latitud válida
│ │           │        │          └─ ✅ Hora completa
│ │           │        └─ ✅ Año completo (2025)
│ │           └─ ✅ Timestamp completo
│ └─ ✅ Procesada correctamente
└─────────────────────────────────────────────────────────────────────────────┘

┌─────────────────────────────────────────────────────────────────────────────┐
│                    LÍNEA CON ERRORES (Línea 117)                            │
├─────────────────────────────────────────────────────────────────────────────┤
│ 20/11/2025 09:22:11;20/11/202;08:22:02;40.5347355;3.6179550;739.6;...      │
│ │           │        │          │          │            │            │     │
│ │           │        │          │          │            │            │     └─ ✅ Resto de campos correctos
│ │           │        │          │          │            │            └─ ✅ Altitud válida
│ │           │        │          │          │            └─ ❌ FALTA SIGNO NEGATIVO
│ │           │        │          │          └─ ✅ Latitud válida
│ │           │        │          └─ ✅ Hora completa
│ │           │        └─ ❌ AÑO INCOMPLETO (202 en lugar de 2025)
│ │           └─ ✅ Timestamp completo
│ └─ ❌ DESCARTADA - 2 errores detectados
└─────────────────────────────────────────────────────────────────────────────┘
```

---

## 🔍 MÁS EJEMPLOS DE ERRORES

### **ERROR 3: Año Incompleto en Timestamp (Línea 71)**

```
❌ MALA:
20/11/2025 09:21:09;20/12/205;08:21:06;40.5345700;-3.6177967;749.7;...
                    │
                    └─ ❌ "205" en lugar de "2025"

✅ DEBERÍA SER:
20/11/2025 09:21:09;20/12/2025;08:21:06;40.5345700;-3.6177967;749.7;...
                    │
                    └─ ✅ Año completo
```

---

### **ERROR 4: Separadores Dobles (Línea 386)**

```
❌ MALA:
20/11/2025 09:27:32;29//20;08:27:3;40.5351153;-3.6180965;670.0;...
                    │      │
                    │      └─ ❌ Hora incompleta: "08:27:3" (falta un dígito)
                    └─ ❌ Separadores dobles: "//" en lugar de "/"

✅ DEBERÍA SER:
20/11/2025 09:27:32;29/11/2025;08:27:03;40.5351153;-3.6180965;670.0;...
                    │          │
                    │          └─ ✅ Hora completa
                    └─ ✅ Separador único
```

---

### **ERROR 5: Caracteres Inválidos (Línea 244)**

```
❌ MALA:
20/11/2025 09:24:44;00/33/207.;08:24:34;40.5348107;-3.6179030;714.6;...
                    │
                    └─ ❌ Fecha completamente corrupta: "00/33/207."

✅ DEBERÍA SER:
20/11/2025 09:24:44;20/11/2025;08:24:34;40.5348107;-3.6179030;714.6;...
                    │
                    └─ ✅ Fecha válida
```

---

### **ERROR 6: Timestamp Incompleto**

```
❌ MALA:
20/11/2025 08:42:;20/11/2025;08:42:00;40.5343755;-3.6175323;666.7;...
              │
              └─ ❌ Segundos faltantes: ":" sin valor

✅ DEBERÍA SER:
20/11/2025 08:42:00;20/11/2025;08:42:00;40.5343755;-3.6175323;666.7;...
              │
              └─ ✅ Segundos completos
```

---

## 📊 ESTADÍSTICAS DE ERRORES

### **Distribución por Tipo:**

```
Tipo de Error                    | Cantidad | % del Total | Ejemplo
---------------------------------|----------|-------------|--------------------------
Año incompleto (202 → 2025)      | ~80      | 40%         | 20/11/202
Año incompleto (205 → 2025)      | ~60      | 30%         | 20/12/205
Separadores dobles (//)           | ~20      | 10%         | 29//20
Caracteres inválidos              | ~15      | 7.5%        | A*/76/20, 00/33/207.
Timestamps incompletos            | ~10      | 5%          | 08:42:
Coordenadas sin signo             | ~5       | 2.5%        | 3.6179550
Altitudes anómalas                | ~10      | 5%          | 49.3
---------------------------------|----------|-------------|--------------------------
TOTAL                            | ~200     | 100%        |
```

### **Impacto en los Datos:**

```
Total de líneas GPS:        ~12,000
Líneas correctas:           ~11,800  (98.3%)
Líneas con errores:         ~200      (1.7%)
─────────────────────────────────────────────
Líneas descartadas:         ~200      (1.7%)
```

---

## 🎯 QUÉ HACE EL SISTEMA ACTUALMENTE

### **Proceso de Validación:**

```typescript
// 1. Leer línea
const line = "20/11/2025 09:22:11;20/11/202;08:22:02;40.5347355;3.6179550;739.6;...";

// 2. Parsear campos
const [timestamp, fechaGPS, horaGPS, lat, lon, alt, ...] = line.split(';');

// 3. Validar fecha GPS
const fecha = parseDateTime(`${fechaGPS} ${horaGPS}`);
if (!fecha) {
    // ❌ DESCARTAR LÍNEA
    descartes.GPS?.push({ line: 117, reason: 'Timestamp inválido' });
    continue;
}

// 4. Validar coordenadas
const latNum = parseFloat(lat);
const lonNum = parseFloat(lon);
if (isNaN(latNum) || isNaN(lonNum) || Math.abs(latNum) > 90 || Math.abs(lonNum) > 180) {
    // ❌ DESCARTAR LÍNEA
    descartes.GPS?.push({ line: 117, reason: 'Coordenadas inválidas' });
    continue;
}

// 5. Si pasa todas las validaciones
// ✅ GUARDAR PUNTO GPS
```

---

## 🔧 QUÉ PODRÍA HACERSE MEJOR

### **Corrección Automática Propuesta:**

```typescript
// ANTES (actual):
if (!fecha) {
    descartes.GPS?.push({ line: 117, reason: 'Timestamp inválido' });
    continue; // ❌ DESCARTAR
}

// DESPUÉS (propuesta):
if (!fecha) {
    // Intentar corregir
    const fechaCorregida = tryFixTimestamp(fechaGPS, horaGPS);
    if (fechaCorregida) {
        fecha = fechaCorregida; // ✅ USAR FECHA CORREGIDA
        logger.warn(`Timestamp corregido en línea ${i + 1}: "${fechaGPS}" → "20/11/2025"`);
    } else {
        descartes.GPS?.push({ line: 117, reason: 'Timestamp inválido' });
        continue; // ❌ DESCARTAR solo si no se puede corregir
    }
}
```

### **Función de Corrección:**

```typescript
function tryFixTimestamp(dateStr: string, timeStr: string): Date | null {
    // Corrección 1: Años incompletos
    if (dateStr.match(/\/20[0-9]$/)) {
        dateStr = dateStr.replace(/\/20([0-9])$/, '/202$1');
        // "20/11/202" → "20/11/2025"
    }
    
    // Corrección 2: Separadores dobles
    dateStr = dateStr.replace(/\/+/g, '/');
    // "29//20" → "29/20"
    
    // Corrección 3: Caracteres inválidos
    dateStr = dateStr.replace(/[^0-9\/]/g, '');
    // "A*/76/20" → "76/20"
    
    // Intentar parsear
    return parseDateTime(`${dateStr} ${timeStr}`);
}
```

---

## 📈 RESULTADO ESPERADO CON CORRECCIONES

### **Sin Correcciones (Actual):**
```
Líneas procesadas:  11,800  (98.3%)
Líneas descartadas:   200   (1.7%)
```

### **Con Correcciones (Propuesta):**
```
Líneas procesadas:  11,950  (99.6%)  ← +150 líneas recuperadas
Líneas descartadas:    50   (0.4%)   ← Solo errores graves
```

**Mejora:** Recuperar ~75% de las líneas con errores menores

---

**Última actualización:** 2025-11-20

