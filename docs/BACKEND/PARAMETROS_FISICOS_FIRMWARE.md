# Parámetros Físicos del Firmware

## Descripción

Este documento describe los parámetros físicos del firmware Doback que se almacenan en `VehicleConfiguration` para personalizar el cálculo de estabilidad por vehículo.

## Parámetros Disponibles

### Parámetros Básicos de Geometría

| Campo | Variable Firmware | Descripción | Default | Unidades |
|-------|------------------|-------------|---------|----------|
| `cgHeight` | `h` | Altura centro de gravedad | 1.3 m (1300mm) | metros |
| `trackWidth` | `s` | Semivia (ancho de vía / 2) | 2.1 m (2100mm) | metros |
| `wheelbase` | `d1` | Distancia entre ejes | 4.5 m | metros |
| `wheelbaseFrontal` | `k4` | Distancia entre ejes frontal | 1.1 m (1100mm) | metros |
| `mass` | - | Masa del vehículo | 12000 kg | kilogramos |

### Parámetros de Estabilidad

| Campo | Variable Firmware | Descripción | Default | Unidades |
|-------|------------------|-------------|---------|----------|
| `coeff` | `coeff` | Coeficiente de estabilidad (usado en cálculo de wcrit) | null | adimensional |
| `alpha` | `alpha` | Ángulo crítico lateral | null | radianes |
| `alphav` | `alphav` | Ángulo crítico vertical | null | radianes |

### Constantes de Estabilidad (k1-k4)

| Campo | Variable Firmware | Descripción | Default | Uso |
|-------|------------------|-------------|---------|-----|
| `k1` | `k1` | Factor de peso para inclinación lateral | 1.15 | Cálculo SI y SIF |
| `k2` | `k2` | Factor de peso para velocidad angular | 1.0 | Cálculo SI |
| `k3` | `k3` | Umbral LEDs | 0.7 | Indicadores visuales |
| `k4` | `k4` | Distancia entre ejes frontal | 1.1 m | Cálculo SIF |

### Metadata

| Campo | Descripción | Tipo |
|-------|-------------|------|
| `firmwareVersion` | Versión del firmware que usa estos parámetros | String |
| `calibrationDate` | Fecha de calibración de parámetros | DateTime |

## Uso en Cálculos

### Cálculo de SI (Índice de Estabilidad Lateral)

```typescript
// Ángulo crítico lateral
const phi1crit = Math.atan((s / 2) / h);  // s = trackWidth, h = cgHeight

// Velocidad angular crítica
const wcrit = Math.sqrt(coeff * s / 1000 * alphav / 4) * 360 / 6.28 * 1000;

// SI
const si = 1 - k1 * (phi1 / phi1crit) - k2 * (gyavg / wcrit) * (gyavg / wcrit);
```

### Cálculo de SIF (Índice de Estabilidad Frontal)

```typescript
// Ángulo crítico frontal
const phi1critF = Math.atan((k4 / 2) / h);  // k4 = wheelbaseFrontal, h = cgHeight

// Ángulo frontal actual
const phi1F = Math.abs(Math.atan(ay / az));

// SIF
const sif = 1 - k1 * (phi1F / phi1critF);
```

## Valores por Defecto del Firmware

Según el firmware Doback (cabina.txt):

- `h` (cgHeight): 1300mm = 1.3m
- `s` (trackWidth): 2100mm = 2.1m (semivia)
- `k4` (wheelbaseFrontal): 1100mm = 1.1m
- `k1`: 1.15
- `k2`: 1.0
- `k3`: 0.7

## Migración

La migración `010_add_firmware_physical_params.sql` añade estos campos a la tabla `VehicleConfiguration`.

Para aplicar:

```bash
psql -U postgres -d dobacksoft -f database/migrations/010_add_firmware_physical_params.sql
```

## API

### Obtener configuración de vehículo

```typescript
GET /api/vehicles/:id/configuration
```

### Actualizar parámetros físicos

```typescript
PUT /api/vehicles/:id/configuration
{
  "cgHeight": 1.3,
  "trackWidth": 2.1,
  "wheelbase": 4.5,
  "wheelbaseFrontal": 1.1,
  "coeff": 0.85,
  "alpha": 0.35,
  "alphav": 0.4,
  "k1": 1.15,
  "k2": 1.0,
  "k3": 0.7,
  "k4": 1.1,
  "firmwareVersion": "v2.1.0",
  "calibrationDate": "2026-01-15T00:00:00Z"
}
```

## Referencias

- Firmware Doback: `backend/data/externo/GENERADOR INFORMES/`
- Cálculo SI: `backend/src/utils/siValidator.ts`
- Cálculo SIF: `backend/src/utils/sifCalculator.ts`
