/**
 * 📋 Tipos compartidos para el Analizador Diario
 * 
 * Interfaces y tipos compartidos entre backend y frontend.
 * 
 * @version 1.0
 * @date 2025-12-09
 */

export interface GPSPoint {
    timestamp: Date;
    latitude: number;
    longitude: number;
    speed?: number;
    altitude?: number;
    hdop?: number;
    fix?: number;
    numSats?: number;
}

export interface StabilityMeasurement {
    timestamp: Date;
    si: number;
    ax?: number;
    ay?: number;
    az?: number;
    gx?: number;
    gy?: number;
    gz?: number;
    roll?: number;
    pitch?: number;
    yaw?: number;
}

export interface RotativoMeasurement {
    timestamp: Date;
    state: string | number;
}

export interface SessionDetail {
    sessionNumber: number;
    startTime: string;
    endTime: string;
    durationSeconds: number;
    hasEstabilidad: boolean;
    hasGPS: boolean;
    hasRotativo: boolean;
    estabilidadMeasurements: number;
    gpsMeasurements: number;
    rotativoMeasurements: number;
    isValid: boolean;
    invalidReason: string | null;
    observations: string[];
}

export interface StabilityEvent {
    tipo: string;
    severidad: string;
    timestamp: string;
    descripcion: string;
    valores: Record<string, number>;
    lat?: number;
    lon?: number;
}

export interface VelocityViolation {
    timestamp: string;
    velocidad: number;
    limite: number;
    exceso: number;
    tipoVia: string;
    tipo: string;
    lat?: number;
    lon?: number;
}

export interface OperationalKeySegment {
    clave: number;
    nombre: string;
    startTime: string;
    endTime: string;
    duracionSegundos: number;
}

export interface OperationalKeyDistribution {
    cantidad: number;
    duracionTotal: number;
    porcentaje: number;
}

export interface NarrativeSalida {
    numero: number;
    titulo: string;
    horaInicio: string;
    horaFin: string;
    duracionMinutos: number;
    distanciaKm: number;
    intervenciones: Array<{
        hora: string;
        ubicacion: string;
        duracionMinutos: number;
    }>;
    segmentos: Array<{
        tipo: 'departure' | 'arrival' | 'transfer' | 'return' | 'idle';
        tipoNombre: string;
        horaInicio: string;
        horaFin: string;
        duracionSegundos: number;
        distanciaMetros: number;
        rotativoOn: boolean;
        coordInicio: { lat: number; lng: number };
        coordFin: { lat: number; lng: number };
    }>;
    timeline: string[];
    rotativoInicio: boolean;
    rotativoFin: boolean;
}

export interface GPSMetrics {
    fileName: string | null;
    fileSize: number;
    total_lines: number;
    valid_lines: number;
    invalid_lines: number;
    gaps_detected: number;
    parsing_time_ms: number;
    sessions_detected: number;
    points_per_session: Array<{
        sessionNumber: number;
        startTime: string;
        endTime: string;
        measurements: number;
    }>;
    errors: string[];
    warnings: string[];
}

export interface EstabilidadMetrics {
    fileName: string | null;
    fileSize: number;
    total_lines: number;
    valid_lines: number;
    invalid_lines: number;
    parsing_time_ms: number;
    sessions_detected: number;
    measurements_per_session: Array<{
        sessionNumber: number;
        startTime: string;
        endTime: string;
        measurements: number;
    }>;
    errors: string[];
    warnings: string[];
}

export interface RotativoMetrics {
    fileName: string | null;
    fileSize: number;
    total_lines: number;
    intervals_detected: number;
    parsing_time_ms: number;
    sessions_detected: number;
    inconsistencies: string[];
    errors: string[];
    warnings: string[];
}

export interface SessionsMetrics {
    gps_sessions: number;
    estabilidad_sessions: number;
    rotativo_sessions: number;
    correlated_sessions: number;
    valid_sessions: number;
    invalid_sessions: number;
    rejected_by_distance: number;
    rejected_by_speed: number;
    rejected_by_no_gps: number;
    correlation_time_ms: number;
    validation_time_ms: number;
    session_details: SessionDetail[];
}

export interface ClavesMetrics {
    segmentos: OperationalKeySegment[];
    distribucion: Record<number, OperationalKeyDistribution>;
    tiempoTotal: number;
    analisis_time_ms: number;
}

export interface IncidenciasEstabilidadMetrics {
    total: number;
    porTipo: Record<string, number>;
    porSeveridad: Record<string, number>;
    porSeveridadAgrupada?: Record<string, number>;
    timestampsUnicos?: number;
    eventos: StabilityEvent[];
    analisis_time_ms: number;
}

export interface VelocidadMetrics {
    velocidadMaxima: number;
    velocidadMedia: number;
    velocidadMediaEnMovimiento: number;
    distanciaTotal: number;
    tiempoEnMovimiento: number;
    tiempoParado: number;
    violaciones: VelocityViolation[];
    excesosLeves: number;
    excesosModerados: number;
    excesosGraves: number;
    limitesUsados: Record<string, number>;
    velocidadMaximaContexto?: {
        anterior?: { timestamp: string; velocidad: number; lat?: number; lon?: number };
        posterior?: { timestamp: string; velocidad: number; lat?: number; lon?: number };
    };
    analisis_time_ms: number;
}

export interface RouteMetrics {
    puntos: Array<{
        lat: number;
        lon: number;
        speed: number;
        timestamp: string;
    }>;
    eventosEstabilidad: Array<{
        lat: number;
        lon: number;
        tipo: string;
        severidad: string;
        timestamp: string;
        si: number;
    }>;
    eventosVelocidad: Array<{
        lat: number;
        lon: number;
        velocidad: number;
        limite: number;
        exceso: number;
        tipo: string;
        timestamp: string;
    }>;
    bounds: {
        north: number;
        south: number;
        east: number;
        west: number;
    };
    eventosGeocerca?: Array<{ timestamp: string; lat: number; lon: number; [k: string]: unknown }>;
    geocercas?: Array<{ id: string; name: string; polygon?: Array<[number, number]>; type?: string }>;
}

export interface NarrativasMetrics {
    salidas: NarrativeSalida[];
    resumenDia: string[];
    totalSalidas: number;
    totalIntervenciones: number;
}

export interface SummaryMetrics {
    archivos_procesados: number;
    sesiones_detectadas: number;
    sesiones_validas: number;
    sesiones_rechazadas: number;
    incidencias_totales: number;
    excesos_velocidad: number;
    distancia_total_km: number;
    duracion_total_segundos: number;
    velocidad_media_kmh: number;
    velocidad_maxima_kmh: number;
    tiempo_parque: number;
    tiempo_emergencia: number;
    tiempo_incendio: number;
    tiempo_regreso: number;
    tiempo_rotativo: number;
    porcentaje_rotativo: number;
    calidad_general: 'EXCELENTE' | 'BUENA' | 'REGULAR' | 'MALA' | 'ERROR' | 'DESCONOCIDA';
}

export interface ResumenBomberos {
    fecha: string | null;
    vehiculo: string | null;
    calidad: string | null;
    distanciaKm: number;
    velocidadMaxKmh: number;
    velocidadMediaKmh: number;
    tiempoEnMovimientoMin: number;
    tiempoParadoMin: number;
    claves: Array<{ clave: number; nombre: string; minutos: number; porcentaje: number }>;
    excesos: {
        total: number;
        leves: number;
        moderados: number;
        graves: number;
        top: Array<{ hora: string; velocidad: number; limite: number; exceso: number; ubicacion?: string }>;
    };
    estabilidad: {
        totalEventos: number;
        graves: number;
        moderadas: number;
        leves: number;
        top: Array<{ hora: string; tipo: string; severidad: string; si?: number; descripcion?: string }>;
    };
    narrativas: string[];
}

export interface TimelinePoint {
    idx: number;
    tMs: number;
    timestamp: string;
    lat: number;
    lon: number;
    speedKmh: number | null;
    rotativo: 'ON' | 'OFF' | 'UNKNOWN';
    opKey: 0 | 1 | 2 | 3 | 5;
    inGeofence: boolean;
    geofenceId?: string;
    geofenceName?: string;
    geofenceTag?: string | null;
    geofenceEvent?: {
        type: 'ENTER' | 'EXIT';
        geofenceId: string;
        geofenceName?: string;
    };
    stability?: {
        tipo: string;
        severidad: string;
        si?: number;
    };
    speedViolation?: {
        limite: number;
        exceso: number;
        tipoVia?: string;
    };
    accumulatedTimes?: {
        [key: number]: number;
    };
}

export interface DebugMetrics {
    timestamp: string;
    vehicleId: string;
    date: string;
    duration_ms: number;
    debugTrace?: {
        samplePointsInsidePark?: Array<{
            lat: number;
            lon: number;
            timestamp?: string;
            geofenceId?: string;
            inside: boolean;
        }>;
        geofenceMatchStats?: Array<{
            geofenceId: string;
            name: string;
            inside: number;
            total: number;
            percentInside: number;
        }>;
        lonLatOrderDetected?: 'latlon' | 'lonlat' | 'unknown';
        stabilityMatched?: { matched: number; total: number };
        speedViolationMatched?: { matched: number; total: number };
        matchingConfig?: {
            deltaEstabilidadMs: number;
            deltaRotativoMs: number;
            deltaVelocidadMs: number;
        };
    };
    timeline?: TimelinePoint[];
    resumenBomberos?: ResumenBomberos;
    gps: GPSMetrics;
    estabilidad: EstabilidadMetrics;
    rotativo: RotativoMetrics;
    sessions: SessionsMetrics;
    claves: ClavesMetrics;
    incidenciasEstabilidad: IncidenciasEstabilidadMetrics;
    velocidad: VelocidadMetrics;
    ruta: RouteMetrics;
    narrativas: NarrativasMetrics;
    summary: SummaryMetrics;
    warnings: string[];
    errors: string[];
}

