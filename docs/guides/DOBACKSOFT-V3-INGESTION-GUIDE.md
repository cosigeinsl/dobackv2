# DOBACKSOFT V3 — GUÍA COMPLETA DE INGESTA

> **Versión:** 1.0  
> **Fecha:** 2026-03-22  
> **Repositorio:** `~/repos/dobackv2`

---

## RESUMEN EJECUTIVO

| Tipo | Parser | Delimiter | Campos | Frecuencia |
|------|--------|-----------|--------|------------|
| **GPS** | `RobustGPSParser.ts` | `,` (antiguo) / `;` (nuevo) | 10 | Variable (GPS) |
| **ESTABILIDAD** | `RobustStabilityParser.ts` | `;` | 19 | ~10 Hz (100ms/muestra) |
| **ROTATIVO** | `RobustRotativoParser.ts` | `;` | 2 | Cada cambio de estado |
| **CAN** | No procesado actualmente | - | - | - |

---

## A. FLUJO COMPLETO DE INGESTA

### Diagrama de Arquitectura

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           DOBACKSOFT V3 - INGESTIÓN                         │
└─────────────────────────────────────────────────────────────────────────────┘

  ┌──────────────┐    ┌──────────────────┐    ┌─────────────────────────┐
  │   ARCHIVO    │    │  DETECCIÓN DE   │    │    PARSER ESPECÍFICO     │
  │   CRUDO      │───▶│     FORMATO     │───▶│                         │
  │  (.txt/.csv) │    │                  │    │  ┌─────────────────────┐ │
  └──────────────┘    │  • GPS; = GPS   │    │  │ RobustGPSParser    │ │
                       │  • ESTABILIDAD  │    │  │ RobustStabilityParser│ │
                       │  • ROTATIVO     │    │  │ RobustRotativoParser│ │
                       │  • CAN; = CAN   │    │  └─────────────────────┘ │
                       └──────────────────┘    └───────────┬─────────────┘
                                                           │
                                                           ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                         PROCESAMIENTO                                        │
│                                                                              │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────┐  ┌──────────────┐   │
│  │ VALIDACIÓN   │  │ CORRECCIÓN   │  │INTERPOLACIÓN│  │ DESCARTE     │   │
│  │             │  │ AUTOMÁTICA   │  │  TIMESTAMPS │  │              │   │
│  │• Coordenadas│  │• Timestamps   │  │             │  │• Saltos GPS  │   │
│  │• Timestamps │  │• Años        │  │• 10 Hz      │  │• Coords (0,0)│   │
│  │• Rangos    │  │• Signos      │  │  exactos    │  │• Fuera zona  │   │
│  └─────────────┘  └──────────────┘  └─────────────┘  └──────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                                           │
                                                           ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                          PERSISTENCIA                                        │
│                                                                              │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────┐  ┌──────────────┐   │
│  │  SESSION    │  │ GPS_MEASURE- │  │STABILITY_   │  │ ROTATIVO_    │   │
│  │  (Prisma)   │  │  MENT        │  │MEASUREMENT  │  │MEASUREMENT   │   │
│  └─────────────┘  └──────────────┘  └─────────────┘  └──────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
                                                           │
                                                           ▼
┌─────────────────────────────────────────────────────────────────────────────┐
│                        POST-PROCESAMIENTO                                    │
│                                                                              │
│  ┌─────────────┐  ┌──────────────┐  ┌─────────────┐  ┌──────────────┐   │
│  │ SEGMENTACIÓN│  │EVENTOS ESTAB.│  │  KPIs      │  │  VIOLACIONES │   │
│  │             │  │              │  │             │  │  VELOCIDAD   │   │
│  │• City       │  │• SI < 0.50   │  │• Kilómetros │  │              │   │
│  │• Highway    │  │• SIF < 0.17  │  │• Tiempo     │  │• vs OSM      │   │
│  │• Road       │  │• Severidades  │  │• Estabilidad│  │• Valhalla    │   │
│  └─────────────┘  └──────────────┘  └─────────────┘  └──────────────┘   │
└─────────────────────────────────────────────────────────────────────────────┘
```

### Paso a Paso Detallado

```
1. UPLOAD
   POST /api/upload/sessions
   └─ Multer valida tamaño/tipo
   └─ Archivo guardado temporalmente

2. DETECCIÓN FORMATO
   └─ Leer primera línea
   └─ GPS; / ESTABILIDAD; / ROTATIVO; / CAN;
   └─ Seleccionar parser correspondiente

3. PARSING
   └─ Parser valida estructura
   └─ Extrae metadata (fecha, vehículo)
   └─ Convierte valores RAW → normalizados
   └─ Reporta problemas por línea

4. NORMALIZACIÓN
   └─ GPS: mg → m/s² (÷100)
   └─ Estabilidad: 100x values → normalizado
   └─ Timestamps: Hora Raspberry (Europe/Madrid)

5. VALIDACIÓN
   └─ GPS: España (36-44°N, -10-5°E)
   └─ Estabilidad: accmag 980-1030 mg
   └─ Descartar: coords (0,0), saltos >1km

6. PERSISTENCIA
   └─ Crear Session en Prisma
   └─ Bulk insert Measurements
   └─ Bulk insert FileState

7. POST-PROCESAMIENTO (async via BullMQ)
   └─ Calcular KPIs
   └─ Detectar eventos estabilidad
   └─ Calcular violaciones velocidad
   └─ Regenerar vistas/materializadas
```

---

## B. DICCIONARIO DE ARCHIVOS Y CABECERAS

### GPS

**Parser:** `RobustGPSParser.ts`  
**Ubicación:** `backend/src/services/parsers/RobustGPSParser.ts`

#### Formato Antiguo (delimiter: `,`)

```
Línea 0: GPS;DD/MM/YYYY HH:MM:SS;VEHICULO;X;Y
Líneas 1+: Hora Raspberry-HH:MM:SS,Fecha, Hora GPS-HH:MM:SS,Latitud,Longitud,Altitud,HDOP,Fix,NumSats,Velocidad(km/h)
```

#### Formato Nuevo (delimiter: `;`)

```
Línea 0: (vacía)
Líneas 1+: Timestamp;FechaGPS;HoraGPS;Latitud;Longitud;Altitud;HDOP;Fix;NumSats;Velocidad(km/h)
```

#### Campos GPS

| Posición | Campo Interno | Tipo | Unidad | Obligatorio | Descripción | Transformación |
|----------|--------------|------|--------|--------------|-------------|----------------|
| 0 | `timestamp` | Date | - | Sí | Timestamp de medición | Parsear DD/MM/YYYY HH:MM:SS |
| 1 | `latitude` | float | grados | Sí | Latitud | Validar rango [-90, 90] |
| 2 | `longitude` | float | grados | Sí | Longitud | Validar rango [-180, 180], agregar `-` si falta |
| 3 | `altitude` | float | m | No | Altitud | Parsear float, default 0 |
| 4 | `hdop` | float | - | No | HDOP (precisión) | Parsear, default 99.9 |
| 5 | `fix` | string | - | No | Fix type | String |
| 6 | `satellites` | int | - | No | Satélites | Parsear int, default 0 |
| 7 | `speed` | float | km/h | No | Velocidad | Parsear float, default 0, filtrar >200 |

#### Validaciones GPS

| Validación | Condición | Acción |
|------------|-----------|--------|
| Coordenadas inválidas | lat/lon = NaN | Descartar |
| Coordenadas cero | lat=0 && lon=0 | Descartar |
| Rango global | lat > 90 \|\| lat < -90 | Descartar |
| Rango global | lon > 180 \|\| lon < -180 | Descartar |
| Rango España | lat < 36 \|\| lat > 44 | Descartar (datos corruptos) |
| Rango España | lon < -10 \|\| lon > 5 | Descartar (datos corruptos) |
| Velocidad imposible | speed > 200 km/h | Descartar (inicialización GPS) |
| Salto GPS | distancia > 1km en <1s | Descartar |
| Salto imposible | distancia > velocidad_max × tiempo | Descartar |

#### Alias y Variantes

| Alias | Uso | Notas |
|-------|-----|-------|
| `Hora Raspberry` | Formato antiguo | Diferencia de `Hora GPS` |
| `Hora GPS` | Formato antiguo | UTC, no confundir con Raspberry |
| `HDOP` | Horizontal Dilution of Precision | <1.0 = excelente, >5 = malo |
| `Fix` | Tipo de fix GPS | String (0, 1, 2, etc.) |

#### Ejemplo Real

```csv
GPS;05/03/2025 09:28:46AM;DOBACK003;5;1
05/03/2025,09:28:53AM,37.9078748,-4.7296792,175.87,0.0,3,9
05/03/2025,09:28:53AM,37.9078678,-4.7296784,176.77,0.3,3,9
```

---

### ESTABILIDAD

**Parser:** `RobustStabilidadParser.ts`  
**Ubicación:** `backend/src/services/parsers/RobustStabilityParser.ts`

#### Formato

```
Línea 0: ESTABILIDAD;DD/MM/YYYY HH:MM:SS;VEHICULO;X;Y
Línea 1: ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi; usciclo1; usciclo2; usciclo3; usciclo4; usciclo5; si; accmag; microsds; k3
Líneas 2+: HH:MM:SS (marcador) o datos (10/segundo)
```

#### Campos Estabilidad

| Posición | Campo Interno | Tipo | Unidad | Obligatorio | Descripción | Transformación |
|----------|--------------|------|--------|--------------|-------------|----------------|
| 0 | `ax` | float | m/s² | Sí | Aceleración X (lateral) | ÷ 100 (mg → m/s²) |
| 1 | `ay` | float | m/s² | Sí | Aceleración Y (longitudinal) | ÷ 100 (mg → m/s²) |
| 2 | `az` | float | m/s² | Sí | Aceleración Z (vertical) | ÷ 100 (mg → m/s²) |
| 3 | `gx` | float | °/s | Sí | Velocidad angular X (roll rate) | Sin transformar |
| 4 | `gy` | float | °/s | Sí | Velocidad angular Y (pitch rate) | Sin transformar |
| 5 | `gz` | float | °/s | Sí | Velocidad angular Z (yaw rate) | Sin transformar |
| 6 | `roll` | float | ° | Sí | Ángulo de balanceo | Sin transformar |
| 7 | `pitch` | float | ° | Sí | Ángulo de inclinación | Sin transformar |
| 8 | `yaw` | float | ° | Sí | Rumbo/heading | Sin transformar |
| 9 | `timeantwifi` | int | - | Sí | Tiempo desde último WiFi | Sin transformar |
| 10 | `usciclo1-5` | int | - | Sí | Ciclos ultrasónicos | Sin transformar |
| 15 | `si` | float | 0-1 | Sí | Stability Index | Normalizar: si>1 → ÷100 |
| 16 | `accmag` | float | m/s² | Sí | Magnitud aceleración | ÷ 100 (mg → m/s²) |
| 17 | `microsds` | int | - | Sí | MicroSD status | Sin transformar |
| 18 | `k3` | float | - | Sí | Factor k3 | Sin transformar |

#### Significado Físico

| Campo | Significado | Rango Típico | Notas |
|-------|-------------|--------------|-------|
| `ax` | Aceleración lateral (G) | -0.5 a +0.5 g | Positivo = giro izquierda |
| `ay` | Aceleración longitudinal (G) | -0.3 a +0.3 g | Positivo = aceleración |
| `az` | Aceleración vertical (G) | ~1.0 g (reposo) | 9.81 m/s² ≈ gravedad |
| `roll` | Balanceo | -45° a +45° | Rotación eje X |
| `pitch` | Inclinación | -30° a +30° | Rotación eje Y |
| `yaw` | Rumbo | 0° a 360° | Dirección cardinal |
| `si` | Stability Index | 0-1 | 1 = estable, 0 = vuelco |
| `accmag` | Magnitud aceleración | 0.98-1.03 g | Verificación gravedad |

#### Validaciones Estabilidad

| Validación | Condición | Acción |
|------------|-----------|--------|
| Campos incompletos | < 19 campos | Descartar línea |
| Valores no numéricos | any isNaN | Descartar línea |
| accmag fuera rango | < 980 \|\| > 1030 mg | Reportar warning |
| Escala incorrecta | az promedio >> 9.81 | Reportar posible error escala |
| Timestamps implícitos | Sin marcador HH:MM:SS | Usar interpolación 100ms |

#### Timestamps Implícitos

El archivo NO incluye timestamp por línea. El timestamp se calcula:

```
timestamp = marcador_tiempo + (número_línea × 100ms)
```

Cada ~10 líneas hay un marcador `HH:MM:SS` que resetea el contador.

#### Ejemplo Real

```txt
ESTABILIDAD;05/03/2025 09:28:37AM;DOBACK002;53;0;
ax; ay; az; gx; gy; gz; roll; pitch; yaw; timeantwifi; usciclo1; usciclo2; usciclo3;usciclo4; usciclo5; si; accmag; microsds
  2.44;  70.39; 1003.33; 6666.10; 10282.47; 935.81;   1.00;   4.73;   0.00; 35059242.00; 28383.00; 11525.00; 19998.00; 20001.00; 19998.00;   0.97; 1005.80;   0.00;
 -7.56;  77.35; 1025.17; 466.73; 793.10; -79.19;   1.99;   5.42;  -0.06; 35159124.00; 20001.00; 19998.00; 20001.00; 19998.00; 20001.00;   0.92; 1028.11;   0.00;
```

---

### ROTATIVO

**Parser:** `RobustRotativoParser.ts`  
**Ubicación:** `backend/src/services/parsers/RobustRotativoParser.ts`

#### Formato

```
Línea 0: ROTATIVO;DD/MM/YYYY-HH:MM:SS;VEHICULO;Sesión:N
Línea 1: Timestamp;Estado o Fecha-Hora;Estado
Líneas 2+: DD/MM/YYYY-HH:MM:SS;Estado
```

#### Campos Rotativo

| Posición | Campo Interno | Tipo | Unidad | Obligatorio | Descripción |
|----------|--------------|------|--------|--------------|-------------|
| 0 | `timestamp` | Date | - | Sí | Timestamp del cambio |
| 1 | `state` | string | - | Sí | 0=OFF, 1=ON |
| 2 | `key` | int | - | No | Clave operacional |

#### Claves Operacionales

| Valor | Significado |
|-------|-------------|
| 0 | Taller |
| 1 | Parque |
| 2 | Emergencia |
| 3 | Incendio |
| 5 | Regreso |

#### Validaciones Rotativo

| Validación | Condición | Acción |
|------------|-----------|--------|
| Estado inválido | state ≠ '0' && state ≠ '1' | Descartar línea |
| Timestamp inválido | No parseable | Descartar línea |
| Clave inválida | key ∉ {0,1,2,3,5} | Ignorar (no descartar) |

#### Ejemplo Real

```csv
ROTATIVO;05/03/2025-09:28:46AM;DOBACK003;Sesión:1
Fecha-Hora;Estado;Clave
05/03/2025-09:28:46;0;0
05/03/2025-09:30:15;1;1
05/03/2025-11:45:00;0;5
```

---

### CAN (NO PROCESADO)

El archivo CAN actualmente **NO se procesa** en DobackSoft V3.

Formato detectado (raw):

```
# Fecha de decodificación: YYYY-MM-DD HH:MM:SS
# Protocolo: OBD2

CAN;DD/MM/YYYY HH:MM:SS;VEHICULO;X;Y
Timestamp,length,response,service,ParameterID_Service01,S1_PID_0C_EngineRPM,S1_PID_0D_VehicleSpeed,S1_PID_03_FuelSystemStatus
```

---

## C. CATÁLOGO DE FÓRMULAS

### Geométricas

#### Haversine (Distancia entre puntos GPS)

```typescript
// Archivo: backend/src/utils/sifCalculator.ts (también en kpiCalculator.ts)
function haversineDistance(lat1, lon1, lat2, lon2): number {
    const R = 6371000; // Radio Tierra en metros
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    
    const a = Math.sin(dLat/2)² + 
              Math.cos(lat1*π/180) * Math.cos(lat2*π/180) * 
              Math.sin(dLon/2)²;
    
    const c = 2 * atan2(√a, √(1-a));
    return R * c; // metros
}
```

| Variable | Descripción | Unidad |
|----------|-------------|--------|
| `lat1, lat2` | Latitudes | grados |
| `lon1, lon2` | Longitudes | grados |
| `R` | Radio Tierra | 6,371,000 m |
| **Resultado** | Distancia | metros |

**Supuestos:**
- Tierra como esfera perfecta
- Suficiente para distancias < 100km
- Error típico < 0.5%

---

#### Distancia Acumulada (KPIs)

```typescript
distancia_total = Σ haversineDistance(punto[i-1], punto[i])
```

| Aspecto | Detalle |
|---------|---------|
| Deduplicación | Eliminar puntos GPS duplicados por sessionId+timestamp |
| Filtrado saltos | Descartar si distancia > 100m && velocidad > 200 km/h |
| Interpolación | Para gaps < 30s con velocidad promedio conocida |

---

#### SIF (Índice de Estabilidad Frontal)

```typescript
// Archivo: backend/src/utils/sifCalculator.ts

// Parámetros vehículo (físicos):
k1 = 1.15      // Factor de peso para inclinación frontal
k4 = 1.1       // Distancia entre ejes frontales (m)
h  = 1.3       // Altura centro de gravedad (m)

// Cálculo:
phi1F      = |atan(ay / az)|           // Ángulo frontal actual (rad)
phi1critF  = atan((k4 / 2) / h)        // Ángulo crítico frontal (rad)

SIF = 1 - k1 * (phi1F / phi1critF)

// Clamp:
SIF = max(0, min(1, SIF))
```

| Variable | Descripción | Unidad |
|----------|-------------|--------|
| `ay` | Aceleración longitudinal | m/s² |
| `az` | Aceleración vertical | m/s² |
| `phi1F` | Ángulo de inclinación actual | radianes |
| `phi1critF` | Ángulo crítico de vuelco | radianes |
| **SIF** | Índice (1=estable, 0=vuelco) | 0-1 |

**Thresholds:**

| SIF | Interpretación |
|-----|---------------|
| SIF >= 0.83 | Estable |
| SIF < 0.17 | Riesgo crítico de vuelco |

---

#### SI (Stability Index) - RAW

```typescript
// Normalización de SI desde archivo RAW:
si_normalizado = (si_raw > 1) ? si_raw / 100 : max(0, min(1, si_raw))
```

| SI Raw | SI Normalizado | Interpretación |
|--------|----------------|----------------|
| 97 | 0.97 | 97% estable |
| 0.97 | 0.97 | Ya normalizado |
| 150 | 1.0 | Clamp a 1.0 |

---

### KPI Calculations

#### Kilómetros Recorridos

```typescript
async function calcularKilometrosRecorridos(sessionIds): Promise<{
    km_total: number,
    km_con_gps: number,
    km_estimados: number,
    puntos_gps_validos: number,
    porcentaje_cobertura: number,
    gps_quality_alert?: string
}>
```

| Métrica | Cálculo |
|---------|---------|
| `km_con_gps` | Σ haversine entre puntos válidos |
| `km_estimados` | velocidad_promedio × tiempo_gap (si gap > 30s) |
| `km_total` | km_con_gps + km_estimados |

**Validaciones:**
- Filtrar GPS fuera de Madrid (40.15-40.80°N, -4.10 a -3.30°E)
- Filtrar velocidades > 200 km/h
- Filtrar saltos > 100m con velocidad imposible

---

#### Tiempo Rotativo

```typescript
async function calcularTiempoRotativo(sessionIds): Promise<{
    tiempo_minutos: number,
    tiempo_horas: number,
    muestras_on: number,
    muestras_off: number,
    porcentaje_on: number
}>
```

| Métrica | Cálculo |
|---------|---------|
| `muestras_on` | Count where state === '1' \|\| state === '2' |
| `muestras_off` | Count where state === '0' |
| `tiempo_minutos` | muestras_on × 15 segundos / 60 |
| `porcentaje_on` | (muestras_on / total) × 100 |

**Nota:** Cada muestra de rotativo = 15 segundos.

---

#### Índice de Estabilidad (KPIs sesión)

```typescript
async function calcularIndiceEstabilidad(sessionIds): Promise<{
    indice_promedio: number,
    calificacion: string,
    estrellas: string,
    total_muestras: number
}>
```

| Promedio SI | Calificación | Estrellas |
|-------------|--------------|-----------|
| SI >= 0.90 | EXCELENTE | ⭐⭐⭐ |
| SI >= 0.88 | BUENA | ⭐⭐ |
| SI >= 0.85 | ACEPTABLE | ⭐ |
| SI < 0.85 | MEJORABLE | - |

---

### Detección de Eventos

#### Eventos de Estabilidad

```typescript
// En EventDetectorWithGPS.ts
interface StabilityEvent {
    severity: 'GRAVE' | 'MODERADA' | 'LEVE';
    si: number;
    minSIF?: number;
    duration?: number;
    samples?: number;
}
```

| Threshold SI | Severidad | Condición |
|-------------|-----------|-----------|
| SI < 0.20 | GRAVE | Episodio crítico |
| 0.20 <= SI < 0.35 | MODERADA | Episodio peligroso |
| 0.35 <= SI < 0.50 | LEVE | Episodio notable |

**Filtro adicional:**
- MinSamples: Descartar episodios con < 3 muestras

---

## D. MAPA DE PERSISTENCIA

### Modelos Prisma

```prisma
// Schema: prisma/schema.prisma

model Session {
    id              String   @id @default(uuid())
    organizationId  String
    vehicleId       String
    startTime       DateTime
    endTime         DateTime?
    
    // Relaciones
    gpsMeasurements      GpsMeasurement[]
    stabilityMeasurements StabilityMeasurement[]
    rotativoMeasurements RotativoMeasurement[]
    stabilityEvents       StabilityEvent[]
    
    // KPIs calculados
    totalKilometers    Float?
    totalDuration      Int?      // segundos
    stabilityIndex     Float?
}

model GpsMeasurement {
    id          String   @id @default(uuid())
    sessionId   String
    timestamp   DateTime
    latitude    Float
    longitude   Float
    altitude    Float?
    speed       Float?    // km/h
    hdop        Float?
    satellites  Int?
    confidence  Float?    // 0-1
    
    session     Session @relation(fields: [sessionId], references: [id])
}

model StabilityMeasurement {
    id          String   @id @default(uuid())
    sessionId   String
    timestamp   DateTime
    ax          Float    // m/s²
    ay          Float    // m/s²
    az          Float    // m/s²
    gx          Float    // °/s
    gy          Float    // °/s
    gz          Float    // °/s
    roll        Float    // °
    pitch       Float    // °
    yaw         Float    // °
    si          Float    // 0-1
    accmag      Float    // m/s²
    sif         Float?   // Índice Estabilidad Frontal
    
    session     Session @relation(fields: [sessionId], references: [id])
}

model RotativoMeasurement {
    id          String   @id @default(uuid())
    sessionId   String
    timestamp   DateTime
    state       String   // '0' o '1'
    key         Int?     // Clave operacional
    
    session     Session @relation(fields: [sessionId], references: [id])
}

model StabilityEvent {
    id          String   @id @default(uuid())
    sessionId   String
    startTime   DateTime
    endTime     DateTime
    severity    String   // 'GRAVE' | 'MODERADA' | 'LEVE'
    siMin       Float
    siAvg       Float?
    sifMin      Float?
    samples     Int
    
    session     Session @relation(fields: [sessionId], references: [id])
}
```

### Flujo de Persistencia

```
1. Session.create()
   └─ Genera sessionId UUID

2. gpsMeasurement.createMany({ data: [...] })
   └─ Bulk insert para performance

3. stabilityMeasurement.createMany({ data: [...] })
   └─ Bulk insert, normalizado

4. rotativoMeasurement.createMany({ data: [...] })
   └─ Bulk insert

5. Session.update({ where: {id}, data: { KPIs } })
   └─ Actualizar KPIs calculados
```

---

## E. RIESGOS E INCOHERENCIAS

### ⚠️ Problemas Detectados

#### 1. CAN No Procesado

| Aspecto | Detalle |
|---------|---------|
| **Estado** | Parser existe pero NO se persiste |
| **Impacto** | Datos OBD2 no disponibles en UI |
| **Riesgo** | Loss de funcionalidad esperada |
| **Recomendación** | Implementar parsing y persistencia CAN |

#### 2. Timestamps Hora Raspberry vs GPS

| Aspecto | Detalle |
|---------|---------|
| **Problema** | Dos fuentes de tiempo diferentes |
| **Riesgo** | Desincronización entre GPS y Estabilidad |
| **Solución actual** | Usar Hora Raspberry (Europe/Madrid) |
| **Recomendación** | Documentar claramente qué timestamp usa cada sensor |

#### 3. Validadores Hardcodeados

| Aspecto | Detalle |
|---------|---------|
| **Ubicación** | Parsers tienen validaciones inline |
| **Riesgo** | Difícil de mantener/modificar |
| **Ejemplo** | Rango España hardcodeado (36-44°N) |
| **Recomendación** | Mover a config centralizada |

#### 4. Interpolación Implícita

| Aspecto | Detalle |
|---------|---------|
| **Problema** | Estabilidad asume 10 Hz sin marcadores explícitos |
| **Riesgo** | Desincronización si frequency drift |
| **Solución** | Marcadores HH:MM:SS cada ~10 líneas |
| **Recomendación** | Verificar consistencia con hardware real |

#### 5. Duplicación de Haversine

| Aspecto | Detalle |
|---------|---------|
| **Ubicación** | `sifCalculator.ts` + `kpiCalculator.ts` |
| **Riesgo** | Mantenimiento doble |
| **Recomendación** | Unificar en utility compartida |

#### 6. SI Normalization Inconsistente

| Aspecto | Detalle |
|---------|---------|
| **Problema** | Algunos archivos tienen SI 0-1, otros 0-100 |
| **Detección** | `if (si > 1) si = si / 100` |
| **Riesgo** | Falsos positivos/negativos en eventos |
| **Recomendación** | Estandarizar en parser |

#### 7. Rangos Geográficos Hardcodeados

| Validación | Valor | Archivo |
|------------|-------|---------|
| Latitud España | 36-44°N | RobustGPSParser.ts |
| Longitud España | -10 a 5°E | RobustGPSParser.ts |
| Madrid (KPIs) | 40.15-40.80°N, -4.10 a -3.30°E | kpiCalculator.ts |

**Riesgo:** Si expands a otras regiones, rompe.

---

### ✅ Prácticas Correctas

1. **Streaming para archivos grandes**
   - Parser streaming para >10MB (estabilidad)
   - Evita stack overflow

2. **Graceful degradation**
   - Sin Redis: funciona sin cache
   - Sin GPS: retorna alert 'SIN_GPS'

3. **Validaciones estrictas**
   - Filtra coordenadas corruptas
   - Detecta saltos GPS imposibles

4. **Confianza de medición**
   - PLASMA: GPS confidence calculation
   - PLASMA: Stability confidence calculation

---

## F. PRÓXIMOS PASOS

### Para Implementar RAG/Vectorización

Antes de agregar pgvector, se recomienda:

1. **Documentar schema actual** (✓ este documento)
2. **Limpiar duplicaciones** de fórmulas
3. **Centralizar config** de validaciones
4. **Implementar CAN** si es requisito
5. **Evaluar embeddings** para patrones GPS/Estabilidad

### Para Búsqueda por Similitud

Una vez estabilizado el pipeline:

```sql
-- Ejemplo: Vectorización de patrones GPS por sesión
ALTER TABLE "Session" ADD COLUMN embedding vector(128);

-- Crear índice HNSW
CREATE INDEX ON "Session" USING hnsw (embedding vector_cosine_ops);
```

---

## G. ARCHIVOS CLAVE

| Archivo | Propósito |
|---------|-----------|
| `backend/src/services/parsers/RobustGPSParser.ts` | Parser GPS |
| `backend/src/services/parsers/RobustStabilityParser.ts` | Parser Estabilidad |
| `backend/src/services/parsers/RobustRotativoParser.ts` | Parser Rotativo |
| `backend/src/utils/sifCalculator.ts` | Cálculo SIF |
| `backend/src/services/kpiCalculator.ts` | Cálculo KPIs |
| `backend/src/routes/ingestion.ts` | API de ingesta |
| `backend/src/services/upload/UnifiedFileProcessorV2.ts` | Processor principal |
| `backend/src/services/EventDetectorWithGPS.ts` | Detección eventos |
| `prisma/schema.prisma` | Modelos de datos |

---

## H. FUENTES DE DATOS REALES

Archivos de ejemplo en:
```
~/repos/dobackv2/data/imports/
├── 0005_GPS_DOBACK003_05-03-2025.csv
├── 0005_ESTABILIDAD_DOBACK003_05-03-2025.txt
└── 0005_CAN_DOBACK003_05-03-2025.csv
```
