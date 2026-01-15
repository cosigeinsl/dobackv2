# 🔄 ANÁLISIS COMPLETO DEL FLUJO DOBACKSOFT

**Fecha:** 2026-01-13  
**Objetivo:** Documentar el flujo completo desde subida de archivos hasta visualización en frontend

---

## 📋 ÍNDICE

1. [Flujo de Subida de Archivos](#1-flujo-de-subida-de-archivos)
2. [Procesamiento y Almacenamiento](#2-procesamiento-y-almacenamiento)
3. [Panel de Control (KPIs)](#3-panel-de-control-kpis)
4. [Puntos Negros (Hotspots)](#4-puntos-negros-hotspots)
5. [Análisis de Velocidad](#5-análisis-de-velocidad)
6. [Visor Operativo](#6-visor-operativo)
7. [Diagramas de Flujo](#7-diagramas-de-flujo)

---

## 1. FLUJO DE SUBIDA DE ARCHIVOS

### 1.1 Frontend - Componente de Subida

**Archivo:** `frontend/src/components/FileUploadManager.tsx`

#### Proceso:

```
1. Usuario selecciona archivos (drag & drop o selector)
   ↓
2. Validación de tipos de archivo:
   - ESTABILIDAD_DOBACK###_YYYYMMDD.txt
   - GPS_DOBACK###_YYYYMMDD.txt
   - ROTATIVO_DOBACK###_YYYYMMDD.txt
   - CAN_DOBACK###_YYYYMMDD.txt
   ↓
3. Preparación de FormData:
   - Archivos como multipart/form-data
   - Headers: Authorization (JWT), organizationId
   ↓
4. POST /api/upload-unified/unified
```

#### Código Clave:

```typescript
// Línea ~300-400: Manejo de subida
const formData = new FormData();
selectedFiles.forEach(file => {
    formData.append('files', file);
});

const response = await apiService.post('/api/upload-unified/unified', formData, {
    headers: {
        'Content-Type': 'multipart/form-data',
        'organizationId': user.organizationId
    }
});
```

### 1.2 Backend - Endpoint de Recepción

**Archivo:** `backend/src/routes/upload-unified.ts`

#### Proceso:

```
1. Middleware de autenticación (requireAuth, extractOrganizationId)
   ↓
2. Multer recibe archivos en memoria (límite 100MB por archivo)
   ↓
3. Validación de formato de nombre de archivo:
   - Regex: /^(ESTABILIDAD|GPS|ROTATIVO|CAN)_DOBACK\d{3}_(\d{8}(_\d+)?|RealTime)\.txt$/i
   ↓
4. Conversión a formato interno:
   - { nombre: string, buffer: Buffer }
   ↓
5. Llamada a UnifiedFileProcessorV2.procesarArchivos()
```

#### Código Clave:

```typescript
// Línea 53-91: Endpoint principal
router.post('/unified', upload.array('files', 20), async (req, res) => {
    const files = req.files as Express.Multer.File[];
    const organizationId = (req as any).organizationId;
    const userId = (req as any).user?.id;

    const archivos = files.map(f => ({
        nombre: f.originalname,
        buffer: f.buffer
    }));

    const resultado = await unifiedFileProcessor.procesarArchivos(
        archivos,
        organizationId,
        userId
    );
});
```

### 1.3 Backend - Procesador Unificado

**Archivo:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### Flujo Completo:

```
PASO 1: Validación de Foreign Keys
├── Verificar userId existe
├── Verificar organizationId existe
└── Verificar vehículos existen

PASO 2: Agrupación de Archivos
├── Extraer vehículo del nombre (DOBACK###)
├── Extraer fecha del nombre (YYYYMMDD)
└── Agrupar por (vehículo, fecha)

PASO 3: Detección de Sesiones (por archivo)
├── SessionDetectorV2.detectSessions()
│   ├── GPS: Detecta gaps > 5 minutos = nueva sesión
│   ├── Estabilidad: Detecta gaps > 5 minutos = nueva sesión
│   └── Rotativo: Detecta gaps > 5 minutos = nueva sesión
└── Resultado: 1-62 sesiones por archivo

PASO 4: Parsing de Archivos
├── parseGPSRobust() → GpsMeasurement[]
│   ├── Valida coordenadas (lat: -90 a 90, lon: -180 a 180)
│   ├── Valida velocidad (0-200 km/h)
│   └── Interpola GPS si hay gaps
├── parseEstabilidadRobust() → StabilityMeasurement[]
│   ├── Normaliza SI a [0, 1]
│   └── Valida aceleraciones
├── parseRotativoRobust() → RotativoMeasurement[]
│   └── Parsea estados: 0, 1, 2
└── parseCANRobust() → CanMeasurement[] (si existe)

PASO 5: Correlación Temporal
├── TemporalCorrelator.correlate()
│   ├── GPS es "ancla" (obligatorio)
│   ├── Correla por ventana ±5 minutos
│   └── Agrupa mediciones por timestamp
└── Resultado: CorrelatedSession[]

PASO 6: Validación de Sesiones
├── SessionValidator.validate()
│   ├── Duración mínima: 30 segundos
│   ├── GPS válido: >30% de puntos con coordenadas
│   └── Al menos 1 medición de cada tipo
└── Resultado: Sesiones válidas

PASO 7: Persistencia en BD
├── Crear Session en tabla Session
├── Insertar GpsMeasurement (lotes de 5000)
├── Insertar StabilityMeasurement (lotes de 5000)
├── Insertar RotativoMeasurement (lotes de 5000)
└── Insertar CanMeasurement (lotes de 5000)
```

#### Código Clave:

```typescript
// Línea 103-200: Método principal
async procesarArchivos(
    archivos: ArchivoSubida[],
    organizationId: string,
    userId: string,
    customConfig?: any
): Promise<ProcessingResult> {
    // 1. Validar Foreign Keys
    const validation = await ForeignKeyValidator.validateAll(userId, organizationId);
    
    // 2. Agrupar archivos
    let grupos = this.agruparArchivos(archivos);
    
    // 3. Procesar cada grupo
    for (const grupo of grupos) {
        const resultado = await this.procesarGrupo(
            grupo,
            organizationId,
            userId,
            config
        );
    }
}
```

### 1.4 Post-Procesamiento Automático

**Archivo:** `backend/src/services/upload/UploadPostProcessor.ts`

#### Proceso Automático (después de guardar sesiones):

```
1. Generar Segmentos Operacionales
   ├── generateOperationalSegments(sessionId)
   │   ├── Calcula claves 0-5 según estado
   │   ├── Clave 0: Mantenimiento
   │   ├── Clave 1: En parque
   │   ├── Clave 2: En emergencia (rotativo ON)
   │   ├── Clave 3: En servicio normal
   │   └── Clave 5: En emergencia con prioridad
   └── Inserta en operational_state_segments

2. Generar Eventos de Estabilidad
   ├── generateStabilityEventsForSession(sessionId)
   │   ├── Detecta eventos usando eventDetector
   │   ├── Clasifica por severidad (grave, moderada, leve)
   │   └── Calcula SI (Stability Index) de 0-1
   └── Inserta en stability_events

3. Detectar Violaciones de Velocidad
   ├── detectarExcesosSesion(sessionId)
   │   ├── Compara velocidad con límites DGT
   │   ├── Clasifica: grave (>20 km/h), moderada (10-20), leve (0-10)
   │   └── Considera rotativo ON/OFF
   └── Inserta en speed_violations

4. Detectar Eventos de Geocercas
   ├── geofenceDetectorService.detectEvents(sessionId)
   │   ├── Detecta entrada/salida de geocercas
   │   └── Detecta violaciones de geocercas
   └── Inserta en geofence_events

5. Invalidar Cache
   ├── kpiCacheService.invalidate(organizationId)
   └── Cache de KPIs se regenera en próxima consulta
```

#### Código Clave:

```typescript
// Línea 55-105: Procesamiento automático
static async process(sessionIds: string[]): Promise<PostProcessingResult> {
    for (const sessionId of sessionIds) {
        // 1. Generar segmentos
        const segments = await generateOperationalSegments(sessionId);
        
        // 2. Generar eventos
        const events = await generateStabilityEventsForSession(sessionId);
        
        // 3. Detectar violaciones de velocidad
        const violations = await detectarExcesosSesion(sessionId);
        
        // 4. Detectar geocercas
        await geofenceDetectorService.detectEvents(sessionId);
    }
    
    // 5. Invalidar cache
    await kpiCacheService.invalidate(organizationId);
}
```

---

## 2. PROCESAMIENTO Y ALMACENAMIENTO

### 2.1 Estructura de Base de Datos

**Archivo:** `prisma/schema.prisma`

#### Tablas Principales:

```
Session (Tabla Principal)
├── id: UUID
├── vehicleId: FK → Vehicle
├── userId: FK → User
├── organizationId: FK → Organization
├── startTime: DateTime
├── endTime: DateTime
├── sequence: Int
└── Relaciones:
    ├── GpsMeasurement[]
    ├── StabilityMeasurement[]
    ├── RotativoMeasurement[]
    ├── CanMeasurement[]
    ├── stability_events[]
    ├── OperationalStateSegment[]
    └── speedViolations[]

GpsMeasurement
├── id: UUID
├── sessionId: FK → Session
├── timestamp: DateTime
├── latitude: Float
├── longitude: Float
├── speed: Float (km/h)
├── altitude: Float
└── accuracy: Float

StabilityMeasurement
├── id: UUID
├── sessionId: FK → Session
├── timestamp: DateTime
├── si: Float (0-1, Stability Index)
├── lateralAccel: Float (m/s²)
├── longitudinalAccel: Float (m/s²)
└── verticalAccel: Float (m/s²)

RotativoMeasurement
├── id: UUID
├── sessionId: FK → Session
├── timestamp: DateTime
└── state: Int (0=OFF, 1=ON, 2=ERROR)

stability_events
├── id: UUID
├── session_id: FK → Session
├── timestamp: DateTime
├── lat: Float
├── lon: Float
├── geog: PostGIS Point
├── severity: String (grave, moderada, leve)
├── si: Float (0-1)
├── details: JSONB
└── rotativoState: Int

operational_state_segments
├── id: UUID
├── sessionId: FK → Session
├── clave: Int (0-5)
├── startTime: DateTime
├── endTime: DateTime
├── durationSeconds: Int
└── metadata: JSONB

speed_violations
├── id: UUID
├── sessionId: FK → Session
├── timestamp: DateTime
├── lat: Float
├── lon: Float
├── speed: Float
├── speedLimit: Float
├── excess: Float
├── violationType: String (grave, moderada, leve)
└── rotativoOn: Boolean
```

### 2.2 Índices y Optimizaciones

```sql
-- Índices en Session
CREATE INDEX idx_session_org_start ON "Session"("organizationId", "startTime");
CREATE INDEX idx_session_vehicle_start ON "Session"("vehicleId", "startTime");

-- Índices en stability_events
CREATE INDEX idx_stability_events_geog ON stability_events USING GIST(geog);
CREATE INDEX idx_stability_events_session ON stability_events("session_id");
CREATE INDEX idx_stability_events_timestamp ON stability_events("timestamp");

-- Índices en speed_violations
CREATE INDEX idx_speed_violations_session ON speed_violations("sessionId");
CREATE INDEX idx_speed_violations_timestamp ON speed_violations("timestamp");
```

---

## 3. PANEL DE CONTROL (KPIs)

### 3.1 Frontend - Componente Principal

**Archivo:** `frontend/src/pages/UnifiedDashboard.tsx`

#### Estructura:

```
UnifiedDashboard
├── Tab 0: Panel de Control (KPIs)
│   └── KPIsTab
├── Tab 1: Estados & Tiempos (solo ADMIN)
│   └── EstadosYTiemposTab
├── Tab 2: Puntos Negros
│   └── BlackSpotsTab
├── Tab 3: Velocidad
│   └── SpeedAnalysisTab
├── Tab 4: Sesiones
│   └── SessionsSimpleView
└── Tab 5: Visor Operativo
    └── SessionsAndRoutesView
```

### 3.2 Backend - Endpoint de KPIs

**Archivo:** `backend/src/controllers/PanelController.ts`

#### Endpoint: `GET /api/panel/kpis`

#### Proceso:

```
1. Obtener filtros (from, to, vehicleId, organizationId)
   ↓
2. Consultar sesiones con filtros
   ├── prisma.session.findMany({
   │     where: {
   │       organizationId,
   │       startTime: { gte: from, lte: to },
   │       vehicleId: vehicleId || undefined
   │     },
   │     include: {
   │       GpsMeasurement: true,
   │       stability_events: true
   │     }
   │   })
   ↓
3. Calcular métricas:
   ├── Vehículos activos: COUNT(DISTINCT vehicleId)
   ├── Total km: SUM(session.summary.km)
   ├── Total puntos GPS: SUM(GpsMeasurement.length)
   ├── Eventos por severidad:
   │   ├── Grave: COUNT(severity='grave')
   │   ├── Moderada: COUNT(severity='moderada')
   │   └── Leve: COUNT(severity='leve')
   ├── Tiempo en parque: SUM(clave=1 duration)
   ├── Tiempo fuera parque: SUM(clave=3 duration)
   ├── Tiempo en emergencia: SUM(clave=2 OR clave=5 duration)
   └── Rotativo encendido: SUM(rotativoState=1 duration)
   ↓
4. Retornar KPIData
```

#### Código Clave:

```typescript
// Línea 19-174: Método getKPIs
getKPIs = async (req: Request, res: Response) => {
    const { from, to, vehicleId } = req.query;
    const orgId = req.orgId;

    // Obtener sesiones
    const sessions = await prisma.telemetrySession.findMany({
        where: {
            organizationId: orgId,
            startedAt: dateFilter,
            ...vehicleFilter
        },
        include: {
            points: true,
            events: true
        }
    });

    // Calcular métricas
    const totalKm = sessions.reduce((sum, session) => {
        return sum + (session.summary?.km || 0);
    }, 0);

    // Eventos por severidad
    const incidentsBySeverity = await prisma.event.groupBy({
        by: ['severity'],
        where: {
            organizationId: orgId,
            timestamp: dateFilter
        },
        _count: { severity: true }
    });

    const kpiData: KPIData = {
        vehiclesActive,
        km: totalKm,
        timeInYard,
        timeOutYard,
        speeding: { count: speedEvents.length },
        incidentsBySeverity: severityCounts
    };

    res.json({ success: true, data: kpiData });
};
```

### 3.3 Frontend - Visualización de KPIs

**Archivo:** `frontend/src/components/Dashboard/ExecutiveDashboard/tabs/KPIsTab.tsx`

#### Componentes:

```
KPIsTab
├── useOptimizedDashboard() → Carga datos
├── KPI Cards:
│   ├── Vehículos Activos
│   ├── Total Km Recorridos
│   ├── Tiempo en Parque
│   ├── Tiempo Fuera Parque
│   ├── Tiempo en Emergencia
│   ├── Eventos Graves
│   ├── Eventos Moderados
│   └── Eventos Leves
├── Gráficas:
│   ├── Tendencias temporales
│   ├── Distribución por vehículo
│   └── Comparativa de severidad
└── Exportación PDF
```

---

## 4. PUNTOS NEGROS (HOTSPOTS)

### 4.1 Frontend - Componente Principal

**Archivo:** `frontend/src/components/stability/BlackSpotsTab.tsx`

#### Flujo:

```
1. Usuario selecciona filtros:
   ├── Severidad (all, grave, moderada, leve)
   ├── Frecuencia mínima (default: 2)
   ├── Radio de cluster (default: 30m)
   ├── Rotativo (all, on, off)
   ├── Dirección de giro (all, derecha, izquierda, frontal)
   └── Tipo de evento (all, CURVA, FRENADA, ACELERACION, VUELCO)
   ↓
2. useBlackSpotsData() → Hook unificado
   ├── GET /api/hotspots/critical-points
   └── GET /api/hotspots/ranking
   ↓
3. Renderizado:
   ├── Mapa con clusters (Leaflet)
   ├── Tabla de ranking
   ├── Estadísticas
   └── Exportación PDF
```

### 4.2 Backend - Endpoint de Puntos Negros

**Archivo:** `backend/src/routes/hotspots.ts`

#### Endpoint: `GET /api/hotspots/critical-points`

#### Proceso:

```
1. Validar parámetros:
   ├── organizationId (obligatorio)
   ├── severityFilter (all, grave, moderada, leve)
   ├── minFrequency (default: 2)
   ├── clusterRadius (default: 30m)
   ├── timeWindowSeconds (default: 10s)
   ├── vehicleIds (opcional)
   ├── from, to (fechas)
   ├── turnDirection (all, derecha, izquierda, frontal)
   └── eventType (all, CURVA, FRENADA, ACELERACION, VUELCO)
   ↓
2. Contar eventos totales (antes de clustering):
   ├── Query con filtros aplicados
   ├── Clasificación por SI (Stability Index):
   │   ├── SI <= 0.3 → grave
   │   ├── SI <= 0.5 → moderada
   │   └── SI > 0.5 → leve
   └── Fallback a campo severity si SI no disponible
   ↓
3. Clustering PostGIS:
   ├── clusterEventsPostGIS()
   │   ├── Obtener eventos con geog IS NOT NULL
   │   ├── Transformar a SRID 3857 (metros)
   │   ├── ST_ClusterDBSCAN(geom, radiusMeters, minPoints)
   │   ├── Calcular centroide por cluster
   │   ├── Agregar severity_counts (grave, moderada, leve)
   │   └── Aplicar agrupación temporal (timeWindowSeconds)
   └── Resultado: clusters[]
   ↓
4. Procesar clusters:
   ├── Calcular frecuencia (eventos por cluster)
   ├── Determinar severidad dominante
   ├── Extraer velocidad de eventos
   ├── Filtrar por minFrequency
   └── Formatear para frontend
   ↓
5. Retornar respuesta:
   {
     success: true,
     data: {
       clusters: [...],
       totalEvents: number,
       totalEventsBySeverity: { grave, moderada, leve },
       eventsWithoutCoords: number
     }
   }
```

#### Código Clave:

```typescript
// Línea 848-1100: Endpoint principal
router.get('/critical-points', authenticate, requireOrg, async (req, res) => {
    const organizationId = (req as any).orgId;
    const severityFilter = req.query.severity || 'all';
    const minFrequency = parseInt(req.query.minFrequency) || 2;
    const clusterRadius = parseFloat(req.query.clusterRadius) || 30;

    // Contar eventos totales
    const eventCounts = await prisma.$queryRaw<Array<{
        total: bigint;
        grave: bigint;
        moderada: bigint;
        leve: bigint;
    }>>(Prisma.sql`
        WITH events_with_classification AS (
            SELECT 
                se.id,
                CASE
                    WHEN COALESCE(
                        NULLIF(se.details->>'si', '')::numeric,
                        NULLIF(se.details->'valores'->>'si', '')::numeric
                    ) <= 0.3 THEN 'grave'
                    WHEN COALESCE(...) <= 0.5 THEN 'moderada'
                    ELSE 'leve'
                END as classified_severity
            FROM stability_events se
            JOIN "Session" s ON se."session_id" = s.id
            WHERE s."organizationId" = ${organizationId}
        )
        SELECT 
            COUNT(*)::bigint as total,
            SUM(CASE WHEN classified_severity = 'grave' THEN 1 ELSE 0 END)::bigint as grave,
            ...
    `);

    // Clustering PostGIS
    const filteredClusters = await clusterEventsPostGIS(
        organizationId,
        clusterRadius,
        minFrequency,
        timeWindowSeconds,
        { from, to, vehicleIds, severity: severityFilter }
    );

    res.json({
        success: true,
        data: {
            clusters: filteredClusters,
            totalEvents: totalEventsBeforeClustering,
            totalEventsBySeverity: totalEventsBySeverity
        }
    });
});
```

### 4.3 Algoritmo de Clustering

**Archivo:** `backend/src/routes/hotspots.ts` (función `clusterEventsPostGIS`)

#### Proceso:

```sql
-- 1. Obtener eventos con coordenadas válidas
SELECT 
    se.id,
    se.timestamp,
    se.lat,
    se.lon,
    se.severity,
    se.details,
    ST_SetSRID(ST_MakePoint(se.lon, se.lat), 4326) as geom
FROM stability_events se
JOIN "Session" s ON se."session_id" = s.id
WHERE 
    s."organizationId" = :organizationId
    AND se.lat != 0 AND se.lon != 0
    AND se.geog IS NOT NULL
    AND se.timestamp >= :from
    AND se.timestamp <= :to

-- 2. Transformar a SRID 3857 (metros) para clustering
WITH transformed AS (
    SELECT 
        *,
        ST_Transform(geom, 3857) as geom_3857
    FROM events
)

-- 3. Aplicar ST_ClusterDBSCAN
SELECT 
    *,
    ST_ClusterDBSCAN(geom_3857, :radiusMeters, :minPoints) 
        OVER (ORDER BY timestamp) as cluster_id
FROM transformed

-- 4. Agrupar por cluster y calcular centroide
SELECT 
    cluster_id,
    COUNT(*) as frequency,
    ST_AsText(ST_Centroid(ST_Collect(geom))) as centroid,
    ARRAY_AGG(id) as event_ids,
    MODE() WITHIN GROUP (ORDER BY severity) as dominant_severity
FROM clustered
WHERE cluster_id IS NOT NULL
GROUP BY cluster_id
HAVING COUNT(*) >= :minFrequency
```

---

## 5. ANÁLISIS DE VELOCIDAD

### 5.1 Frontend - Componente Principal

**Archivo:** `frontend/src/components/speed/SpeedAnalysisTab.tsx`

#### Flujo:

```
1. Usuario selecciona filtros:
   ├── Vehículos
   ├── Fechas (from, to)
   ├── Rotativo (all, on, off)
   ├── Parque (all, in, out)
   ├── Tipo de violación (all, grave, moderada, leve)
   └── Tipo de vía (all, AUTOPISTA, CARRETERA, etc.)
   ↓
2. useSpeedAnalysisData() → Hook
   ├── GET /api/speed/analysis
   └── GET /api/speed/violations
   ↓
3. Renderizado:
   ├── Mapa con violaciones (colores por severidad)
   ├── Tabla de violaciones
   ├── Estadísticas (máxima, promedio, excesos)
   └── Exportación PDF
```

### 5.2 Backend - Endpoint de Análisis de Velocidad

**Archivo:** `backend/src/routes/speedAnalysis.ts`

#### Endpoint: `GET /api/speed/analysis`

#### Proceso:

```
1. Obtener sesiones con filtros
   ↓
2. Para cada sesión:
   ├── Obtener GpsMeasurement ordenados por timestamp
   ├── Obtener RotativoMeasurement
   ├── Obtener geocercas de parques
   ↓
3. Procesar puntos GPS:
   ├── Calcular velocidad si falta:
   │   ├── Usar velocidad del GPS si válida
   │   └── Calcular con Haversine si no:
   │       speed = distancia / tiempo * 3600
   ├── Determinar tipo de vía:
   │   ├── inPark → urban (20 km/h)
   │   ├── speed > 100 → highway (120 km/h)
   │   ├── speed > 70 → interurban (90 km/h)
   │   └── else → urban (50 km/h)
   ├── Obtener límite de velocidad:
   │   ├── Vehículo emergencia:
   │   │   ├── Rotativo ON: emergency_urban/interurban/highway
   │   │   └── Rotativo OFF: urban/interurban/highway
   │   └── Límites DGT:
   │       ├── Urban: 50 km/h (normal) / 80 km/h (emergencia)
   │       ├── Interurban: 90 km/h (normal) / 120 km/h (emergencia)
   │       └── Highway: 120 km/h (normal) / 140 km/h (emergencia)
   ├── Calcular exceso:
   │   excess = speed - speedLimit
   ├── Clasificar violación:
   │   ├── excess <= 0 → correcto
   │   ├── excess <= 10 → leve
   │   ├── excess <= 20 → moderada
   │   └── excess > 20 → grave
   └── Filtrar por geocercas (descartar si dentro de parque)
   ↓
4. Agrupar violaciones por episodios:
   ├── Agrupar violaciones consecutivas (< 60s entre ellas)
   └── Calcular duración y distancia del episodio
   ↓
5. Aplicar filtros:
   ├── Rotativo (on/off)
   ├── Parque (in/out)
   ├── Tipo de violación (grave/moderada/leve)
   └── Tipo de vía
   ↓
6. Calcular estadísticas:
   ├── Velocidad máxima
   ├── Velocidad promedio
   ├── Total de excesos
   ├── Excesos graves/moderados/leves
   └── Tiempo excediendo velocidad
   ↓
7. Retornar respuesta:
   {
     success: true,
     data: {
       violations: [...],
       stats: {...},
       summary: {...}
     }
   }
```

#### Código Clave:

```typescript
// Línea 287-437: Detección de excesos
export async function detectarExcesosSesion(
    sessionId: string,
    from?: Date | string,
    to?: Date | string
): Promise<ExcesoVelocidad[]> {
    const session = await prisma.session.findUnique({
        where: { id: sessionId },
        include: {
            GpsMeasurement: {
                orderBy: { timestamp: 'asc' }
            },
            RotativoMeasurement: {
                orderBy: { timestamp: 'asc' }
            }
        }
    });

    const speedData: Array<{ timestamp: Date; speed: number }> = [];

    for (let i = 0; i < session.GpsMeasurement.length; i++) {
        const gps = session.GpsMeasurement[i];
        const prev = i > 0 ? session.GpsMeasurement[i - 1] : null;

        // Calcular velocidad
        let speed = Number(gps.speed) || 0;
        if (!esVelocidadValida(speed) && prev) {
            const dtSec = Math.max(0, 
                Math.floor((gps.timestamp.getTime() - prev.timestamp.getTime()) / 1000)
            );
            if (dtSec > 0 && dtSec <= 120) {
                const dKm = haversineKm(
                    prev.latitude, prev.longitude,
                    gps.latitude, gps.longitude
                );
                speed = dKm * (3600 / dtSec);
            }
        }

        // Determinar límite
        const inPark = await checkIfInPark(gps.latitude, gps.longitude);
        const roadType = getRoadType(speed, inPark);
        const rotativoOn = await checkRotativoState(
            gps.timestamp,
            session.RotativoMeasurement
        );
        const speedLimit = getSpeedLimit(vehicleId, roadType, rotativoOn, inPark);

        // Clasificar violación
        const excess = speed - speedLimit;
        const violationType = classifySpeedViolation(speed, speedLimit);

        if (violationType !== 'correcto') {
            excesos.push({
                timestamp: gps.timestamp,
                velocidad: speed,
                limite: speedLimit,
                exceso: excess,
                severidad: violationType,
                lat: gps.latitude,
                lon: gps.longitude,
                rotativoOn,
                inPark
            });
        }
    }

    return excesos;
}
```

### 5.3 Persistencia de Violaciones

**Archivo:** `backend/src/services/SpeedViolationPersistenceService.ts`

#### Proceso:

```
1. Limpiar violaciones previas de la sesión
   ↓
2. Convertir ExcesoVelocidad[] a formato BD
   ↓
3. Insertar en lote en speed_violations
   ↓
4. Retornar conteo de violaciones guardadas
```

---

## 6. VISOR OPERATIVO

### 6.1 Frontend - Componente Principal

**Archivo:** `frontend/src/pages/formacion/VisorOperativoPage.tsx`

#### Flujo:

```
1. Usuario selecciona vehículo + fecha en GlobalFiltersBar
   ↓
2. useSessionsData() → Obtener sesiones del día
   ├── GET /api/sessions?vehicleId=...&startDate=...&endDate=...
   └── Resultado: sessionIds[]
   ↓
3. useSessionsTimeline() → Obtener timeline operativo
   ├── GET /api/sessions/timeline?sessionIds=abc,def,ghi
   └── Resultado: { timeline, segments, stabilityEvents, speedViolations, ruta }
   ↓
4. DualTimelineViewer → Renderizar visor
   ├── Mapa GPS con ruta
   ├── Timeline con segmentos operacionales
   ├── HUD de estabilidad (3D)
   ├── Controles de reproducción
   └── Métricas en tiempo real
```

### 6.2 Backend - Endpoint de Timeline

**Archivo:** `backend/src/routes/index.ts` (línea 523)

#### Endpoint: `GET /api/sessions/timeline`

#### Proceso:

```
1. Validar sessionIds (separados por comas)
   ↓
2. Verificar que sesiones pertenecen a organizationId
   ↓
3. Verificar cache (30 minutos TTL)
   ├── Si existe → retornar cacheado
   └── Si no → generar timeline
   ↓
4. TimelineGeneratorService.generateTimelineFromSessions()
   ├── Obtener GpsMeasurement de todas las sesiones
   │   └── Ordenar por timestamp
   ├── Obtener StabilityMeasurement
   │   └── Correlacionar con GPS por timestamp
   ├── Obtener RotativoMeasurement
   │   └── Correlacionar con GPS por timestamp
   ├── Obtener OperationalStateSegment[]
   │   └── Segmentos de claves 0-5
   ├── Obtener stability_events[]
   │   └── Eventos de estabilidad
   ├── Obtener speed_violations[]
   │   └── Violaciones de velocidad
   ├── Obtener geofence_events[]
   │   └── Eventos de geocercas
   ├── Generar timeline points:
   │   ├── Para cada punto GPS:
   │   │   ├── timestamp
   │   │   ├── lat, lon
   │   │   ├── speed
   │   │   ├── stability (SI, aceleraciones)
   │   │   ├── rotativoState
   │   │   ├── clave (0-5)
   │   │   └── eventos activos en este instante
   └── Generar ruta:
       ├── puntos: Array<{lat, lon, timestamp}>
       ├── eventosEstabilidad: Array<{lat, lon, severity}>
       ├── eventosVelocidad: Array<{lat, lon, violationType}>
       └── bounds: {north, south, east, west}
   ↓
5. Guardar en cache
   ↓
6. Retornar respuesta:
   {
     success: true,
     timeline: [...],
     segments: [...],
     stabilityEvents: [...],
     speedViolations: [...],
     geofenceEvents: [...],
     ruta: {...}
   }
```

#### Código Clave:

```typescript
// Línea 523-686: Endpoint timeline
router.get('/sessions/timeline', authenticate, requireOrg, async (req, res) => {
    const { sessionIds } = req.query;
    const orgId = (req as any).orgId;

    const sessionIdArray = sessionIds.split(',').map(id => id.trim());

    // Verificar cache
    const cacheKey = `timeline:${sessionIdArray.sort().join(',')}`;
    const cached = cacheService.get<any>(cacheKey);
    if (cached) {
        return res.json({ success: true, ...cached, cached: true });
    }

    // Generar timeline
    const timelineResult = await generateTimelineFromSessions(
        sessionIdArray,
        orgId
    );

    // Guardar en cache (30 minutos)
    cacheService.set(cacheKey, timelineResult, 30 * 60 * 1000);

    res.json({
        success: true,
        ...timelineResult,
        cached: false
    });
});
```

### 6.3 Servicio de Generación de Timeline

**Archivo:** `backend/src/services/TimelineGeneratorService.ts`

#### Proceso Detallado:

```typescript
export async function generateTimelineFromSessions(
    sessionIds: string[],
    organizationId: string
): Promise<TimelineResult> {
    // 1. Obtener sesiones con todas las relaciones
    const sessions = await prisma.session.findMany({
        where: {
            id: { in: sessionIds },
            organizationId
        },
        include: {
            GpsMeasurement: {
                orderBy: { timestamp: 'asc' }
            },
            StabilityMeasurement: {
                orderBy: { timestamp: 'asc' }
            },
            RotativoMeasurement: {
                orderBy: { timestamp: 'asc' }
            },
            OperationalStateSegments: {
                orderBy: { startTime: 'asc' }
            },
            stability_events: {
                orderBy: { timestamp: 'asc' }
            },
            speedViolations: {
                orderBy: { timestamp: 'asc' }
            }
        }
    });

    // 2. Combinar todos los puntos GPS
    const allGpsPoints = sessions.flatMap(s => 
        s.GpsMeasurement.map(gps => ({
            ...gps,
            sessionId: s.id
        }))
    ).sort((a, b) => a.timestamp.getTime() - b.timestamp.getTime());

    // 3. Crear mapas de correlación temporal
    const stabilityMap = new Map<number, StabilityMeasurement>();
    const rotativoMap = new Map<number, RotativoMeasurement>();
    const eventsMap = new Map<number, stability_events[]>();
    const violationsMap = new Map<number, speedViolation[]>();

    // 4. Generar timeline points
    const timeline: TimelinePoint[] = [];
    
    for (const gps of allGpsPoints) {
        const timestamp = gps.timestamp.getTime();
        
        // Correlacionar estabilidad
        const stability = findClosestMeasurement(
            timestamp,
            sessions.flatMap(s => s.StabilityMeasurement)
        );
        
        // Correlacionar rotativo
        const rotativo = findClosestMeasurement(
            timestamp,
            sessions.flatMap(s => s.RotativoMeasurement)
        );
        
        // Determinar clave operacional
        const clave = determineOperationalKey(
            timestamp,
            sessions.flatMap(s => s.OperationalStateSegments)
        );
        
        // Eventos activos en este instante
        const activeEvents = findActiveEvents(
            timestamp,
            sessions.flatMap(s => s.stability_events)
        );
        
        timeline.push({
            timestamp: gps.timestamp,
            lat: gps.latitude,
            lon: gps.longitude,
            speed: gps.speed || 0,
            stability: stability ? {
                si: stability.si,
                lateralAccel: stability.lateralAccel,
                longitudinalAccel: stability.longitudinalAccel
            } : null,
            rotativoState: rotativo?.state || 0,
            clave,
            activeEvents
        });
    }

    // 5. Generar ruta
    const ruta = {
        puntos: timeline.map(t => ({
            lat: t.lat,
            lon: t.lon,
            timestamp: t.timestamp
        })),
        eventosEstabilidad: sessions.flatMap(s => 
            s.stability_events.map(e => ({
                lat: e.lat,
                lon: e.lon,
                severity: e.severity
            }))
        ),
        eventosVelocidad: sessions.flatMap(s => 
            s.speedViolations.map(v => ({
                lat: v.lat,
                lon: v.lon,
                violationType: v.violationType
            }))
        ),
        bounds: calculateBounds(timeline)
    };

    return {
        timeline,
        segments: sessions.flatMap(s => s.OperationalStateSegments),
        stabilityEvents: sessions.flatMap(s => s.stability_events),
        speedViolations: sessions.flatMap(s => s.speedViolations),
        geofenceEvents: [], // Se obtiene de otro servicio
        ruta
    };
}
```

### 6.4 Frontend - Visualización del Timeline

**Archivo:** `frontend/src/components/formacion/DualTimelineViewer.tsx`

#### Componentes:

```
DualTimelineViewer
├── Mapa GPS (Leaflet)
│   ├── Ruta completa (polyline)
│   ├── Marcadores de eventos
│   └── Marcador de posición actual
├── Timeline Player
│   ├── Barra de progreso
│   ├── Segmentos de colores (claves 0-5)
│   ├── Marcadores de eventos
│   └── Controles (play, pause, velocidad)
├── HUD de Estabilidad (3D)
│   ├── SI (Stability Index)
│   ├── Roll, Pitch, Yaw
│   └── Aceleraciones
├── Métricas en Tiempo Real
│   ├── Velocidad actual
│   ├── Distancia recorrida
│   ├── Tiempo transcurrido
│   └── Eventos acumulados
└── Controles de Reproducción
    ├── Play/Pause
    ├── Velocidad (0.5x, 1x, 2x, 5x)
    ├── Anterior/Siguiente evento
    └── Reiniciar
```

---

## 7. DIAGRAMAS DE FLUJO

### 7.1 Flujo Completo End-to-End

```
┌─────────────────────────────────────────────────────────────────┐
│                    SUBIDA DE ARCHIVOS                            │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  Frontend: FileUploadManager.tsx                                │
│  - Validación de archivos                                       │
│  - Preparación FormData                                         │
│  - POST /api/upload-unified/unified                             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  Backend: upload-unified.ts                                     │
│  - Multer recibe archivos                                       │
│  - Validación de formato                                        │
│  - UnifiedFileProcessorV2.procesarArchivos()                   │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  UnifiedFileProcessorV2.ts                                      │
│  1. Validar Foreign Keys                                         │
│  2. Agrupar archivos (vehículo, fecha)                          │
│  3. Detectar sesiones (1-62 por archivo)                        │
│  4. Parsear archivos (GPS, Estabilidad, Rotativo, CAN)          │
│  5. Correlacionar temporalmente (±5 min)                        │
│  6. Validar sesiones (duración, GPS válido)                     │
│  7. Persistir en BD (lotes de 5000)                            │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│  UploadPostProcessor.ts (Automático)                            │
│  1. Generar segmentos operacionales (claves 0-5)               │
│  2. Generar eventos de estabilidad                             │
│  3. Detectar violaciones de velocidad                           │
│  4. Detectar eventos de geocercas                              │
│  5. Invalidar cache de KPIs                                     │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    BASE DE DATOS                                │
│  - Session                                                      │
│  - GpsMeasurement                                               │
│  - StabilityMeasurement                                         │
│  - RotativoMeasurement                                          │
│  - stability_events                                            │
│  - operational_state_segments                                   │
│  - speed_violations                                             │
└─────────────────────────────────────────────────────────────────┘
                              │
                              ▼
┌─────────────────────────────────────────────────────────────────┐
│                    VISUALIZACIÓN                                │
│                                                                 │
│  ┌──────────────────┐  ┌──────────────────┐                  │
│  │ Panel de Control │  │  Puntos Negros   │                  │
│  │ GET /api/panel/  │  │ GET /api/hotspots│                  │
│  │     kpis         │  │  /critical-points│                  │
│  └──────────────────┘  └──────────────────┘                  │
│                                                                 │
│  ┌──────────────────┐  ┌──────────────────┐                  │
│  │    Velocidad     │  │ Visor Operativo  │                  │
│  │ GET /api/speed/  │  │ GET /api/sessions│                  │
│  │    analysis      │  │    /timeline      │                  │
│  └──────────────────┘  └──────────────────┘                  │
└─────────────────────────────────────────────────────────────────┘
```

### 7.2 Flujo de Puntos Negros

```
Usuario selecciona filtros
         │
         ▼
useBlackSpotsData()
         │
         ▼
GET /api/hotspots/critical-points
         │
         ▼
Backend: hotspots.ts
         │
         ├─► Contar eventos totales (con clasificación SI)
         │
         ├─► clusterEventsPostGIS()
         │   ├─► Obtener eventos con geog IS NOT NULL
         │   ├─► ST_ClusterDBSCAN(geom, radius, minPoints)
         │   ├─► Calcular centroide por cluster
         │   └─► Agrupar temporalmente (timeWindowSeconds)
         │
         └─► Procesar clusters
             ├─► Calcular frecuencia
             ├─► Determinar severidad dominante
             └─► Extraer velocidad de eventos
         │
         ▼
Retornar: { clusters, totalEvents, totalEventsBySeverity }
         │
         ▼
Frontend: BlackSpotsTab.tsx
         │
         ├─► Renderizar mapa (Leaflet + clusters)
         ├─► Renderizar tabla de ranking
         └─► Exportar PDF
```

### 7.3 Flujo de Visor Operativo

```
Usuario selecciona vehículo + fecha
         │
         ▼
useSessionsData()
         │
         ▼
GET /api/sessions?vehicleId=...&startDate=...
         │
         ▼
Obtener sessionIds del día
         │
         ▼
useSessionsTimeline({ sessionIds })
         │
         ▼
GET /api/sessions/timeline?sessionIds=...
         │
         ▼
Backend: TimelineGeneratorService
         │
         ├─► Obtener GpsMeasurement (ordenados)
         ├─► Obtener StabilityMeasurement
         ├─► Obtener RotativoMeasurement
         ├─► Obtener OperationalStateSegments
         ├─► Obtener stability_events
         ├─► Obtener speed_violations
         │
         └─► Generar timeline points
             ├─► Correlacionar por timestamp
             ├─► Determinar clave operacional
             └─► Eventos activos por instante
         │
         ▼
Retornar: { timeline, segments, stabilityEvents, speedViolations, ruta }
         │
         ▼
Frontend: DualTimelineViewer
         │
         ├─► Mapa GPS con ruta
         ├─► Timeline con segmentos
         ├─► HUD de estabilidad (3D)
         ├─► Controles de reproducción
         └─► Métricas en tiempo real
```

---

## 📊 RESUMEN DE ENDPOINTS

### Subida
- `POST /api/upload-unified/unified` - Subida de archivos

### Panel de Control
- `GET /api/panel/kpis` - KPIs del dashboard

### Puntos Negros
- `GET /api/hotspots/critical-points` - Clusters de eventos
- `GET /api/hotspots/ranking` - Ranking de puntos críticos

### Velocidad
- `GET /api/speed/analysis` - Análisis de velocidad
- `GET /api/speed/violations` - Violaciones de velocidad

### Visor Operativo
- `GET /api/sessions` - Listar sesiones
- `GET /api/sessions/timeline` - Timeline operativo

---

## 🔑 PUNTOS CLAVE

1. **Subida Unificada**: Todos los flujos usan `UnifiedFileProcessorV2`
2. **Post-Procesamiento Automático**: Eventos, segmentos y violaciones se generan automáticamente
3. **Clustering PostGIS**: Puntos negros usan ST_ClusterDBSCAN para agrupar eventos espacialmente
4. **Clasificación por SI**: Eventos se clasifican por Stability Index (0-1) en lugar de solo severity
5. **Cache Inteligente**: KPIs y timelines se cachean para mejorar rendimiento
6. **Correlación Temporal**: GPS es "ancla", otros datos se correlacionan por ventana ±5 minutos
7. **Validación Estricta**: Sesiones deben tener >30% GPS válido y duración >30 segundos

---

**Documento generado:** 2026-01-13  
**Versión:** 1.0
