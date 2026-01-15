# 🔍 ANÁLISIS EXHAUSTIVO: APLICACIÓN DE FORMACIÓN DOBACKSOFT
## Desde lo Micro a lo Macro - Subida, Backend, Frontend

**Fecha:** 2026-01-13  
**Versión:** 1.0  
**Alcance:** Análisis completo del módulo de formación desde la subida de archivos hasta la visualización

---

## 📋 ÍNDICE

1. [Visión Macro - Arquitectura General](#visión-macro)
2. [Flujo End-to-End Completo](#flujo-end-to-end)
3. [Nivel Micro - Subida de Archivos](#nivel-micro-subida)
4. [Nivel Micro - Backend](#nivel-micro-backend)
5. [Nivel Micro - Frontend](#nivel-micro-frontend)
6. [Base de Datos](#base-de-datos)
7. [APIs y Endpoints](#apis-endpoints)
8. [Integraciones y Dependencias](#integraciones)
9. [Puntos Críticos y Mejoras](#puntos-críticos)

---

## 🏗️ VISIÓN MACRO - ARQUITECTURA GENERAL

### Estructura del Módulo de Formación

El módulo de formación es una **aplicación especializada** dentro de DobackSoft V3, diseñada para la formación de conductores de vehículos de emergencia. Se integra con el sistema principal pero mantiene su propia lógica de negocio.

```
┌─────────────────────────────────────────────────────────────┐
│                    DOBACKSOFT V3                            │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         MÓDULO PRINCIPAL (Operativo)                 │  │
│  │  - Panel de Control                                  │  │
│  │  - Estabilidad                                       │  │
│  │  - Telemetría                                        │  │
│  │  - IA                                                │  │
│  │  - Geofences                                         │  │
│  │  - Operaciones                                       │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │      MÓDULO DE FORMACIÓN (Especializado)             │  │
│  │  ✅ Subida Manual de Archivos                        │  │
│  │  ✅ Visor Operativo                                  │  │
│  │  ✅ Comparador de Sesiones                           │  │
│  │  ✅ Casos de Estudio                                 │  │
│  │  ✅ Evaluaciones                                     │  │
│  │  ✅ Gestión de Estudiantes                           │  │
│  └──────────────────────────────────────────────────────┘  │
│                                                              │
│  ┌──────────────────────────────────────────────────────┐  │
│  │         INFRAESTRUCTURA COMPARTIDA                    │  │
│  │  - Base de Datos (PostgreSQL)                        │  │
│  │  - Autenticación (JWT)                               │  │
│  │  - Procesador de Archivos (UnifiedFileProcessorV2)    │  │
│  │  - APIs de Sesiones                                  │  │
│  └──────────────────────────────────────────────────────┘  │
└─────────────────────────────────────────────────────────────┘
```

### Características Principales

1. **Subida de Archivos Especializada**
   - Interfaz dedicada para formación
   - Validación específica de archivos
   - Creación automática de vehículos

2. **Visualización Educativa**
   - Visor operativo con timeline
   - Comparación lado a lado
   - Análisis narrativo con IA

3. **Gestión de Aprendizaje**
   - Casos de estudio guardables
   - Evaluaciones con puntuación
   - Progreso de estudiantes
   - Sistema de badges

4. **Integración con Sistema Principal**
   - Comparte procesador de archivos
   - Usa mismas tablas de sesiones
   - Acceso a datos de estabilidad/GPS

---

## 🔄 FLUJO END-TO-END COMPLETO

### Diagrama de Flujo Completo

```
┌─────────────────────────────────────────────────────────────────┐
│                    FLUJO COMPLETO DE FORMACIÓN                   │
└─────────────────────────────────────────────────────────────────┘

1. SUBIDA DE ARCHIVOS
   │
   ├─ Usuario accede a /formacion/subida
   ├─ Selecciona vehículo (o crea uno nuevo)
   ├─ Selecciona archivos: ESTABILIDAD, GPS, ROTATIVO
   ├─ Click en "Subir archivos"
   │
   ↓
   
2. FRONTEND - SubidaManualPage.tsx
   │
   ├─ Valida archivos seleccionados
   ├─ Crea FormData con archivos
   ├─ Mapea tipos: stability → ESTABILIDAD, gps → GPS, rotativo → ROTATIVO
   ├─ POST /api/mass-upload/upload-multiple
   │   Headers: Authorization, Content-Type: multipart/form-data
   │   Body: FormData con campos ESTABILIDAD, GPS, ROTATIVO
   │
   ↓
   
3. BACKEND - MassUploadController.ts
   │
   ├─ Recibe archivos via multer
   ├─ Extrae userId y organizationId del JWT
   ├─ Convierte archivos a formato: { nombre: string, buffer: Buffer }
   ├─ Llama a UnifiedFileProcessorV2.procesarArchivos()
   │
   ↓
   
4. BACKEND - UnifiedFileProcessorV2.ts
   │
   ├─ PASO 1: Validar Foreign Keys
   │   └─ ForeignKeyValidator.validateAll(userId, organizationId)
   │
   ├─ PASO 2: Agrupar archivos por vehículo y fecha
   │   └─ parseFileName() extrae vehículo y fecha del nombre
   │
   ├─ PASO 3: Para cada grupo de archivos
   │   │
   │   ├─ 3a. Detectar sesiones individuales
   │   │   ├─ SessionDetectorV2.detectGPSSessions()
   │   │   ├─ SessionDetectorV2.detectEstabilidadSessions()
   │   │   └─ SessionDetectorV2.detectRotativoSessions()
   │   │
   │   ├─ 3b. Correlacionar temporalmente
   │   │   └─ TemporalCorrelator.correlate()
   │   │       └─ Agrupa sesiones por timestamp (±5 minutos)
   │   │
   │   ├─ 3c. Validar sesiones
   │   │   └─ SessionValidator.validate()
   │   │       ├─ Duración mínima: 30 segundos
   │   │       └─ GPS válido: >30% de puntos
   │   │
   │   ├─ 3d. Parsear datos
   │   │   ├─ parseGPSRobust() → GpsMeasurement[]
   │   │   ├─ parseEstabilidadRobust() → StabilityMeasurement[]
   │   │   └─ parseRotativoRobust() → RotativoMeasurement[]
   │   │
   │   └─ 3e. Guardar en BD
   │       ├─ INSERT INTO Session
   │       ├─ INSERT INTO GpsMeasurement (lotes de 5000)
   │       ├─ INSERT INTO StabilityMeasurement (lotes de 5000)
   │       └─ INSERT INTO RotativoMeasurement (lotes de 5000)
   │
   └─ PASO 4: Post-procesamiento
       ├─ generateOperationalSegments() → operational_state_segments
       ├─ generateStabilityEventsForSession() → stability_events
       └─ detectarExcesosSesion() → speed_violations
   │
   ↓
   
5. RESPUESTA AL FRONTEND
   │
   ├─ ProcessingResult con:
   │   ├─ totalSessionsCreated
   │   ├─ totalFilesProcessed
   │   ├─ totalVehicles
   │   ├─ successfulVehicles
   │   └─ errores y warnings
   │
   ↓
   
6. VISUALIZACIÓN - VisorFormacionPage
   │
   ├─ Usuario accede a /formacion/visor
   ├─ Renderiza SessionsAndRoutesView
   ├─ Carga sesiones: GET /api/telemetry-v2/sessions
   ├─ Filtra por vehículo y fecha
   ├─ Muestra lista de sesiones
   ├─ Al seleccionar sesión:
   │   ├─ Carga ruta GPS
   │   ├─ Carga eventos de estabilidad
   │   ├─ Muestra mapa con ruta
   │   └─ Timeline con eventos destacados
   │
   ↓
   
7. COMPARACIÓN - ComparisonPage
   │
   ├─ Usuario selecciona 2 sesiones
   ├─ Carga datos de ambas sesiones
   ├─ Renderiza DualVisorComparison
   ├─ Muestra:
   │   ├─ 2 mapas lado a lado
   │   ├─ 2 timelines sincronizados
   │   ├─ Estadísticas comparativas
   │   └─ Análisis de diferencias
   │
   ↓
   
8. CASOS DE ESTUDIO - CasosEstudioPage
   │
   ├─ Usuario guarda sesión como caso
   ├─ POST /api/case-studies
   ├─ Backend: CaseStudyService.create()
   ├─ INSERT INTO case_studies
   └─ Sesión disponible para consulta
   │
   ↓
   
9. EVALUACIÓN - EvaluacionPage
   │
   ├─ Usuario evalúa sesión
   ├─ POST /api/evaluations
   ├─ Backend: EvaluationService.createEvaluation()
   ├─ INSERT INTO evaluations
   ├─ Actualiza progreso del estudiante
   └─ Otorga badges si corresponde
```

---

## 📤 NIVEL MICRO - SUBIDA DE ARCHIVOS

### Frontend: SubidaManualPage.tsx

**Ubicación:** `frontend/src/pages/formacion/SubidaManualPage.tsx`

#### Componentes Clave

```typescript
// Estado principal
const [selectedVehicle, setSelectedVehicle] = useState<string>('');
const [selectedFiles, setSelectedFiles] = useState<FileSelection[]>([
    { file: null, type: 'stability', label: 'Estabilidad', ... },
    { file: null, type: 'gps', label: 'GPS', ... },
    { file: null, type: 'rotativo', label: 'Rotativo', ... }
]);
```

#### Flujo de Subida

1. **Selección de Vehículo**
   ```typescript
   // Carga vehículos disponibles
   GET /api/vehicles
   
   // O crea vehículo nuevo
   POST /api/vehicles
   {
       name: string,
       plate: string,
       brand: string,
       model: string,
       type: VehicleType
   }
   ```

2. **Selección de Archivos**
   - Drag & drop o selección manual
   - Validación de tipos: solo `.txt`
   - Mapeo de tipos:
     ```typescript
     const MASS_UPLOAD_FIELD_MAP = {
         stability: 'ESTABILIDAD',
         gps: 'GPS',
         rotativo: 'ROTATIVO'
     };
     ```

3. **Envío al Backend**
   ```typescript
   const formData = new FormData();
   filesToUpload.forEach(({ file, type }) => {
       const fieldKey = MASS_UPLOAD_FIELD_MAP[type];
       formData.append(fieldKey, file);
   });
   
   POST /api/mass-upload/upload-multiple
   Headers: {
       'Content-Type': 'multipart/form-data',
       'Authorization': 'Bearer {JWT}'
   }
   Body: FormData
   ```

#### Características Especiales

- **Creación automática de vehículos**: Si el vehículo no existe, se puede crear desde el mismo formulario
- **Progreso de subida**: Muestra barra de progreso durante el upload
- **Resumen de procesamiento**: Muestra estadísticas después de la subida
- **Limpieza automática**: Limpia archivos seleccionados después de éxito

---

## ⚙️ NIVEL MICRO - BACKEND

### 1. Endpoint de Subida: MassUploadController

**Ubicación:** `backend/src/controllers/MassUploadController.ts`

#### Método Principal

```typescript
async uploadMultipleFiles(req: AuthenticatedRequest, res: Response) {
    // 1. Validar autenticación
    if (!req.user?.organizationId) {
        return res.status(400).json({ error: 'Usuario sin organización' });
    }
    
    // 2. Extraer archivos de multer
    const files = req.files as Record<string, FileInfo[]>;
    
    // 3. Convertir a formato esperado
    const archivosParaProcesar: Array<{ nombre: string; buffer: Buffer }> = [];
    for (const [type, fileList] of Object.entries(files)) {
        for (const file of fileList) {
            archivosParaProcesar.push({
                nombre: file.originalname,
                buffer: file.buffer
            });
        }
    }
    
    // 4. Procesar con UnifiedFileProcessorV2
    const resultado = await unifiedFileProcessorV2.procesarArchivos(
        archivosParaProcesar,
        req.user.organizationId,
        req.user.id
    );
    
    // 5. Retornar resultado
    return res.json({
        success: true,
        summary: {
            totalSessionsCreated: resultado.totalSessionsCreated,
            totalFilesProcessed: resultado.totalFilesProcessed,
            totalVehicles: resultado.totalVehicles,
            successfulVehicles: resultado.successfulVehicles
        }
    });
}
```

### 2. Procesador Unificado: UnifiedFileProcessorV2

**Ubicación:** `backend/src/services/upload/UnifiedFileProcessorV2.ts`

#### Arquitectura del Procesador

```typescript
export class UnifiedFileProcessorV2 {
    // Configuración
    private readonly CONTINUITY_MAX_GAP_SECONDS = 30 * 60; // 30 minutos
    private readonly CONTINUITY_RESET_SECONDS = 4 * 60 * 60; // 4 horas
    
    // Estado de vehículos
    private vehicleStates: Record<string, VehicleStateInfo> = {};
    
    async procesarArchivos(
        archivos: ArchivoSubida[],
        organizationId: string,
        userId: string,
        customConfig?: any
    ): Promise<ProcessingResult> {
        // PASO 1: Validar Foreign Keys
        const validation = await ForeignKeyValidator.validateAll(userId, organizationId);
        
        // PASO 2: Agrupar por vehículo y fecha
        const grupos = this.agruparArchivos(archivos);
        
        // PASO 3: Procesar cada grupo
        for (const grupo of grupos) {
            // Detectar sesiones
            const sesionesGPS = SessionDetectorV2.detectGPSSessions(...);
            const sesionesEstabilidad = SessionDetectorV2.detectEstabilidadSessions(...);
            const sesionesRotativo = SessionDetectorV2.detectRotativoSessions(...);
            
            // Correlacionar temporalmente
            const sesionesCorrelacionadas = TemporalCorrelator.correlate(...);
            
            // Validar
            const sesionesValidas = SessionValidator.validate(...);
            
            // Parsear datos
            const measurementsGPS = parseGPSRobust(...);
            const measurementsEstabilidad = parseEstabilidadRobust(...);
            const measurementsRotativo = parseRotativoRobust(...);
            
            // Guardar en BD
            await this.guardarSesion(...);
        }
        
        // PASO 4: Post-procesamiento
        await this.postProcesamiento(...);
    }
}
```

#### Detección de Sesiones

**SessionDetectorV2** detecta múltiples sesiones en un mismo archivo:

```typescript
// Detecta gaps > 5 minutos como separación de sesiones
const GAP_THRESHOLD_SECONDS = 5 * 60;

// Para GPS: detecta por timestamps
detectGPSSessions(buffer: Buffer, fileName: string): DetectedSession[] {
    const lines = buffer.toString('utf8').split('\n');
    const sessions: DetectedSession[] = [];
    let currentSession: DetectedSession | null = null;
    
    for (const line of lines) {
        const timestamp = parseTimestamp(line);
        
        if (!currentSession || gap > GAP_THRESHOLD_SECONDS) {
            // Nueva sesión
            currentSession = {
                sessionNumber: sessions.length + 1,
                startTime: timestamp,
                endTime: timestamp,
                measurementCount: 0
            };
            sessions.push(currentSession);
        }
        
        currentSession.endTime = timestamp;
        currentSession.measurementCount++;
    }
    
    return sessions;
}
```

#### Correlación Temporal

**TemporalCorrelator** agrupa sesiones de diferentes tipos por timestamp:

```typescript
correlate(
    gpsSessions: DetectedSession[],
    estabilidadSessions: DetectedSession[],
    rotativoSessions: DetectedSession[]
): CorrelatedSession[] {
    const TIME_WINDOW_SECONDS = 5 * 60; // ±5 minutos
    
    // GPS es "ancla" (obligatorio)
    for (const gpsSession of gpsSessions) {
        const correlated: CorrelatedSession = {
            gps: gpsSession,
            estabilidad: null,
            rotativo: null
        };
        
        // Buscar sesión de estabilidad dentro de ventana
        const estabilidadMatch = estabilidadSessions.find(s => 
            Math.abs(s.startTime - gpsSession.startTime) < TIME_WINDOW_SECONDS
        );
        
        // Buscar sesión de rotativo dentro de ventana
        const rotativoMatch = rotativoSessions.find(s => 
            Math.abs(s.startTime - gpsSession.startTime) < TIME_WINDOW_SECONDS
        );
        
        correlated.estabilidad = estabilidadMatch || null;
        correlated.rotativo = rotativoMatch || null;
        
        correlatedSessions.push(correlated);
    }
    
    return correlatedSessions;
}
```

#### Parsers Robustos

**parseGPSRobust**: Parsea archivos GPS con validación

```typescript
parseGPSRobust(content: string): GpsMeasurement[] {
    const lines = content.split('\n').filter(l => l.trim());
    const measurements: GpsMeasurement[] = [];
    
    for (const line of lines) {
        const [timestamp, lat, lon, alt, speed, fix, satellites, ...rest] = line.split('\t');
        
        // Validar coordenadas
        if (!isValidLatitude(parseFloat(lat)) || !isValidLongitude(parseFloat(lon))) {
            continue; // Saltar línea inválida
        }
        
        // Validar velocidad
        const speedValue = parseFloat(speed);
        if (speedValue < 0 || speedValue > 200) {
            continue; // Saltar velocidad inválida
        }
        
        measurements.push({
            timestamp: parseTimestamp(timestamp),
            latitude: parseFloat(lat),
            longitude: parseFloat(lon),
            altitude: parseFloat(alt) || 0,
            speed: speedValue,
            fix: parseInt(fix) || 0,
            satellites: parseInt(satellites) || 0
        });
    }
    
    return measurements;
}
```

**parseEstabilidadRobust**: Parsea archivos de estabilidad

```typescript
parseEstabilidadRobust(content: string): StabilityMeasurement[] {
    const lines = content.split('\n').filter(l => l.trim());
    const measurements: StabilityMeasurement[] = [];
    
    for (const line of lines) {
        const fields = line.split('\t');
        
        // Formato: timestamp, ax, ay, az, gx, gy, gz, roll, pitch, yaw, SI, ...
        const [timestamp, ax, ay, az, gx, gy, gz, roll, pitch, yaw, si, ...rest] = fields;
        
        // Normalizar SI a [0, 1]
        const siNormalized = normalizeSI(parseFloat(si));
        
        measurements.push({
            timestamp: parseTimestamp(timestamp),
            ax: parseFloat(ax),
            ay: parseFloat(ay),
            az: parseFloat(az),
            gx: parseFloat(gx),
            gy: parseFloat(gy),
            gz: parseFloat(gz),
            roll: parseFloat(roll),
            pitch: parseFloat(pitch),
            yaw: parseFloat(yaw),
            stabilityIndex: siNormalized
        });
    }
    
    return measurements;
}
```

#### Persistencia en Base de Datos

```typescript
async guardarSesion(
    correlatedSession: CorrelatedSession,
    vehicleId: string,
    userId: string,
    organizationId: string
): Promise<string> {
    // 1. Crear Session
    const session = await prisma.session.create({
        data: {
            vehicleId,
            userId,
            organizationId,
            startTime: correlatedSession.gps.startTime,
            endTime: correlatedSession.gps.endTime,
            sessionNumber: correlatedSession.gps.sessionNumber,
            status: 'COMPLETED',
            type: 'ROUTINE',
            source: 'MANUAL_UPLOAD'
        }
    });
    
    // 2. Insertar GPS measurements (lotes de 5000)
    const gpsBatches = chunk(measurementsGPS, 5000);
    for (const batch of gpsBatches) {
        await prisma.gpsMeasurement.createMany({
            data: batch.map(m => ({
                sessionId: session.id,
                timestamp: m.timestamp,
                latitude: m.latitude,
                longitude: m.longitude,
                altitude: m.altitude,
                speed: m.speed,
                fix: m.fix,
                satellites: m.satellites
            }))
        });
    }
    
    // 3. Insertar Stability measurements (lotes de 5000)
    const stabilityBatches = chunk(measurementsEstabilidad, 5000);
    for (const batch of stabilityBatches) {
        await prisma.stabilityMeasurement.createMany({
            data: batch.map(m => ({
                sessionId: session.id,
                timestamp: m.timestamp,
                ax: m.ax,
                ay: m.ay,
                az: m.az,
                gx: m.gx,
                gy: m.gy,
                gz: m.gz,
                roll: m.roll,
                pitch: m.pitch,
                yaw: m.yaw,
                stabilityIndex: m.stabilityIndex
            }))
        });
    }
    
    // 4. Insertar Rotativo measurements (lotes de 5000)
    const rotativoBatches = chunk(measurementsRotativo, 5000);
    for (const batch of rotativoBatches) {
        await prisma.rotativoMeasurement.createMany({
            data: batch.map(m => ({
                sessionId: session.id,
                timestamp: m.timestamp,
                clave: m.clave
            }))
        });
    }
    
    return session.id;
}
```

### 3. Post-Procesamiento

**UploadPostProcessor** genera datos derivados:

```typescript
// Generar segmentos operativos (claves 0-5)
async generateOperationalSegments(sessionId: string) {
    const rotativoMeasurements = await prisma.rotativoMeasurement.findMany({
        where: { sessionId },
        orderBy: { timestamp: 'asc' }
    });
    
    let currentClave = null;
    let segmentStart = null;
    
    for (const measurement of rotativoMeasurements) {
        if (measurement.clave !== currentClave) {
            // Finalizar segmento anterior
            if (currentClave !== null && segmentStart !== null) {
                await prisma.operationalStateSegment.create({
                    data: {
                        sessionId,
                        startTime: segmentStart,
                        endTime: measurement.timestamp,
                        clave: currentClave
                    }
                });
            }
            
            // Iniciar nuevo segmento
            currentClave = measurement.clave;
            segmentStart = measurement.timestamp;
        }
    }
}

// Generar eventos de estabilidad
async generateStabilityEventsForSession(sessionId: string) {
    const stabilityMeasurements = await prisma.stabilityMeasurement.findMany({
        where: { sessionId },
        orderBy: { timestamp: 'asc' }
    });
    
    // Detectar picos de SI (estabilidad baja)
    for (let i = 0; i < stabilityMeasurements.length; i++) {
        const si = stabilityMeasurements[i].stabilityIndex;
        
        if (si < 0.3) { // Umbral crítico
            await prisma.stabilityEvent.create({
                data: {
                    sessionId,
                    timestamp: stabilityMeasurements[i].timestamp,
                    severity: si < 0.2 ? 'CRITICAL' : 'HIGH',
                    stabilityIndex: si
                }
            });
        }
    }
}
```

---

## 🎨 NIVEL MICRO - FRONTEND

### 1. Visor de Formación: VisorFormacionPage

**Ubicación:** `frontend/src/pages/formacion/VisorFormacionPage.tsx`

```typescript
export const VisorFormacionPage: React.FC = () => {
    return (
        <Box>
            <SessionsAndRoutesView />
        </Box>
    );
};
```

**Componente Principal:** `SessionsAndRoutesView`

### 2. SessionsAndRoutesView

**Ubicación:** `frontend/src/components/sessions/SessionsAndRoutesView.tsx`

#### Funcionalidades Principales

1. **Carga de Sesiones**
   ```typescript
   const { data: sessions, isLoading } = useSessionsData({
       vehicles: filters.vehicles,
       dateRange: filters.dateRange,
       organizationId: user?.organizationId
   });
   
   // Hook interno hace:
   GET /api/telemetry-v2/sessions?vehicleId=...&startDate=...&endDate=...
   ```

2. **Filtrado Global**
   ```typescript
   const { filters, updateFilters } = useGlobalFilters();
   
   // Filtros disponibles:
   // - Vehículo (vehicles: string[])
   // - Rango de fechas (dateRange: { start: string, end: string })
   // - Organización (organizationId: string)
   ```

3. **Visualización de Sesiones**
   ```typescript
   // Lista de sesiones por día
   const dailySummaries = useMemo(() => {
       // Agrupa sesiones por vehículo + día
       return groupSessionsByDay(sessions);
   }, [sessions]);
   
   // Renderiza:
   // - Lista de días con resumen
   // - Al seleccionar día: lista de sesiones
   // - Al seleccionar sesión: mapa con ruta
   ```

4. **Carga de Ruta GPS**
   ```typescript
   const loadRoute = async (sessionId: string) => {
       const response = await apiService.get(
           `/api/telemetry-v2/sessions/${sessionId}/route`
       );
       
       // Retorna: Array<{ lat: number, lng: number, speed: number, timestamp: Date }>
       setRoute(response.data);
   };
   ```

5. **Carga de Eventos**
   ```typescript
   const loadEvents = async (sessionId: string) => {
       const response = await apiService.get(
           `/api/telemetry-v2/sessions/${sessionId}/events`
       );
       
       // Retorna: Array<StabilityEvent>
       setEvents(response.data);
   };
   ```

6. **Mapa con Ruta**
   ```typescript
   <RouteMapComponent
       center={route[0]}
       route={route}
       events={events}
       vehiclePosition={currentPosition}
       showVehicleMarker={true}
   />
   ```

7. **Timeline de Eventos**
   ```typescript
   <DailyTimelineContainer
       sessions={selectedDaySessions}
       onSessionSelect={handleSessionSelect}
       selectedSessionId={selectedSessionId}
   />
   ```

### 3. Comparador: DualVisorComparison

**Ubicación:** `frontend/src/components/formacion/DualVisorComparison.tsx`

#### Funcionalidades

1. **Carga de Dos Sesiones Simultáneas**
   ```typescript
   const [sessionDataA, setSessionDataA] = useState(null);
   const [sessionDataB, setSessionDataB] = useState(null);
   
   useEffect(() => {
       // Cargar sesión A
       loadSessionData(sessionIdA).then(setSessionDataA);
       // Cargar sesión B
       loadSessionData(sessionIdB).then(setSessionDataB);
   }, [sessionIdA, sessionIdB]);
   ```

2. **Reproducción Sincronizada**
   ```typescript
   const [playbackA, setPlaybackA] = useState({ currentTime: 0, isPlaying: false });
   const [playbackB, setPlaybackB] = useState({ currentTime: 0, isPlaying: false });
   
   // Sincronización automática
   useEffect(() => {
       if (syncMode === 'auto') {
           // Ajustar tiempo de B según A
           setPlaybackB(prev => ({ ...prev, currentTime: playbackA.currentTime }));
       }
   }, [playbackA.currentTime, syncMode]);
   ```

3. **Mapas Lado a Lado**
   ```typescript
   <Grid container spacing={2}>
       <Grid item xs={6}>
           <RouteMapComponent
               route={sessionDataA.route.slice(0, currentPositionA + 1)}
               events={visibleEventsA}
               vehiclePosition={currentPointA}
           />
       </Grid>
       <Grid item xs={6}>
           <RouteMapComponent
               route={sessionDataB.route.slice(0, currentPositionB + 1)}
               events={visibleEventsB}
               vehiclePosition={currentPointB}
           />
       </Grid>
   </Grid>
   ```

4. **Estadísticas Comparativas**
   ```typescript
   const comparisonStats = useMemo(() => {
       return {
           distance: {
               a: sessionDataA.totalDistance,
               b: sessionDataB.totalDistance,
               diff: sessionDataA.totalDistance - sessionDataB.totalDistance
           },
           events: {
               a: sessionDataA.events.length,
               b: sessionDataB.events.length,
               diff: sessionDataA.events.length - sessionDataB.events.length
           },
           avgSpeed: {
               a: sessionDataA.avgSpeed,
               b: sessionDataB.avgSpeed,
               diff: sessionDataA.avgSpeed - sessionDataB.avgSpeed
           }
       };
   }, [sessionDataA, sessionDataB]);
   ```

### 4. Casos de Estudio: SaveCaseStudyModal

**Ubicación:** `frontend/src/components/formacion/SaveCaseStudyModal.tsx`

```typescript
const handleSave = async () => {
    const caseStudy = {
        title: formData.title,
        description: formData.description,
        type: formData.type, // 'buena-practica' | 'error-comun' | 'caso-critico'
        tags: formData.tags,
        score: formData.score,
        sessionId: selectedSessionId,
        vehicleId: session.vehicleId,
        vehicleName: session.vehicleName,
        eventCount: session.events.length,
        duration: session.durationSeconds,
        distance: session.totalDistance,
        avgSpeed: session.avgSpeed,
        maxSpeed: session.maxSpeed,
        sessionDate: session.startTime
    };
    
    await apiService.post('/api/case-studies', caseStudy);
};
```

### 5. Evaluaciones: EvaluateSessionModal

**Ubicación:** `frontend/src/components/formacion/EvaluateSessionModal.tsx`

```typescript
const handleEvaluate = async () => {
    const evaluation = {
        sessionId: selectedSessionId,
        studentId: formData.studentId, // Opcional
        vehicleId: session.vehicleId,
        score: formData.score, // 0-100
        rating: formData.rating, // 1-5 estrellas
        notes: formData.notes,
        status: calculateStatus(formData.score), // 'aprobado' | 'mejorable' | 'suspendido'
        eventCount: session.events.length,
        duration: session.durationSeconds
    };
    
    await apiService.post('/api/evaluations', evaluation);
    
    // Actualizar progreso del estudiante automáticamente
    if (formData.studentId) {
        await apiService.get(`/api/students/${formData.studentId}/progress`);
    }
};
```

---

## 🗄️ BASE DE DATOS

### Tablas Principales

#### 1. Session (Compartida con Sistema Principal)

```sql
CREATE TABLE "Session" (
    id TEXT PRIMARY KEY,
    vehicleId TEXT NOT NULL,
    userId TEXT NOT NULL,
    organizationId TEXT NOT NULL,
    startTime TIMESTAMP NOT NULL,
    endTime TIMESTAMP,
    sessionNumber INT,
    status SessionStatus DEFAULT 'ACTIVE',
    type SessionType DEFAULT 'ROUTINE',
    source TEXT,
    -- ... más campos
);
```

#### 2. GpsMeasurement (Compartida)

```sql
CREATE TABLE "GpsMeasurement" (
    id TEXT PRIMARY KEY,
    sessionId TEXT REFERENCES "Session"(id),
    timestamp TIMESTAMP NOT NULL,
    latitude NUMERIC(10, 8) NOT NULL,
    longitude NUMERIC(11, 8) NOT NULL,
    altitude NUMERIC(8, 2),
    speed NUMERIC(6, 2),
    fix INT,
    satellites INT
);
```

#### 3. StabilityMeasurement (Compartida)

```sql
CREATE TABLE "StabilityMeasurement" (
    id TEXT PRIMARY KEY,
    sessionId TEXT REFERENCES "Session"(id),
    timestamp TIMESTAMP NOT NULL,
    ax NUMERIC(8, 4),
    ay NUMERIC(8, 4),
    az NUMERIC(8, 4),
    gx NUMERIC(8, 4),
    gy NUMERIC(8, 4),
    gz NUMERIC(8, 4),
    roll NUMERIC(8, 4),
    pitch NUMERIC(8, 4),
    yaw NUMERIC(8, 4),
    stabilityIndex NUMERIC(4, 3) -- Normalizado [0, 1]
);
```

#### 4. case_studies (Específica de Formación)

```sql
CREATE TABLE case_studies (
    id TEXT PRIMARY KEY,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    type VARCHAR(50) NOT NULL CHECK (type IN ('buena-practica', 'error-comun', 'caso-critico')),
    tags TEXT[],
    score INT CHECK (score >= 0 AND score <= 100),
    session_id TEXT REFERENCES "Session"(id) ON DELETE CASCADE,
    vehicle_id VARCHAR(50) NOT NULL,
    vehicle_name VARCHAR(200),
    event_count INT DEFAULT 0,
    duration INT,
    distance NUMERIC(10, 2),
    avg_speed NUMERIC(6, 2),
    max_speed NUMERIC(6, 2),
    rotativo_time INT,
    session_date TIMESTAMP,
    thumbnail_url TEXT,
    is_favorite BOOLEAN DEFAULT false,
    created_by TEXT REFERENCES "User"(id),
    organization_id TEXT REFERENCES "Organization"(id),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

#### 5. evaluations (Específica de Formación)

```sql
CREATE TABLE evaluations (
    id TEXT PRIMARY KEY,
    session_id TEXT REFERENCES "Session"(id) ON DELETE CASCADE,
    student_id TEXT REFERENCES students(id) ON DELETE SET NULL,
    vehicle_id VARCHAR(50) NOT NULL,
    vehicle_name VARCHAR(200),
    score INT NOT NULL CHECK (score >= 0 AND score <= 100),
    rating INT CHECK (rating >= 1 AND rating <= 5),
    notes TEXT,
    status VARCHAR(20) NOT NULL CHECK (status IN ('aprobado', 'mejorable', 'suspendido')),
    event_count INT DEFAULT 0,
    duration INT,
    session_date TIMESTAMP,
    created_by TEXT REFERENCES "User"(id),
    organization_id TEXT REFERENCES "Organization"(id),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

#### 6. students (Específica de Formación)

```sql
CREATE TABLE students (
    id TEXT PRIMARY KEY,
    name VARCHAR(200) NOT NULL,
    email VARCHAR(200) UNIQUE,
    license_number VARCHAR(50),
    organization_id TEXT REFERENCES "Organization"(id),
    created_at TIMESTAMP DEFAULT NOW(),
    updated_at TIMESTAMP DEFAULT NOW()
);
```

#### 7. student_progress (Específica de Formación)

```sql
CREATE TABLE student_progress (
    id TEXT PRIMARY KEY,
    student_id TEXT REFERENCES students(id) ON DELETE CASCADE,
    total_sessions INT DEFAULT 0,
    total_evaluations INT DEFAULT 0,
    average_score NUMERIC(5, 2),
    best_score INT,
    improvement_rate NUMERIC(5, 2),
    last_evaluation_date TIMESTAMP,
    updated_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(student_id)
);
```

#### 8. student_badges (Específica de Formación)

```sql
CREATE TABLE student_badges (
    id TEXT PRIMARY KEY,
    student_id TEXT REFERENCES students(id) ON DELETE CASCADE,
    badge_type VARCHAR(50) NOT NULL,
    badge_name VARCHAR(200) NOT NULL,
    earned_at TIMESTAMP DEFAULT NOW(),
    UNIQUE(student_id, badge_type)
);
```

### Índices Optimizados

```sql
-- Sesiones
CREATE INDEX idx_session_organization ON "Session"(organization_id);
CREATE INDEX idx_session_vehicle_date ON "Session"(vehicle_id, start_time);
CREATE INDEX idx_session_organization_date ON "Session"(organization_id, start_time);

-- Measurements (para queries de ruta)
CREATE INDEX idx_gps_session_timestamp ON "GpsMeasurement"(session_id, timestamp);
CREATE INDEX idx_stability_session_timestamp ON "StabilityMeasurement"(session_id, timestamp);

-- Formación
CREATE INDEX idx_case_studies_organization ON case_studies(organization_id);
CREATE INDEX idx_case_studies_type ON case_studies(type);
CREATE INDEX idx_case_studies_session ON case_studies(session_id);
CREATE INDEX idx_evaluations_student ON evaluations(student_id);
CREATE INDEX idx_evaluations_session ON evaluations(session_id);
```

---

## 🔌 APIs Y ENDPOINTS

### Endpoints de Subida

#### POST /api/mass-upload/upload-multiple

**Controlador:** `MassUploadController.uploadMultipleFiles`

**Request:**
```http
POST /api/mass-upload/upload-multiple
Content-Type: multipart/form-data
Authorization: Bearer {JWT}

Body:
  ESTABILIDAD: File (ESTABILIDAD_DOBACK028_20251201.txt)
  GPS: File (GPS_DOBACK028_20251201.txt)
  ROTATIVO: File (ROTATIVO_DOBACK028_20251201.txt)
```

**Response:**
```json
{
    "success": true,
    "summary": {
        "totalSessionsCreated": 3,
        "totalFilesProcessed": 3,
        "totalVehicles": 1,
        "successfulVehicles": 1
    },
    "errors": [],
    "warnings": []
}
```

### Endpoints de Sesiones (Compartidos)

#### GET /api/telemetry-v2/sessions

**Query Parameters:**
- `vehicleId`: string (opcional)
- `startDate`: ISO string (opcional)
- `endDate`: ISO string (opcional)
- `organizationId`: string (automático del JWT)
- `page`: number (default: 1)
- `limit`: number (default: 50)

**Response:**
```json
{
    "sessions": [
        {
            "id": "uuid",
            "vehicleId": "uuid",
            "vehicleName": "DOBACK028",
            "startTime": "2025-12-01T10:00:00Z",
            "endTime": "2025-12-01T11:30:00Z",
            "duration": 5400,
            "distance": 45.2,
            "avgSpeed": 30.1,
            "maxSpeed": 65.5,
            "eventCount": 3
        }
    ],
    "pagination": {
        "page": 1,
        "limit": 50,
        "total": 150,
        "totalPages": 3
    }
}
```

#### GET /api/telemetry-v2/sessions/:id/route

**Response:**
```json
{
    "route": [
        {
            "lat": 40.4168,
            "lng": -3.7038,
            "speed": 30.5,
            "timestamp": "2025-12-01T10:00:00Z"
        },
        ...
    ]
}
```

#### GET /api/telemetry-v2/sessions/:id/events

**Response:**
```json
{
    "events": [
        {
            "id": "uuid",
            "timestamp": "2025-12-01T10:15:30Z",
            "severity": "HIGH",
            "stabilityIndex": 0.25,
            "latitude": 40.4168,
            "longitude": -3.7038
        },
        ...
    ]
}
```

### Endpoints de Formación (Específicos)

#### GET /api/case-studies

**Query Parameters:**
- `organizationId`: string (automático)
- `type`: 'buena-practica' | 'error-comun' | 'caso-critico' (opcional)
- `tags`: string[] (opcional)
- `isFavorite`: boolean (opcional)

**Response:**
```json
{
    "caseStudies": [
        {
            "id": "uuid",
            "title": "Frenada de emergencia correcta",
            "description": "...",
            "type": "buena-practica",
            "tags": ["frenada", "emergencia"],
            "score": 95,
            "sessionId": "uuid",
            "vehicleName": "DOBACK028",
            "eventCount": 0,
            "duration": 120,
            "distance": 2.5,
            "isFavorite": true
        }
    ]
}
```

#### POST /api/case-studies

**Request:**
```json
{
    "title": "Frenada de emergencia correcta",
    "description": "Ejemplo de frenada de emergencia bien ejecutada",
    "type": "buena-practica",
    "tags": ["frenada", "emergencia"],
    "score": 95,
    "sessionId": "uuid",
    "vehicleId": "uuid",
    "vehicleName": "DOBACK028"
}
```

#### GET /api/evaluations

**Query Parameters:**
- `organizationId`: string (automático)
- `studentId`: string (opcional)
- `sessionId`: string (opcional)

**Response:**
```json
{
    "evaluations": [
        {
            "id": "uuid",
            "sessionId": "uuid",
            "studentId": "uuid",
            "studentName": "Juan Pérez",
            "vehicleName": "DOBACK028",
            "score": 85,
            "rating": 4,
            "status": "aprobado",
            "eventCount": 2,
            "duration": 5400,
            "notes": "Buen desempeño general",
            "sessionDate": "2025-12-01T10:00:00Z",
            "createdAt": "2025-12-01T12:00:00Z"
        }
    ]
}
```

#### POST /api/evaluations

**Request:**
```json
{
    "sessionId": "uuid",
    "studentId": "uuid", // Opcional
    "vehicleId": "uuid",
    "score": 85,
    "rating": 4,
    "notes": "Buen desempeño general",
    "status": "aprobado"
}
```

#### GET /api/students

**Query Parameters:**
- `organizationId`: string (automático)
- `search`: string (opcional, busca por nombre/email)

**Response:**
```json
{
    "students": [
        {
            "id": "uuid",
            "name": "Juan Pérez",
            "email": "juan@example.com",
            "licenseNumber": "12345",
            "progress": {
                "totalSessions": 10,
                "totalEvaluations": 8,
                "averageScore": 82.5,
                "bestScore": 95,
                "improvementRate": 5.2
            },
            "badges": [
                {
                    "badgeType": "first_session",
                    "badgeName": "Primera Sesión",
                    "earnedAt": "2025-11-01T10:00:00Z"
                }
            ]
        }
    ]
}
```

---

## 🔗 INTEGRACIONES Y DEPENDENCIAS

### Dependencias Frontend

```json
{
    "react": "^18.x",
    "react-router-dom": "^6.x",
    "@mui/material": "^5.x",
    "@mui/icons-material": "^5.x",
    "leaflet": "^1.x",
    "react-leaflet": "^4.x",
    "axios": "^1.x"
}
```

### Dependencias Backend

```json
{
    "express": "^4.x",
    "prisma": "^5.x",
    "@prisma/client": "^5.x",
    "multer": "^1.x",
    "jsonwebtoken": "^9.x",
    "pg": "^8.x"
}
```

### Servicios Compartidos

1. **UnifiedFileProcessorV2**: Procesador de archivos compartido
2. **TelemetryController**: APIs de sesiones compartidas
3. **AuthMiddleware**: Autenticación JWT compartida
4. **OrganizationMiddleware**: Filtrado por organización compartido

---

## ⚠️ PUNTOS CRÍTICOS Y MEJORAS

### Puntos Críticos Identificados

1. **Performance en Subida de Archivos Grandes**
   - **Problema**: Archivos > 50MB pueden causar timeout
   - **Solución Actual**: Lotes de 5000 measurements
   - **Mejora Sugerida**: Procesamiento asíncrono con cola (Bull/Redis)

2. **Correlación Temporal**
   - **Problema**: Ventana fija de ±5 minutos puede perder sesiones
   - **Solución Actual**: GPS como "ancla" obligatorio
   - **Mejora Sugerida**: Ventana adaptativa según frecuencia de muestreo

3. **Validación de Datos**
   - **Problema**: Algunos archivos corruptos pasan la validación
   - **Solución Actual**: Parsers robustos con skip de líneas inválidas
   - **Mejora Sugerida**: Validación más estricta con reporte de calidad

4. **Carga de Rutas GPS**
   - **Problema**: Sesiones largas (>100km) cargan lentamente
   - **Solución Actual**: Carga completa de ruta
   - **Mejora Sugerida**: Carga progresiva o simplificación de ruta

5. **Sincronización en Comparador**
   - **Problema**: Sesiones con diferentes duraciones no se sincronizan bien
   - **Solución Actual**: Sincronización por tiempo absoluto
   - **Mejora Sugerida**: Sincronización por porcentaje de duración

### Mejoras Sugeridas

1. **Caché de Rutas GPS**
   - Cachear rutas procesadas en Redis
   - Reducir carga en BD para sesiones frecuentemente consultadas

2. **WebSockets para Progreso en Tiempo Real**
   - Notificar progreso de subida en tiempo real
   - Actualizar UI sin polling

3. **Compresión de Datos**
   - Comprimir measurements antes de guardar
   - Reducir tamaño de BD

4. **Validación de Archivos en Frontend**
   - Validar formato antes de subir
   - Mostrar errores inmediatos

5. **Exportación de Casos de Estudio**
   - Exportar casos como PDF
   - Incluir métricas y gráficas

---

## 📊 MÉTRICAS Y ESTADÍSTICAS

### Volumen de Datos Típico

- **Archivo GPS**: ~1-5 MB (depende de duración)
- **Archivo Estabilidad**: ~5-20 MB (10 Hz de muestreo)
- **Archivo Rotativo**: ~10-100 KB (eventos esporádicos)

### Performance Actual

- **Tiempo de procesamiento**: ~2-5 segundos por archivo
- **Tiempo de inserción**: ~1-3 segundos por sesión (5000 measurements)
- **Tiempo de carga de ruta**: ~500ms-2s (depende de longitud)

### Límites Actuales

- **Máximo archivos por request**: 20
- **Máximo tamaño por archivo**: 100 MB
- **Máximo measurements por sesión**: Sin límite (prácticamente)
- **Timeout de request**: 10 minutos

---

## ✅ CONCLUSIÓN

El módulo de formación de DobackSoft es una **aplicación robusta y bien estructurada** que:

1. ✅ **Integra correctamente** con el sistema principal
2. ✅ **Procesa archivos de forma eficiente** con validación robusta
3. ✅ **Visualiza datos de forma clara** para formación
4. ✅ **Gestiona casos de estudio y evaluaciones** de forma completa
5. ✅ **Mantiene separación de responsabilidades** entre módulos

**Áreas de mejora identificadas:**
- Performance para archivos muy grandes
- Sincronización en comparador
- Caché de rutas GPS
- Validación más estricta

**Estado General:** ✅ **FUNCIONAL Y COMPLETO**

---

**Documento generado:** 2026-01-13  
**Última actualización:** 2026-01-13  
**Versión:** 1.0
