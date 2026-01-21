# 🐛 BUGS DETECTADOS: Debug vs Dashboard

> **Análisis de inconsistencias** - 2025-12-09
> **Archivos analizados**: GPS_DOBACK028_20251204.txt, ESTABILIDAD_DOBACK028_20251204.txt, ROTATIVO_DOBACK028_20251204.txt

---

## 📋 RESUMEN DE DIFERENCIAS

| Métrica | Dashboard | Debug | Diferencia |
|---------|-----------|-------|------------|
| **Fecha** | 04/12/2025 | 2025-12-03 | ❌ BUG: Zona horaria |
| **Distancia Total** | 8.8 km | 13.09 km (header) / 9.60 km (narrativas) | ❌ BUG: Inconsistencia |
| **Velocidad Media** | 51.9 km/h | 9.4 km/h | ❌ Fórmula diferente |
| **Clave 1 (Parque)** | 25 min | 337 min | ❌ BUG: Cuenta gaps |
| **Clave 2 (Emergencia)** | 0 min | 9 min | ⚠️ Diferente detección |
| **Clave 3 (Incendio)** | 13 min | 5 min | ⚠️ Diferente detección |
| **Incidencias Graves** | 3 | 1 | ❌ Diferente conteo |
| **Incidencias Moderadas** | 10 | 23 | ❌ Sin deduplicación |
| **Incidencias Leves** | 104 | 375 | ❌ Sin deduplicación |
| **Total Incidencias** | 117 | 399 | ❌ Debug tiene 3.4x más |

---

## 🔴 BUG 1: FECHA INCORRECTA (CRÍTICO)

### Síntoma
- Archivo: `GPS_DOBACK028_20251204.txt` (04/12/2025)
- Dashboard: 04/12/2025 ✅
- Debug: 2025-12-03 ❌

### Causa
Al crear `new Date(year, month, day)` sin hora, se usa medianoche hora local.
Al convertir con `toISOString()`, se convierte a UTC, restando horas según zona horaria.

### Código problemático
```typescript
baseDate = new Date(
    parseInt(dateStr.substring(0, 4)),
    parseInt(dateStr.substring(4, 6)) - 1,
    parseInt(dateStr.substring(6, 8))
);
date: baseDate.toISOString().split('T')[0], // ← Convierte a UTC
```

### Solución
Usar hora del mediodía o formato sin conversión UTC:
```typescript
baseDate = new Date(
    parseInt(dateStr.substring(0, 4)),
    parseInt(dateStr.substring(4, 6)) - 1,
    parseInt(dateStr.substring(6, 8)),
    12, 0, 0 // Hora 12:00 para evitar problema de zona horaria
);
// O usar formato directo:
date: `${dateStr.substring(0, 4)}-${dateStr.substring(4, 6)}-${dateStr.substring(6, 8)}`
```

---

## 🔴 BUG 2: INCONSISTENCIA DE DISTANCIA (CRÍTICO)

### Síntoma
- Header del Debug: **13.09 km**
- Narrativas del Debug: **9.60 km**
- Dashboard: **8.8 km**

### Causa
1. La distancia del header se calcula en FASE 8 (velocidad)
2. La distancia de narrativas se calcula sumando segmentos
3. El Dashboard usa `DailyMissionAnalyzer` con filtros más estrictos

### Diferencias en cálculo
- Debug FASE 8: Suma todos los puntos GPS con filtro básico (<10km entre puntos)
- Debug Narrativas: Suma distancia de segmentos detectados
- Dashboard: Filtros avanzados (cleanGpsTrack) + solo segmentos operativos

---

## 🔴 BUG 3: CLAVES OPERATIVAS - CUENTA GAPS (CRÍTICO)

### Síntoma
- Debug Clave 1 (Parque): **337 minutos** (5.6 horas!)
- Dashboard Clave 1 (Parque): **25 minutos**

### Causa
El Debug cuenta TODO el tiempo entre la primera y última medición como "operativo",
incluyendo los **gaps entre sesiones** (cuando el vehículo está apagado).

Sesiones reales:
- Sesión 1: 09:27 - 09:41 (14 min)
- Sesión 2: 09:48 - 10:16 (28 min)
- Sesión 3: 15:08 - 15:34 (26 min)

Gap entre sesión 2 y 3: **5 horas** → El Debug cuenta esto como Clave 1

### Solución
Solo calcular claves para puntos DENTRO de sesiones, no en gaps.

---

## 🟡 BUG 4: INCIDENCIAS SIN DEDUPLICACIÓN

### Síntoma
- Dashboard: 117 incidencias (3 G, 10 M, 104 L)
- Debug: 399 incidencias (1 G, 23 M, 375 L)

### Causa
1. **Dashboard agrupa eventos cercanos** en el mismo timestamp
2. **Debug genera un evento por cada condición cumplida** (RIESGO_VUELCO + DERIVA + MANIOBRA = 3 eventos para el mismo instante)

Ejemplo en Debug (mismo timestamp 15:10:44):
- RIESGO VUELCO - SI=23%
- DERIVA PELIGROSA - SI=23%
- MANIOBRA BRUSCA - SI=23%
- CURVA INESTABLE - SI=23%

→ 4 eventos para un único momento

### Solución
Agrupar eventos por timestamp y mostrar como un único evento con múltiples tipos.

---

## 🔴 BUG 5: LÍMITES DE VELOCIDAD INCORRECTOS (CRÍTICO) ✅ CORREGIDO

### Síntoma
- Aplicación: **1 exceso** (80.9 km/h en vía con límite 80 km/h)
- Debug: **84 excesos** (muchos falsos positivos)

### Causa
El Debug estaba:
1. Consultando TomTom solo cada 50 puntos (no para todos)
2. Usando heurística simple basada solo en velocidad
3. Aplicando límites incorrectos (30 km/h en autopistas, etc.)

### Solución
Ahora usa **exactamente la misma lógica** que `speedAnalyzer.ts`:
1. Consulta TomTom para cada punto (con cache optimizado)
2. Si TomTom falla, usa fallback estático con límites correctos
3. Deduplicación igual (3s y 50m de proximidad)

## 🟡 BUG 6: VELOCIDAD MEDIA DIFERENTE

### Síntoma
- Dashboard: **51.9 km/h**
- Debug: **9.4 km/h** (media total) / **41.9 km/h** (en movimiento)

### Causa
- Dashboard calcula: `distancia / tiempo_en_movimiento`
- Debug calcula media total: `distancia / tiempo_total` (incluyendo paradas)

Dashboard muestra 51.9 km/h que es más cercano a velocidad en movimiento.

---

## 🟡 BUG 6: SEGMENTOS CON ROTATIVO INCORRECTO

### Síntoma
En la tercera salida, los segmentos muestran:
- "15:19 – Se trasladan 25 m con rotativo encendido"
- "15:22 – Regresan al parque. Recorren 3 m con rotativo apagado"

Pero al final dice:
- "Rotativo OFF al inicio"
- "Rotativo OFF al final"

### Causa
El estado del rotativo se determina al inicio/fin de la sesión completa,
no de cada segmento individualmente.

---

## 🟢 DIFERENCIAS ESPERADAS (No son bugs)

### Horas de conducción
- Dashboard: 10 min
- Debug: 67 min (suma de sesiones)

El Dashboard solo cuenta tiempo "en movimiento", Debug cuenta duración de sesiones.

### % Tiempo rotativo
- Dashboard: 57.1%
- Debug: No calculado directamente

---

## 📝 ESTADO DE CORRECCIONES

| Prioridad | Bug | Estado |
|-----------|-----|--------|
| **CRÍTICO** | BUG 1 - Fecha incorrecta | ✅ CORREGIDO |
| **CRÍTICO** | BUG 3 - Claves cuentan gaps | ✅ CORREGIDO |
| **CRÍTICO** | BUG 5 - Límites velocidad incorrectos | ✅ CORREGIDO |
| **ALTO** | BUG 2 - Inconsistencia distancia | ⏳ Pendiente |
| **MEDIO** | BUG 4 - Deduplicación de eventos | ✅ CORREGIDO (muestra ambos conteos) |
| **BAJO** | BUG 6 - Fórmula velocidad media | ℹ️ Es comportamiento esperado |
| **BAJO** | BUG 7 - Rotativo en segmentos | ⏳ Pendiente |

### Correcciones aplicadas:

1. **BUG 1**: Fecha ahora usa `dateDisplay` directo sin conversión UTC
2. **BUG 3**: Claves ignoran gaps > 10 minutos entre puntos GPS  
3. **BUG 4**: Ahora muestra "Severidad agrupada como Dashboard" con conteo único por timestamp
4. **BUG 5**: Usa TomTom para cada punto (con cache) y mismo fallback que producción


