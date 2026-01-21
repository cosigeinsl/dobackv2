# Gráficas de Estabilidad - Componentes Avanzados

## Descripción

Componentes de gráficas específicas para visualización de datos de estabilidad, implementando las gráficas faltantes mencionadas en el plan de acción.

## Componentes Disponibles

### 1. StabilityIndexChart

**Ubicación:** `frontend/src/components/stability/StabilityIndexChart.tsx`

**Descripción:** Gráfica de Índice de Estabilidad (SI) vs Tiempo

**Características:**
- Muestra evolución del SI a lo largo del tiempo
- Incluye SIF (Índice de Estabilidad Frontal) como serie opcional
- Down-sampling automático para mejorar rendimiento (máx 2000 puntos)
- Escala Y de 0-1 (0-100%)
- Tooltips con valores en porcentaje

**Uso:**
```tsx
import { StabilityIndexChart } from '../components/stability/StabilityIndexChart';

<StabilityIndexChart data={stabilityData} height={400} />
```

### 2. RollPitchChart

**Ubicación:** `frontend/src/components/stability/RollPitchChart.tsx`

**Descripción:** Gráfica de Inclinaciones (Roll/Pitch) vs Tiempo

**Características:**
- Muestra evolución de inclinación lateral (roll) y frontal (pitch)
- Unidades en grados
- Colores diferenciados: Roll (gris), Pitch (azul)
- Down-sampling automático

**Uso:**
```tsx
import { RollPitchChart } from '../components/stability/RollPitchChart';

<RollPitchChart data={stabilityData} height={400} />
```

### 3. AngularVelocityChart

**Ubicación:** `frontend/src/components/stability/AngularVelocityChart.tsx`

**Descripción:** Gráfica de Velocidad Angular vs Tiempo

**Características:**
- Muestra evolución de velocidades angulares (gx, gy, gz)
- Unidades en °/s
- Tres series: Gx (verde), Gy (morado), Gz (naranja)
- Down-sampling automático

**Uso:**
```tsx
import { AngularVelocityChart } from '../components/stability/AngularVelocityChart';

<AngularVelocityChart data={stabilityData} height={400} />
```

### 4. StabilityChartsPanel

**Ubicación:** `frontend/src/components/stability/StabilityChartsPanel.tsx`

**Descripción:** Panel que agrupa todas las gráficas avanzadas

**Características:**
- Layout responsivo con Grid
- Incluye las tres gráficas principales
- Manejo de estados vacíos
- Integración con Material-UI

**Uso:**
```tsx
import { StabilityChartsPanel } from '../components/stability/StabilityChartsPanel';

<StabilityChartsPanel data={stabilityData} height={400} />
```

## Integración

### En UnifiedEstabilidad

Las gráficas avanzadas están disponibles en la pestaña "Gráficas Avanzadas" (índice 4) de la página `UnifiedEstabilidad.tsx`.

**Ruta:** `/estabilidad` → Pestaña "Gráficas Avanzadas"

### Datos Requeridos

Todos los componentes requieren un array de `StabilityDataPoint`:

```typescript
interface StabilityDataPoint {
    timestamp: string;
    si: number;
    sif?: number | null;
    roll: number;
    pitch: number;
    gx: number;
    gy: number;
    gz: number;
    // ... otros campos
}
```

## Rendimiento

- **Down-sampling:** Todos los componentes aplican down-sampling automático a máximo 2000 puntos
- **Lazy loading:** El panel se carga con `React.lazy()` para code splitting
- **Memoización:** Los datos de gráficas se memoizan con `useMemo`

## Dependencias

- `chart.js`: ^4.4.9
- `react-chartjs-2`: ^5.3.0
- `@mui/material`: ^5.17.1

## Mejoras Futuras

- [ ] Añadir zoom interactivo
- [ ] Exportar gráficas como imágenes
- [ ] Comparación entre sesiones
- [ ] Marcadores de eventos críticos
- [ ] Líneas de referencia (umbrales)
