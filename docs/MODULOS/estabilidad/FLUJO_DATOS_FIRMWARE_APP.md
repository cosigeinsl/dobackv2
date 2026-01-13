# 🔄 FLUJO DE DATOS: FIRMWARE DOBACK → APLICACIÓN

**Actualizado:** 13 de enero de 2026  
**Versión:** 2.0 (con mejoras de dirección)

---

## 📊 DIAGRAMA DE FLUJO COMPLETO

```mermaid
graph TB
    A[Dispositivo Doback<br/>ESP32 + IMU ISM330] -->|CSV TXT| B[Archivo ESTABILIDAD]
    
    B -->|19 campos| C[RobustStabilityParser.ts]
    
    C -->|Conversión mg→m/s²<br/>Interpolación 10Hz| D[(PostgreSQL<br/>StabilityMeasurement)]
    
    D -->|ax, ay, az<br/>gx, gy, gz<br/>roll, pitch, yaw| E[EventDetectorWithGPS]
    D -->|si, roll, gy, ay| F[eventDetectorV2]
    
    E -->|calcularDireccionManiobra| G{ax > 0.5?}
    G -->|Sí, positivo| H[turnDirection: derecha]
    G -->|Sí, negativo| I[turnDirection: izquierda]
    G -->|No, ay alto| J[turnDirection: frontal]
    
    E -->|Detectar frenadas/aceleraciones| K{ay < -3.0?}
    K -->|Sí| L[FRENADA_BRUSCA]
    K -->|ay > 3.0| M[ACELERACION_FUERTE]
    
    H --> N[(stability_events<br/>con turnDirection)]
    I --> N
    J --> N
    L --> N
    M --> N
    F --> N
    
    N -->|Backend API| O[/api/sessions/timeline]
    O -->|JSON con dirección| P[OperationalTimelinePlayer]
    
    P -->|turnDirection<br/>lateralAccel| Q[StabilometreHUD]
    Q -->|Renderiza| R[LEDs + Flecha →]
    
    P -->|Eventos con dirección| S[Narrativas]
    S -->|Renderiza| T[Curva a la derecha]
    
    N -->|Backend API| U[/api/hotspots/critical-points]
    U -->|Filtros dirección/tipo| V[BlackSpotsTab]
    V -->|Renderiza| W[Mapa Filtrado]
    
    style E fill:#90EE90
    style F fill:#90EE90
    style N fill:#FFD700
    style Q fill:#87CEEB
    style S fill:#87CEEB
    style V fill:#87CEEB
```

---

## 🔍 DETALLE POR ETAPA

### ETAPA 1: Dispositivo Físico → Archivo TXT

**Firmware Doback** ([código Arduino]()):
```cpp
// Línea 1839-1840: Escribe en SD cada 100ms (10 Hz)
strcpy(texto, "ax; ay; az; gx; gy; gz; roll; pitch; yaw; ...");

// Línea 1848-1900: Calcula dirección para LEDs
if (SI < SIF && ax > 0) {  // DERECHA
  for (int i = 0; i < 10; i++) {
    LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
  }
} else if (SI < SIF && ax < 0) {  // IZQUIERDA
  for (int i = 9; i >= 0; i--) {
    LEDStick.setLEDColor(i, colorled1, colorled2, colorled3);
  }
}
```

**Archivo Generado**:
```
ESTABILIDAD;08/10/2025 04:43:40;DOBACK024;Sesión:1;
ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi; usciclo1; usciclo2; usciclo3; usciclo4; usciclo5; si; accmag; microsds; k3
-58.19; 15.01; 1015.77; 347.81; 1515.76; -1139.25; -3.87; 21.39; 0.00; 127120.00; ...
```

---

### ETAPA 2: Parser Backend → Base de Datos

**RobustStabilityParser.ts**:
```typescript
// Línea 186-217: Conversión y almacenamiento
mediciones.push({
    timestamp,
    ax: valores[0] / 100,  // mg → m/s² (1015.77 → 10.16)
    ay: valores[1] / 100,  // mg → m/s²
    az: valores[2] / 100,  // mg → m/s²
    gx: valores[3],        // °/s (sin conversión)
    gy: valores[4],        // °/s
    gz: valores[5],        // °/s
    roll: valores[6],      // ° (sin conversión)
    // ...
});
```

**Resultado en BD**:
```
id: abc123
session_id: xyz789
timestamp: 2025-10-08 04:43:40.100
ax: 10.16      ← CONVERTIDO
ay: 0.15       ← CONVERTIDO
roll: -3.87    ← SIN CAMBIO
si: 0.97       ← SIN CAMBIO
```

---

### ETAPA 3: Detectores de Eventos → Enriquecimiento

**EventDetectorWithGPS.ts** (líneas 50-80):
```typescript
// Analiza cada muestra
for (const muestra of estabilidadConGPS) {
  // Calcula dirección
  const turnDirection = calcularDireccionManiobra(muestra.ax, muestra.ay);
  // turnDirection = muestra.ax > 0.5 ? 'derecha' : 'izquierda'
  
  // Calcula velocidad angular total
  const angularVelocity = sqrt(gx² + gy² + gz²);
  
  // Detecta eventos específicos
  if (muestra.ay < -3.0) tipos.push('FRENADA_BRUSCA');
  if (muestra.ay > 3.0) tipos.push('ACELERACION_FUERTE');
}
```

**Resultado en BD** (`stability_events`):
```
id: evt001
type: CURVA_VELOCIDAD_EXCESIVA
severity: MODERADA
turnDirection: derecha     ← NUEVO
lateralAccel: 10.16        ← NUEVO
longitudinalAccel: 0.15    ← NUEVO
angularVelocity: 1800.5    ← NUEVO
details: { si: 0.97, ... }
```

---

### ETAPA 4: Backend API → Frontend

**TimelineGeneratorService.ts** (líneas 1008-1036):
```typescript
const stabilityEvents = stabilityEventsRaw.map(e => {
  return {
    id: e.id,
    tipo: e.type,
    severidad: e.severity,
    // ✅ NUEVOS CAMPOS
    turnDirection: e.turnDirection,     // 'derecha'
    lateralAccel: e.lateralAccel,       // 10.16 m/s²
    longitudinalAccel: e.longitudinalAccel, // 0.15 m/s²
    // ...
  };
});
```

**JSON Enviado al Frontend**:
```json
{
  "timeline": [
    {
      "timestamp": "2025-10-08T04:43:40.100Z",
      "stability": {
        "tipo": "CURVA_VELOCIDAD_EXCESIVA",
        "severidad": "MODERADA",
        "turnDirection": "derecha",
        "lateralAccel": 10.16
      }
    }
  ]
}
```

---

### ETAPA 5: Frontend → Visualización

**StabilometreHUD.tsx** (líneas 178-198):
```typescript
<Box sx={{ display: 'flex', flexDirection: 'column' }}>
  {/* Barra de LEDs */}
  <Box sx={{ display: 'flex', gap: 0.2 }}>
    {state.ledsOn.map((on, i) => <LED key={i} on={on} />)}
  </Box>
  
  {/* ✅ NUEVO: Flecha de dirección */}
  {turnDirection === 'derecha' && (
    <Typography>→</Typography>
  )}
</Box>
```

**Narrativas**:
```typescript
// eventDetectorV2.ts línea 280+
function generarDescripcion(tipo, valores, si) {
  const textoDir = turnDirection === 'derecha' ? ' a la derecha' : ' a la izquierda';
  return `Curva${textoDir} a velocidad excesiva: ...`;
}
```

---

## 📈 COMPARATIVA ANTES vs DESPUÉS

| Aspecto | Antes | Después |
|---------|-------|---------|
| **Datos Procesados** | 10/19 campos (52%) | 15/19 campos (78%) |
| **Narrativas** | "Curva peligrosa" | "Curva **a la derecha** peligrosa" |
| **Visualización LED** | Barra genérica | Barra + flecha direccional |
| **Tipos de Eventos** | 6 tipos genéricos | 10+ tipos específicos |
| **Filtros Puntos Negros** | 3 filtros | 5 filtros (+ dirección, + tipo) |
| **Análisis** | Cuantitativo | Cuantitativo + Cualitativo |

---

## 🎯 CAMPOS DEL FIRMWARE: MATRIZ DE USO

| Campo | Firmware | Parser | BD | Detector | Narrativas | UI | % Uso Final |
|-------|:--------:|:------:|:--:|:--------:|:----------:|:--:|:-----------:|
| `ax` | ✅ | ✅ | ✅ | ✅ Dirección | ✅ Sí | ✅ Flecha | **90%** ⬆️ |
| `ay` | ✅ | ✅ | ✅ | ✅ Frenadas | ✅ Sí | ✅ Filtros | **95%** ⬆️ |
| `az` | ✅ | ✅ | ✅ | ⚠️ Básico | ❌ No | ❌ No | **30%** |
| `gx` | ✅ | ✅ | ✅ | ✅ Deriva | ⚠️ Básico | ❌ No | **70%** |
| `gy` | ✅ | ✅ | ✅ | ✅ Maniobras | ✅ Sí | ❌ No | **85%** ⬆️ |
| `gz` | ✅ | ✅ | ✅ | ✅ Zona inestable | ⚠️ Básico | ❌ No | **70%** |
| `roll` | ✅ | ✅ | ✅ | ✅ Completo | ✅ Sí | ✅ LEDs | **100%** |
| `pitch` | ✅ | ✅ | ✅ | ⚠️ Básico | ❌ No | ❌ No | **40%** |
| `yaw` | ✅ | ✅ | ✅ | ⚠️ Básico | ❌ No | ❌ No | **30%** |
| `si` | ✅ | ✅ | ✅ | ✅ Completo | ✅ Sí | ✅ HUD | **100%** |
| `accmag` | ✅ | ✅ | ✅ | ✅ Completo | ⚠️ Básico | ✅ Export | **85%** ⬆️ |

**Promedio ANTES**: 52%  
**Promedio AHORA**: 78% (+26%)

---

## 🔮 FUTURO: Aprovechar Campos Restantes

### `az` (Aceleración Vertical) - Potencial Alto

**Oportunidad**:
```typescript
// Detectar baches y badenes
if (Math.abs(az - 9.81) > 3.0) {
  evento = 'IMPACTO_VERTICAL';
  severidad = az > 13.0 ? 'BACHE_SEVERO' : 'BACHE_MODERADO';
}
```

**Visualización**: Mapa de calidad de ruta con heatmap de impactos.

---

### `pitch` y `yaw` (Orientación 3D) - Potencial Medio

**Oportunidad**:
```typescript
// Detectar pendientes pronunciadas
if (Math.abs(pitch) > 15) {
  evento = 'PENDIENTE_PRONUNCIADA';
  tipo = pitch > 0 ? 'SUBIDA' : 'BAJADA';
}
```

**Visualización**: Modelo 3D del vehículo con orientación en tiempo real.

---

### `timeantwifi`, `microsds`, `usciclo1-5` - Diagnóstico

**Oportunidad**:
```typescript
// Salud del dispositivo
if (timeantwifi > 300000) {
  warning = 'LATENCIA_SENSORES_ALTA';
}
if (microsds > 50000) {
  warning = 'SD_LENTA';
}
```

**Visualización**: Badge de salud en detalles de sesión.

---

## 📖 REFERENCIAS

1. **Código del Firmware**: Análisis del código Arduino (sur18)
2. **Parser Backend**: [`backend/src/services/parsers/RobustStabilityParser.ts`](backend/src/services/parsers/RobustStabilityParser.ts)
3. **Modelo de Datos**: [`prisma/schema.prisma`](prisma/schema.prisma) - Tabla `StabilityMeasurement`
4. **Detector de Eventos**: [`backend/src/services/EventDetectorWithGPS.ts`](backend/src/services/EventDetectorWithGPS.ts)

---

**Autor**: Documentación Técnica DobackSoft  
**Última Actualización**: 13/01/2026
