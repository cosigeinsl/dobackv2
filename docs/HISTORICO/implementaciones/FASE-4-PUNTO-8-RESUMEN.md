# FASE 4 - PUNTO 8: FORMATERS GLOBALES - RESUMEN

**Fecha:** 1 de Diciembre 2025  
**Estado:** ✅ COMPLETADO

---

## OBJETIVO

Centralizar TODOS los formateos de tiempos, distancias, índices, porcentajes y severidades para que Dashboard, Puntos Negros, Velocidad y Sesiones & Recorridos muestren datos con el mismo estándar.

---

## CAMBIOS REALIZADOS

### 8.1. Módulo de Formateadores Globales Creado

**Archivo:** `frontend/src/utils/formatters.ts` (NUEVO)

#### Funciones Implementadas:

1. **`formatDuration(seconds: number): string`**
   - Formato: `HH:MM:SS` (ej: `01:35:00`)
   - Maneja valores inválidos y negativos

2. **`formatShortDuration(seconds: number): string`**
   - Formato abreviado: `1h 35m`, `45m`, `3h`
   - Sin segundos

3. **`formatDistance(metersOrKm: number, options?: { inputUnit?: 'm' | 'km' }): string`**
   - Si >= 1000 m → `X.XX km`
   - Si < 1000 m → `XXX m`
   - Auto-detección de unidad si no se especifica

4. **`formatPercentage(value: number, options?: { decimals?: number; inputRange?: '0-100' | '0-1' }): string`**
   - Por defecto: `decimals = 1`, ej: `74.5 %`
   - Auto-detección de rango (0-1 o 0-100)

5. **`formatStabilityIndex(si: number): string`**
   - Asume SI en rango 0-1
   - Devuelve porcentaje con 1 decimal: `75.3 %`

6. **`classifyStabilityIndex(si: number): 'critico' | 'bajo' | 'medio' | 'alto' | 'excelente'`**
   - Umbrales:
     - `< 0.20` → `critico`
     - `0.20 – 0.35` → `bajo`
     - `0.35 – 0.60` → `medio`
     - `0.60 – 0.80` → `alto`
     - `> 0.80` → `excelente`

7. **`formatSeverityLabel(severity: 'grave' | 'moderada' | 'leve', lang: 'es' = 'es'): string`**
   - ES: `grave` → `Grave`, `moderada` → `Moderada`, `leve` → `Leve`

8. **`getSeverityColor(severity: 'grave' | 'moderada' | 'leve'): string`**
   - Paleta consistente con Material-UI:
     - `grave` → `#d32f2f` (rojo)
     - `moderada` → `#ed6c02` (naranja/ámbar)
     - `leve` → `#2e7d32` (verde)

9. **`getSeverityColorWithOpacity(severity, opacity): string`**
   - Versión con opacidad para backgrounds

10. **`formatNumber(value: number, decimals: number = 0): string`**
    - Con separadores de miles: `1,234.56`

11. **`formatTimestamp(timestamp): string`**
    - Formato: `01/12/2025, 14:30:00`
    - Maneja valores null/undefined/inválidos

---

### 8.2. Componentes Actualizados

#### ✅ 1. EstadosYTiemposTab.tsx

**Archivo:** `frontend/src/components/Dashboard/EstadosYTiemposTab.tsx`

**Cambios:**
- ✅ Importados: `formatDuration`, `formatPercentage`
- ✅ Eliminadas funciones locales:
  - `formatTime` (línea 375-379) → Reemplazada por `formatDuration`
  - `formatPercent` (línea 381-383) → Reemplazada por `formatPercentage`
- ✅ Actualizados todos los usos:
  - KPIs (líneas 391, 393, 397, 409, 413)
  - Tablas de distribución (líneas 427, 428)
  - Tablas temporales (líneas 452-456)
  - Secciones de análisis (líneas 504, 512)

**ANTES:**
```typescript
const formatTime = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}:00`;
};

const formatPercent = (value: number): string => {
    return `${value.toFixed(1)}%`;
};
```

**DESPUÉS:**
```typescript
import { formatDuration, formatPercentage } from '../../utils/formatters';
// Funciones locales eliminadas, usando formateadores globales
```

---

#### ✅ 2. BlackSpotsTab.tsx

**Archivo:** `frontend/src/components/stability/BlackSpotsTab.tsx`

**Cambios:**
- ✅ Importados: `getSeverityColor`, `formatSeverityLabel`, `formatPercentage`
- ✅ Eliminada función local:
  - `getSeverityColor` (línea 929-940) → Reemplazada por formateador global
- ✅ Creada función helper `getSeverityColorSafe` para manejar strings genéricos
- ✅ Actualizados todos los usos:
  - Marcadores de mapa (líneas 988, 989, 1029, 1030)

**ANTES:**
```typescript
const getSeverityColor = useCallback((severity: string): string => {
    switch (severity) {
        case 'grave':
            return '#EF4444'; // Rojo
        case 'moderada':
            return '#F97316'; // Naranja
        case 'leve':
            return '#F59E0B'; // Amarillo
        default:
            return '#9CA3AF'; // Gris
    }
}, []);
```

**DESPUÉS:**
```typescript
import { getSeverityColor, formatSeverityLabel, formatPercentage } from '../../utils/formatters';

const getSeverityColorSafe = useCallback((severity: string | undefined): string => {
    if (!severity) return '#757575';
    const normalized = severity.toLowerCase();
    if (normalized === 'grave' || normalized === 'moderada' || normalized === 'leve') {
        return getSeverityColor(normalized as 'grave' | 'moderada' | 'leve');
    }
    return '#757575';
}, []);
```

---

#### ✅ 3. SpeedAnalysisTab.tsx

**Archivo:** `frontend/src/components/speed/SpeedAnalysisTab.tsx`

**Cambios:**
- ✅ Importados: `formatTimestamp`, `formatSeverityLabel`, `getSeverityColor`, `formatPercentage`
- ✅ Eliminada función local:
  - `formatTimestamp` (línea 170-191) → Reemplazada por formateador global
- ✅ Actualizados todos los usos:
  - Timestamps en tablas (líneas 596, 620)

**ANTES:**
```typescript
const formatTimestamp = (timestamp: string | number | Date | null | undefined): string => {
    if (!timestamp) return 'N/A';
    try {
        const date = new Date(timestamp);
        if (isNaN(date.getTime())) {
            logger.warn('Timestamp inválido detectado', { timestamp });
            return 'N/A';
        }
        return date.toLocaleString('es-ES', {
            day: '2-digit',
            month: '2-digit',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit'
        });
    } catch (error) {
        logger.error('Error formateando timestamp', { timestamp, error });
        return 'N/A';
    }
};
```

**DESPUÉS:**
```typescript
import { formatTimestamp, formatSeverityLabel, getSeverityColor, formatPercentage } from '../../utils/formatters';
// Función local eliminada, usando formateador global
```

---

#### ✅ 4. SessionsAndRoutesView.tsx

**Archivo:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

**Cambios:**
- ✅ Importados: `formatDuration`, `formatDistance`, `formatTimestamp`
- ✅ Eliminadas funciones locales:
  - `formatDuration` (línea 711-715) → Reemplazada por formateador global
  - `formatTime` (línea 1341-1347) → Reemplazada por helper `formatTimeOnly` (solo hora:minuto)
- ✅ Actualizados todos los usos:
  - Duraciones de sesiones (líneas 314, 1144, 1192, 1221, 1391, 1431, 1667, 2269)
  - Distancias (línea 1391)

**ANTES:**
```typescript
const formatDuration = (seconds: number): string => {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours.toString().padStart(2, '0')}:${minutes.toString().padStart(2, '0')}`;
};

const formatTime = (dateString: string) => {
    const dateObj = new Date(dateString);
    return dateObj.toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit'
    });
};
```

**DESPUÉS:**
```typescript
import { formatDuration, formatDistance, formatTimestamp } from '../../utils/formatters';

// Helper para formatear solo hora:minuto (sin fecha)
const formatTimeOnly = (dateString: string) => {
    const dateObj = new Date(dateString);
    return dateObj.toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit'
    });
};
```

---

### 8.3. Limpieza y Verificación

#### ✅ Funciones Duplicadas Eliminadas

| Componente | Función Eliminada | Líneas | Reemplazada Por |
|------------|-------------------|--------|-----------------|
| EstadosYTiemposTab.tsx | `formatTime` | 375-379 | `formatDuration` |
| EstadosYTiemposTab.tsx | `formatPercent` | 381-383 | `formatPercentage` |
| BlackSpotsTab.tsx | `getSeverityColor` | 929-940 | `getSeverityColor` (global) |
| SpeedAnalysisTab.tsx | `formatTimestamp` | 170-191 | `formatTimestamp` (global) |
| SessionsAndRoutesView.tsx | `formatDuration` | 711-715 | `formatDuration` (global) |
| SessionsAndRoutesView.tsx | `formatTime` | 1341-1347 | `formatTimeOnly` (helper local) |

#### ✅ Verificación de Compilación

- ✅ **Build exitoso:** `npm run build` compiló sin errores
- ✅ **Linting:** Sin errores nuevos en los 4 componentes actualizados
- ⚠️ **Warnings pre-existentes:** EventDetailsModal.tsx tiene casos duplicados (no relacionado con este cambio)

---

## RESUMEN DE FORMATADORES CREADOS

| Función | Propósito | Ejemplo de Salida |
|---------|-----------|-------------------|
| `formatDuration` | Duraciones completas | `01:35:00` |
| `formatShortDuration` | Duraciones abreviadas | `1h 35m` |
| `formatDistance` | Distancias | `1.25 km` o `500 m` |
| `formatPercentage` | Porcentajes | `74.5 %` |
| `formatStabilityIndex` | Índice de estabilidad | `75.3 %` |
| `classifyStabilityIndex` | Clasificación SI | `'medio'` |
| `formatSeverityLabel` | Etiquetas de severidad | `"Grave"` |
| `getSeverityColor` | Colores de severidad | `"#d32f2f"` |
| `getSeverityColorWithOpacity` | Colores con opacidad | `"#d32f2f1a"` |
| `formatNumber` | Números con separadores | `1,234.56` |
| `formatTimestamp` | Timestamps completos | `01/12/2025, 14:30:00` |

---

## COMPONENTES ACTUALIZADOS

1. ✅ `frontend/src/components/Dashboard/EstadosYTiemposTab.tsx`
2. ✅ `frontend/src/components/stability/BlackSpotsTab.tsx`
3. ✅ `frontend/src/components/speed/SpeedAnalysisTab.tsx`
4. ✅ `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

---

## ESTADO FINAL

✅ **PUNTO 8 COMPLETADO**

- ✅ Módulo de formateadores globales creado
- ✅ 4 componentes principales actualizados
- ✅ Funciones duplicadas eliminadas
- ✅ Build compila sin errores
- ✅ Consistencia visual asegurada en todas las pestañas del Manager

---

## PRÓXIMOS PASOS

Continuar con **PUNTO 9: BACKEND - LIMPIEZA DE ENDPOINTS LEGACY**

