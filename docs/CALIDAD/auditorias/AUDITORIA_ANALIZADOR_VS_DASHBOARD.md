# 🔍 AUDITORÍA: Analizador Debug vs Dashboard Sesiones

> **Documento de auditoría** - Comparación de consistencia
> **Última auditoría**: 2025-12-09

---

## 📋 RESUMEN

| Aspecto | Dashboard (Sesiones y Recorridos) | Analizador Debug | Estado |
|---------|-----------------------------------|------------------|--------|
| Fuente de datos | BD (sesiones guardadas) | Archivos subidos (sin BD) | ⚠️ Diferente |
| Narrativas | `DailyMissionAnalyzer` completo | **Misma lógica de segmentos** | ✅ Consistente |
| Segmentos | 5 tipos (departure/arrival/transfer/return/idle) | **5 tipos (misma detección)** | ✅ Consistente |
| Geocodificación | Sí (Nominatim) | **Opcional (switch)** | ✅ Implementada |
| Eventos estabilidad | Desde BD | Detectados en tiempo real | ✅ Consistente |
| Eventos velocidad | Desde BD | Detectados en tiempo real | ✅ Consistente (mismo motor) |
| Distancia | Calculada con filtros avanzados | **Filtros similares (<1200m saltos)** | ✅ Consistente |
| Claves operativas | Desde BD (OperationalKeyCalculator) | Calculadas simplificadas | ⚠️ Simplificado |

---

## 🔧 DASHBOARD: Sesiones y Recorridos

### Endpoint Principal
```
GET /api/sessions/daily-report?vehicleId=X&date=YYYY-MM-DD
```

### Motor Usado
`DailyMissionAnalyzer` (backend/src/services/DailyMissionAnalyzer.ts)

### Estructura de Misión
```typescript
interface Mission {
    sessionId: string;
    vehicleId: string;
    vehicleName?: string;
    startTime: Date;
    endTime: Date;
    rotativoStateAtStart: number | null;
    rotativoStateAtEnd: number | null;
    segments: MissionSegment[];       // ✅ Segmentos detallados
    totalDistanceMeters: number;
    totalDurationSeconds: number;
    stabilityEvents: any[];           // ✅ Eventos de BD
    timeline: string[];               // ✅ Narrativa completa
    notes: string[];
}
```

### Tipos de Segmentos
| Tipo | Descripción | Condición |
|------|-------------|-----------|
| `departure` | Salida del parque | Primer movimiento |
| `arrival` | Llegada a emergencia | Rotativo ON + parado |
| `transfer` | Traslado entre emergencias | Rotativo ON + movimiento |
| `return` | Regreso al parque | Rotativo OFF + movimiento |
| `idle` | Parada | Sin movimiento |

### Detección de Intervenciones
- **Condición**: Segmento con `rotativoState === 1` + `type === 'arrival'` o `type === 'idle'` con duración ≥ 2 min
- **Extrae**: Hora, ubicación (geocodificada), duración

### Narrativa (Timeline)
Genera texto tipo:
```
🚒 Informe Operativo – DOBACK028 — 04/12/2025

🔹 Primera salida

• Intervención 1: 09:32 – 09:45 en C/ Mayor 15 (13 min).

09:27 – Salen del parque desde Parque de Bomberos. Recorren 2.3 km con rotativo encendido.
09:32 – Llegan a C/ Mayor 15 y permanecen 13 min con rotativo encendido.
09:45 – Regresan al parque. Recorren 1.8 km con rotativo apagado.

🧾 Resumen operativo del día
1 intervención registrada durante el día.
```

---

## 🔍 ANALIZADOR DEBUG

### Endpoint
```
POST /api/debug/daily-analysis (multipart/form-data)
```

### Motor Usado
- Parsers directos (RobustGPSParser, RobustStabilityParser, RobustRotativoParser)
- SessionDetectorV2, TemporalCorrelator, SessionValidator
- Detección de eventos inline (usando reglas de producción)

### Estructura de Narrativa Actual
```typescript
narrativas: {
    salidas: Array<{
        numero: number;
        titulo: string;
        horaInicio: string;
        horaFin: string;
        duracionMinutos: number;
        distanciaKm: number;
        intervenciones: Array<{
            hora: string;
            ubicacion: string;         // ❌ Solo coordenadas
            duracionMinutos: number;
        }>;
        timeline: string[];
        rotativoInicio: boolean;
        rotativoFin: boolean;
    }>;
    resumenDia: string[];
    totalSalidas: number;
    totalIntervenciones: number;
}
```

### Detección de Intervenciones (Simplificada)
- **Condición**: `speed < 5 km/h` + rotativo ON
- **Duración mínima**: 2 minutos
- **Ubicación**: Solo coordenadas (sin geocodificación)

---

## ⚠️ DIFERENCIAS DETECTADAS

### 1. Segmentación del Recorrido ✅ CORREGIDO

**Dashboard**: Detecta 5 tipos de segmentos con lógica compleja:
- Considera velocidad, rotativo, distancia, duración
- Merge de segmentos consecutivos iguales
- Normalización para narrativa (primer segmento = departure)

**Analizador Debug**: ✅ **AHORA CONSISTENTE** - Detecta los 5 tipos de segmentos:
- Usa mismos umbrales (SPEED_STOP=5 km/h, STOP_DIST=50m, MIN_STOP_DUR=120s)
- Detecta departure/arrival/transfer/return/idle
- Normaliza primer segmento a departure
- Genera narrativa detallada por segmento

### 2. Geocodificación

**Dashboard**: Usa Nominatim para convertir coordenadas a direcciones:
```typescript
const analyzer = new DailyMissionAnalyzer({
    skipGeocoding: false,
    geocodeTimeoutMs: 8000,
    geocodePauseMs: 1200,
});
```

**Analizador Debug**: No geocodifica:
```typescript
ubicacion: `${gps.latitude.toFixed(4)}, ${gps.longitude.toFixed(4)}`
```

### 3. Cálculo de Distancia

**Dashboard** (DailyMissionAnalyzer):
- Limpia track GPS antes de calcular
- Descarta saltos > 1200m (configurable)
- Descarta velocidades instantáneas > 110 km/h
- Filtra spikes aislados

**Analizador Debug**:
- Filtro básico (< 10 km entre puntos)
- Sin filtro de velocidad instantánea
- Sin detección de spikes

### 4. Narrativa

**Dashboard**: Narrativa detallada con:
- Formato "Salen del parque desde X. Recorren Y km con rotativo Z."
- Paradas entre segmentos detectadas
- Resumen final del día

**Analizador Debug**: Narrativa simplificada con:
- Solo hora inicio/fin y totales
- Lista de intervenciones
- Sin detalle de cada tramo

---

## ✅ CONSISTENCIAS

### 1. Detección de Sesiones
Ambos usan `SessionDetectorV2` para detectar sesiones basándose en gaps temporales.

### 2. Correlación Temporal
Ambos usan `TemporalCorrelator` para unir GPS, Estabilidad y Rotativo.

### 3. Eventos de Estabilidad
El Analizador Debug usa las **mismas reglas** que producción:
- SI < 50% para generar eventos
- Severidad por SI (GRAVE <20%, MODERADA 20-35%, LEVE 35-50%)
- Tipos: RIESGO_VUELCO, VUELCO_INMINENTE, DERIVA_PELIGROSA, MANIOBRA_BRUSCA

### 4. Eventos de Velocidad
El Analizador Debug usa **límites de camiones** de producción:
- Límites por tipo de vía (90/80/70/30 km/h)
- Severidad por exceso absoluto (>10/>20 km/h)
- Intenta consultar TomTom (con fallback)

---

## 📋 RECOMENDACIONES

### Completados ✅

1. ~~**Añadir segmentación completa al Analizador**~~ ✅ HECHO
   - Usa la misma lógica de detección de segmentos
   - Muestra los 5 tipos de segmentos con colores

2. ~~**Mejorar narrativa**~~ ✅ HECHO
   - Genera texto descriptivo por cada segmento
   - Timeline detallado igual que Dashboard

### Media Prioridad

3. ~~**Añadir geocodificación (opcional)**~~ ✅ HECHO
   - Switch para activar/desactivar
   - Usa Nominatim igual que Dashboard
   - Convierte coordenadas a direcciones (C/ Mayor 15)
   - ~1 segundo por punto geocodificado

4. **Mejorar limpieza de GPS**
   - Usar `cleanGpsTrack` completo de DailyMissionAnalyzer
   - Aplicar filtros de velocidad instantánea y spikes

### Baja Prioridad

5. **Añadir notas y advertencias**
   - Detectar rotativo encendido sin apagar al final
   - Detectar falta de regreso al parque

---

## 📁 ARCHIVOS FUENTE

| Archivo | Descripción |
|---------|-------------|
| `backend/src/services/DailyMissionAnalyzer.ts` | Motor de narrativas del Dashboard |
| `backend/src/routes/index.ts` (línea 487) | Endpoint `/api/sessions/daily-report` |
| `backend/src/routes/debug.ts` | Endpoint `/api/debug/daily-analysis` |
| `frontend/src/components/sessions/SessionsAndRoutesView.tsx` | Dashboard de Sesiones |
| `frontend/src/pages/DebugDailyAnalysis.tsx` | Página del Analizador Debug |


