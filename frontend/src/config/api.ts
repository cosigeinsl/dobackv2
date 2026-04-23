/**
 * Configuración de API para DobackSoft
 * Centraliza todas las URLs y configuraciones de endpoints
 */

import { logger } from '../utils/logger';

/** Env seguro para Node (tests) donde import.meta.env puede ser undefined */
const safeEnv = (): Record<string, unknown> => {
    if (typeof import.meta !== 'undefined' && import.meta.env) return import.meta.env as Record<string, unknown>;
    return typeof process !== 'undefined' ? process.env as Record<string, unknown> : {};
};

// Configuración base de la API
// En producción, usar rutas relativas para que funcione con el proxy de Apache2
// En desarrollo, usar localhost:9998
const getApiBaseUrl = (): string => {
    const env = safeEnv();
    // Si hay una variable de entorno explícita, usarla
    if (env?.VITE_API_URL) {
        return String(env.VITE_API_URL);
    }
    // En producción (cuando se accede desde el servidor), usar rutas relativas
    if (env?.PROD || (typeof window !== 'undefined' && window.location.hostname !== 'localhost')) {
        return ''; // Rutas relativas - el proxy de Apache2 manejará /api
    }
    // En desarrollo local o Node (tests), usar localhost
    return 'http://localhost:9998';
};

const API_BASE_URL = getApiBaseUrl();

/** URL base para WebSocket (ws:// o wss://) derivada de la API */
const getWsBaseUrl = (): string => {
    const env = safeEnv();
    if (env?.PROD || (typeof window !== 'undefined' && window.location.hostname !== 'localhost')) {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        return `${protocol}//${window.location.host}`;
    }
    return 'ws://localhost:9998';
};

/** @deprecated Use API_CONFIG.BASE_URL */
export const API_URL = API_BASE_URL;
const API_TIMEOUT = parseInt((safeEnv().VITE_API_TIMEOUT as string) || '30000', 10);

// Endpoints del dashboard
export const DASHBOARD_ENDPOINTS = {
    METRICS: `${API_BASE_URL}/api/dashboard/metrics`,
    VEHICLES: `${API_BASE_URL}/api/dashboard/vehicles`,
    ALARMS: `${API_BASE_URL}/api/dashboard/alarms`,
    STATS: `${API_BASE_URL}/api/dashboard/stats`,
} as const;

// Endpoints de estabilidad
export const STABILITY_ENDPOINTS = {
    /** Regeneración global de eventos (todas las sesiones). Backend: `POST /api/admin/regenerate-all-events` (ADMIN/MANAGER + requireOrg). */
    REGENERATE_ALL: `${API_BASE_URL}/api/admin/regenerate-all-events`,
    SESSIONS: `${API_BASE_URL}/api/stability/sessions`,
    EVENTS: `${API_BASE_URL}/api/stability/events`,
    SESSION_DATA: (sessionId: string) => `${API_BASE_URL}/api/stability/session/${sessionId}/data`,
    SESSION_EVENTS: (sessionId: string) => `${API_BASE_URL}/api/stability/sessions/${sessionId}/events`,
    EXPORT_SESSION_PDF: (sessionId: string) => `${API_BASE_URL}/api/stability/export/${sessionId}`,
    REGENERATE_EVENTS: (sessionId: string) => `${API_BASE_URL}/api/stability/sessions/${sessionId}/regenerate-events`,
} as const;

// Endpoints de analítica
export const ANALYTICS_ENDPOINTS = {
    TRENDS: `${API_BASE_URL}/api/analytics/trends`,
} as const;

// Endpoints del validador forense de sesiones (ADMIN — cruza archivos raw con BD)
export const FORENSICS_ENDPOINTS = {
    LIST: `${API_BASE_URL}/api/admin/forensics/files/list`,
    READ: `${API_BASE_URL}/api/admin/forensics/files/read`,
    ANALYZE: `${API_BASE_URL}/api/admin/forensics/analyze`,
    HEADERS: `${API_BASE_URL}/api/admin/forensics/headers`,
    RAW_BY_TIMESTAMP: `${API_BASE_URL}/api/admin/forensics/raw-by-timestamp`,
    MANUAL_ANALYZE: `${API_BASE_URL}/api/admin/forensics/manual/analyze`,
    MANUAL_SAVE: `${API_BASE_URL}/api/admin/forensics/manual/save`,
    MANUAL_TESTS: `${API_BASE_URL}/api/admin/forensics/manual/tests`,
    MANUAL_TEST_BY_ID: (id: string) => `${API_BASE_URL}/api/admin/forensics/manual/tests/${id}`,
    MANUAL_TEST_GT: (id: string) => `${API_BASE_URL}/api/admin/forensics/manual/tests/${id}/ground-truth`,
    MANUAL_TEST_REANALYZE: (id: string) => `${API_BASE_URL}/api/admin/forensics/manual/tests/${id}/reanalyze`,
    /** Catálogo de tipos de evento con reglas, umbrales y taxonomía canónica (ADMIN). */
    EVENT_CATALOG: `${API_BASE_URL}/api/admin/forensics/event-catalog`,
} as const;

// Endpoints de reportes
export const REPORTS_ENDPOINTS = {
    GENERATE_PDF: `${API_BASE_URL}/api/reports/generate-pdf`,
    DOWNLOAD_PDF: `${API_BASE_URL}/api/reports/download-pdf`,
    DASHBOARD_PDF: `${API_BASE_URL}/api/reports/dashboard-pdf`,
    SPEED_ANALYSIS_PDF: `${API_BASE_URL}/api/reports/speed-analysis-pdf`,
    EVENTS_PDF: `${API_BASE_URL}/api/reports/events-pdf`,
    KPIS_PDF: `${API_BASE_URL}/api/reports/kpis-pdf`,
    HISTORY: `${API_BASE_URL}/api/reports/history`,
    GENERATE: `${API_BASE_URL}/api/reports/generate`,
    BY_ID_DOWNLOAD: (id: string) => `${API_BASE_URL}/api/reports/${id}/download`,
    BY_ID_RETRY: (id: string) => `${API_BASE_URL}/api/reports/${id}/retry`,
    BY_ID_FILE: (id: string) => `${API_BASE_URL}/api/reports/${id}/file`,
    /** Reporte organizacional: vehículos con incidencias de estabilidad y velocidad (from/to: YYYY-MM-DD, severity: all|moderada_grave|grave) */
    ORG_VEHICLES_INCIDENTS: (from: string, to: string, severity?: 'all' | 'moderada_grave' | 'grave') =>
        `${API_BASE_URL}/api/reports/org-vehicles-incidents?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${severity && severity !== 'all' ? `&severity=${encodeURIComponent(severity)}` : ''}`,
    /** Laboratorio: comparar métodos de cálculo de duración de velocidad (pointByPoint=true incluye Método F desde GPS) */
    ORG_VEHICLES_INCIDENTS_LAB: (from: string, to: string, pointByPoint?: boolean) =>
        `${API_BASE_URL}/api/reports-lab/org-vehicles-incidents?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}${pointByPoint ? '&pointByPoint=true' : ''}`,
    /** PDF Engine v2 */
    V2_BASE: `${API_BASE_URL}/api/v2/reports`,
    V2_SESSION_PDF: (sessionId: string) => `${API_BASE_URL}/api/v2/reports/session/${sessionId}/pdf`,
    V2_COMPARISON_PDF: `${API_BASE_URL}/api/v2/reports/comparison/pdf`,
    V2_DASHBOARD_PDF: `${API_BASE_URL}/api/v2/reports/dashboard/pdf`,
    V2_SPEED_PDF: `${API_BASE_URL}/api/v2/reports/speed/pdf`,
    V2_BLACKSPOTS_PDF: `${API_BASE_URL}/api/v2/reports/blackspots/pdf`,
    V2_KPIS_PDF: `${API_BASE_URL}/api/v2/reports/kpis/pdf`,
    V2_EVENTS_PDF: `${API_BASE_URL}/api/v2/reports/events/pdf`,
    /** Processing reports */
    PROCESSING_LATEST: `${API_BASE_URL}/api/processing-reports/latest`,
    PROCESSING_STATUS: (reportId: string) => `${API_BASE_URL}/api/processing-reports/status/${reportId}`,
} as const;

// Endpoints de control de dispositivos
export const DEVICE_ENDPOINTS = {
    STATUS: `${API_BASE_URL}/api/devices/status`,
    FILE_UPLOADS: `${API_BASE_URL}/api/devices/file-uploads`,
} as const;

// Endpoints de geocercas
export const GEOFENCE_ENDPOINTS = {
    LIST: `${API_BASE_URL}/api/geofences`,
    BY_ID: (id: string) => `${API_BASE_URL}/api/geofences/${id}`,
    IMPORT_RADAR: `${API_BASE_URL}/api/geofences/import-radar`,
    EVENTS_BY_VEHICLE: (vehicleId: string) => `${API_BASE_URL}/api/geofences/events/${vehicleId}`,
} as const;

// Endpoints de KPIs y telemetría (usados por useFilteredData y useOptimizedDataFetching)
export const KPI_ENDPOINTS = {
    SUMMARY: `${API_BASE_URL}/api/kpis/summary`,
    ADVANCED: `${API_BASE_URL}/api/kpi/advanced`,
    PROCESSING_STATS: `${API_BASE_URL}/api/processing/stats`,
    MAP_DATA: (mapType: 'heatmap' | 'speed' | 'geofences') => `${API_BASE_URL}/api/maps/${mapType}`,
} as const;

export const TELEMETRY_ENDPOINTS = {
    DATA: `${API_BASE_URL}/api/telemetry/data`,
    EVENTS: `${API_BASE_URL}/api/events`,
    EXPORT_SESSION_PDF: (sessionId: string) => `${API_BASE_URL}/api/telemetry/v2/sessions/${sessionId}/export/pdf`,
} as const;

// Endpoints de velocidad
export const SPEED_ENDPOINTS = {
    VIOLATIONS: `${API_BASE_URL}/api/speed/violations`,
    CRITICAL_ZONES: `${API_BASE_URL}/api/speed/critical-zones`,
    /** Bootstrap: violations + stats + summary + criticalZones en una respuesta */
    SUMMARY: `${API_BASE_URL}/api/speed/summary`,
    /** Limpia caché de violaciones (útil tras regenerar) */
    CLEAR_CACHE: `${API_BASE_URL}/api/speed/clear-cache`,
} as const;

// Endpoints de puntos negros
export const HOTSPOT_ENDPOINTS = {
    CRITICAL_POINTS: `${API_BASE_URL}/api/hotspots/critical-points`,
    RANKING: `${API_BASE_URL}/api/hotspots/ranking`,
} as const;

// Endpoints de sesiones (borrado canónico en producto: DELETE `${BY_ID}/:id` — ver sessionService.deleteSession)
export const SESSION_ENDPOINTS = {
    BY_ID: `${API_BASE_URL}/api/sessions`,
    RANKING: `${API_BASE_URL}/api/sessions/ranking`,
    EVENTS_SUMMARY: `${API_BASE_URL}/api/sessions/events-summary`,
} as const;

/**
 * Subida manual / masiva (pipeline unificado).
 * Ver docs/plans/2026-03-18-fase2-map-consumidores-subida.md
 *
 * Nota: `POST /api/sesion/upload` y `DELETE /api/sesion/:id` existen en backend; en frontend no había consumidores
 * de constantes dedicadas — subida producto → **UNIFIED**; borrado sesión → **SESSION_ENDPOINTS.BY_ID** (`sessionService.deleteSession`).
 */
export const UPLOAD_ENDPOINTS = {
    UNIFIED: `${API_BASE_URL}/api/upload-unified/unified`,
    MASS_MULTIPLE: `${API_BASE_URL}/api/mass-upload/upload-multiple`,
    SESION_SEARCH_RELATED: `${API_BASE_URL}/api/sesion/search-related-files`,
    SESION_DOWNLOAD_FILE: (filePath: string) =>
        `${API_BASE_URL}/api/sesion/download-file?path=${encodeURIComponent(filePath)}`,
    PROCESS_ALL_CMADRID: `${API_BASE_URL}/api/admin/process-all-cmadrid`,
} as const;

const UPLOADS_API_BASE = `${API_BASE_URL}/api/uploads`;

/** Cola por lotes, patrones FTP, asistente vehículo (`UploadsAPI`) */
export const UPLOADS_API_ENDPOINTS = {
    BATCHES: `${UPLOADS_API_BASE}/batches`,
    BATCH: (batchId: string) => `${UPLOADS_API_BASE}/batches/${batchId}`,
    BATCH_START: (batchId: string) => `${UPLOADS_API_BASE}/batches/${batchId}/start`,
    BATCH_CANCEL: (batchId: string) => `${UPLOADS_API_BASE}/batches/${batchId}/cancel`,
    BATCH_PROGRESS: (batchId: string) => `${UPLOADS_API_BASE}/batches/${batchId}/progress`,
    BATCH_FILE_RETRY: (batchId: string, fileId: string) =>
        `${UPLOADS_API_BASE}/batches/${batchId}/files/${fileId}/retry`,
    BATCH_FILE_DISCARD: (batchId: string, fileId: string) =>
        `${UPLOADS_API_BASE}/batches/${batchId}/files/${fileId}/discard`,
    STATS: `${UPLOADS_API_BASE}/stats`,
    SETTINGS: `${UPLOADS_API_BASE}/settings`,
    PATTERNS: `${UPLOADS_API_BASE}/patterns`,
    PATTERN: (patternId: string) => `${UPLOADS_API_BASE}/patterns/${patternId}`,
    VEHICLE_ASSISTANT: `${UPLOADS_API_BASE}/vehicle-assistant`,
    VEHICLE_ASSISTANT_CREATE: `${UPLOADS_API_BASE}/vehicle-assistant/create`,
    TEST_FTP: `${UPLOADS_API_BASE}/test-ftp`,
    SCAN_LOCAL: `${UPLOADS_API_BASE}/scan-local`,
};

// Endpoints de IA
export const AI_ENDPOINTS = {
    EXPLANATIONS: `${API_BASE_URL}/api/ai/explanations`,
    STATS: `${API_BASE_URL}/api/ai/stats`,
    PATTERNS: `${API_BASE_URL}/api/ai/patterns`,
    SUGGESTIONS_VEHICLES: `${API_BASE_URL}/api/ai/suggestions/vehicles`,
    CHAT_MESSAGES: (sessionId: string) => `${API_BASE_URL}/api/ai/chat/sessions/${sessionId}/messages`,
    SUGGESTION_EXPLAIN: (suggestionId: string) => `${API_BASE_URL}/api/ai/suggestions/${suggestionId}/explain`,
} as const;

// Endpoints de geocoding
export const GEOCODING_ENDPOINTS = {
    REVERSE: `${API_BASE_URL}/api/geocoding/reverse`,
    REVERSE_BATCH: `${API_BASE_URL}/api/geocoding/reverse-batch`,
} as const;

// Endpoints de informes de formación (visor, comparador)
export const FORMATION_REPORT_ENDPOINTS = {
    GENERATE: `${API_BASE_URL}/api/formacion/reports/generate`,
} as const;

// Endpoints del módulo Training (kiosk, alumno, instructor)
export const TRAINING_ENDPOINTS = {
    HEALTH: `${API_BASE_URL}/api/training/health`,
    AUTH_START: `${API_BASE_URL}/api/training/auth/start`,
    AUTH_RFID: `${API_BASE_URL}/api/training/auth/rfid`,
    AUTH_REFRESH: `${API_BASE_URL}/api/training/auth/refresh`,
    AUTH_DEV_LOGIN: `${API_BASE_URL}/api/training/auth/dev-login`,
    ME: `${API_BASE_URL}/api/training/me`,
    STUDENT_ROUTES: `${API_BASE_URL}/api/training/student/routes`,
    STUDENT_SESSIONS_START: `${API_BASE_URL}/api/training/student/sessions/start`,
    STUDENT_SESSIONS_FINISH: (id: string) => `${API_BASE_URL}/api/training/student/sessions/${id}/finish`,
    INSTRUCTOR_STUDENTS: `${API_BASE_URL}/api/training/instructor/students`,
    INSTRUCTOR_STUDENT_DETAIL: (id: string) => `${API_BASE_URL}/api/training/instructor/students/${id}`,
    INSTRUCTOR_SESSIONS_LIST: `${API_BASE_URL}/api/training/instructor/sessions`,
    INSTRUCTOR_SESSION_SUMMARY: (id: string) => `${API_BASE_URL}/api/training/instructor/sessions/${id}/summary`,
    INSTRUCTOR_SESSION_EXAM_RESULT: (id: string) => `${API_BASE_URL}/api/training/instructor/sessions/${id}/exam-result`,
    INSTRUCTOR_SESSION_PDF: (id: string) => `${API_BASE_URL}/api/training/instructor/sessions/${id}/pdf`,
    INSTRUCTOR_SESSION_PDF_DOWNLOAD: (id: string, fileName: string) =>
        `${API_BASE_URL}/api/training/instructor/sessions/${id}/pdf/download?fileName=${encodeURIComponent(fileName)}`,
    INSTRUCTOR_SESSION_INVALIDATE: (id: string) => `${API_BASE_URL}/api/training/instructor/sessions/${id}/invalidate`,
    SESSION_GPS_TRACK: (id: string) => `${API_BASE_URL}/api/training/sessions/${id}/gps-track`,
    SESSION_METRICS: (id: string) => `${API_BASE_URL}/api/training/sessions/${id}/metrics`,
    SESSION_EVENTS: (id: string) => `${API_BASE_URL}/api/training/sessions/${id}/events`,
    ADMIN_SESSION_REPROCESS: (id: string) => `${API_BASE_URL}/api/training/admin/sessions/${id}/reprocess`,
    ADMIN_SESSION_VALIDATE: (id: string) => `${API_BASE_URL}/api/training/admin/sessions/${id}/validate`,
    ADMIN_AUDIT_LOG: `${API_BASE_URL}/api/training/admin/audit-log`,
    ADMIN_VEHICLES: `${API_BASE_URL}/api/training/admin/vehicles`,
    ADMIN_ROUTES: `${API_BASE_URL}/api/training/admin/routes`,
    ADMIN_ROUTE: (id: string) => `${API_BASE_URL}/api/training/admin/routes/${id}`,
    ADMIN_USERS: `${API_BASE_URL}/api/training/admin/users`,
    ADMIN_USER: (id: string) => `${API_BASE_URL}/api/training/admin/users/${id}`,
    ADMIN_USER_VEHICLE: (id: string) => `${API_BASE_URL}/api/training/admin/users/${id}/vehicle`,
    ADMIN_RFID: `${API_BASE_URL}/api/training/admin/rfid`,
    ADMIN_RFID_CARD: (id: string) => `${API_BASE_URL}/api/training/admin/rfid/${id}`,
    ADMIN_SESSIONS_UNASSIGNED: `${API_BASE_URL}/api/training/admin/sessions/unassigned`,
    ADMIN_SESSION_ASSIGN: (id: string) => `${API_BASE_URL}/api/training/admin/sessions/${id}/assign`,
    ADMIN_UPLOAD: `${API_BASE_URL}/api/training/admin/upload`,
    ADMIN_KIOSKS: `${API_BASE_URL}/api/training/admin/kiosks`,
    ADMIN_KIOSK: (id: string) => `${API_BASE_URL}/api/training/admin/kiosks/${id}`,
    ADMIN_EXAM_CONFIG: `${API_BASE_URL}/api/training/admin/exam-config`,
    ADMIN_KIOSK_REPAIR: (id: string) => `${API_BASE_URL}/api/training/admin/kiosks/${id}/repair`,
} as const;

// Endpoints de ingesta automática
export const INGESTION_ENDPOINTS = {
    SUMMARY: `${API_BASE_URL}/api/ingestion/summary`,
    JOBS: `${API_BASE_URL}/api/ingestion/jobs`,
    DAILY_SUMMARY: (date: string) => `${API_BASE_URL}/api/ingestion/daily-summary?date=${encodeURIComponent(date)}`,
    FILEWATCHER_STATUS: `${API_BASE_URL}/api/ingestion/filewatcher/status`,
    FILEWATCHER_START: `${API_BASE_URL}/api/ingestion/filewatcher/start`,
    FILEWATCHER_STOP: `${API_BASE_URL}/api/ingestion/filewatcher/stop`,
    DELETE_VEHICLE_ALL_DATA: `${API_BASE_URL}/api/ingestion/delete-vehicle-all-data`,
    SCAN: `${API_BASE_URL}/api/ingestion/scan`,
    PROCESS: `${API_BASE_URL}/api/ingestion/process`,
    FORCE_RESCAN: `${API_BASE_URL}/api/ingestion/force-rescan`,
    FIX_PENDING: `${API_BASE_URL}/api/ingestion/fix-pending`,
    REGENERATE_ALL: `${API_BASE_URL}/api/ingestion/regenerate-all`,
    /** Misma tubería que REGENERATE_ALL: eventos estabilidad + violaciones + KPIs */
    REGENERATE_STABILITY_FULL: `${API_BASE_URL}/api/ingestion/regenerate-stability-full`,
    REGENERATE_EVENTS: `${API_BASE_URL}/api/ingestion/regenerate-events`,
    /** Regenerar eventos de estabilidad de una sesión (force=true para sobrescribir) */
    REGENERATE_SESSION_EVENTS: (sessionId: string) => `${API_BASE_URL}/api/generate-events/session/${sessionId}`,
    BACKUP_DB: `${API_BASE_URL}/api/ingestion/backup-db`,
    PURGE_ALL_DATA: `${API_BASE_URL}/api/ingestion/purge-all-data`,
    PIPELINE_STATUS: `${API_BASE_URL}/api/ingestion/pipeline-status`,
    FILE_TRAIL: (jobId: string) => `${API_BASE_URL}/api/ingestion/file-trail/${jobId}`,
    EXPECTED_VS_ACTUAL: `${API_BASE_URL}/api/ingestion/expected-vs-actual`,
} as const;

// Mission Control — Admin governance dashboard
export const MISSION_CONTROL_ENDPOINTS = {
    STATUS: `${API_BASE_URL}/api/admin/mission-control`,
} as const;

// Modo mantenimiento del sistema (GET público, PUT solo ADMIN)
export const MAINTENANCE_MODE_ENDPOINTS = {
    GET: `${API_BASE_URL}/api/system/maintenance-mode`,
    SET: `${API_BASE_URL}/api/admin/maintenance-mode`,
} as const;

// Endpoints de autenticación y utilidades de administración (solo DEV)
export const AUTH_ENDPOINTS = {
    LOGIN: `${API_BASE_URL}/api/auth/login`,
    LOGOUT: `${API_BASE_URL}/api/auth/logout`,
    ME: `${API_BASE_URL}/api/auth/me`,
    CREATE_SUPER_ADMIN: `${API_BASE_URL}/api/auth/create-superadmin`,
    /** @deprecated Fallback para versión legacy sin prefijo /api */
    CREATE_SUPER_ADMIN_LEGACY: `${API_BASE_URL}/create-superadmin`,
    CREATE_TEST_ORG: `${API_BASE_URL}/api/auth/create-test-organization`,
} as const;

// Configuración de headers por defecto
export const DEFAULT_HEADERS = {
    'Content-Type': 'application/json',
} as const;

// Configuración completa de la API
export const API_CONFIG = {
    BASE_URL: API_BASE_URL,
    WS_BASE_URL: getWsBaseUrl(),
    TIMEOUTS: {
        REQUEST: API_TIMEOUT,
        AUTH: 10000, // 10 segundos para autenticación
        UPLOAD: 300000, // 5 minutos para uploads
        REPORT_PDF: 900000, // 15 minutos para reportes PDF (Método G, muchos vehículos/sesiones)
    },
    RETRY: {
        DELAY: 1000, // 1 segundo entre reintentos
        MAX_ATTEMPTS: 3,
    },
    HEADERS: {
        'Content-Type': 'application/json',
    },
} as const;

// Función helper para crear headers con autenticación
export const createAuthHeaders = (token: string) => ({
    ...DEFAULT_HEADERS,
    'Authorization': `Bearer ${token}`,
});

// Función helper para headers con token de Training (training_token)
export const createTrainingAuthHeaders = (token: string) => ({
    ...DEFAULT_HEADERS,
    'Authorization': `Bearer ${token}`,
});

/** Solo Authorization (para FormData donde el browser gestiona Content-Type) */
export const createTrainingAuthHeadersForFormData = (token: string) => ({
    'Authorization': `Bearer ${token}`,
});

/** URL fallback para navegación cuando la ruta no tiene routeUrl (Training Student) */
export const DEFAULT_NAVIGATION_URL = 'https://maps.google.com';

/** Placeholder para input URL navegación (Admin Rutas) */
export const ROUTE_URL_PLACEHOLDER = 'https://maps.google.com/...';

/** URLs Leaflet/OSM para Training Session Viewer (estándar CDN) */
export const TRAINING_MAP_CONFIG = {
    TILE_URL: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    TILE_ATTRIBUTION: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    MARKER_ICON: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon.png',
    MARKER_ICON_RETINA: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-icon-2x.png',
    MARKER_SHADOW: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.7.1/images/marker-shadow.png',
} as const;

/** localStorage keys para Training auth — exportados para evitar duplicación en TrainingAuthContext */
export const TRAINING_TOKEN_STORAGE_KEY = 'training_token';
export const TRAINING_REFRESH_TOKEN_STORAGE_KEY = 'training_refresh_token';

/** Intenta refrescar el access token de Training usando el refresh token guardado.
 * Actualiza localStorage y despacha 'trainingTokenRefreshed' para sincronizar React state.
 * Retorna el nuevo access token o null si falló. */
async function _tryRefreshTrainingToken(): Promise<string | null> {
    if (typeof window === 'undefined') return null;
    const refreshToken = localStorage.getItem(TRAINING_REFRESH_TOKEN_STORAGE_KEY);
    if (!refreshToken) return null;
    try {
        const res = await fetch(TRAINING_ENDPOINTS.AUTH_REFRESH, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ refreshToken }),
        });
        if (!res.ok) return null;
        const data = await res.json() as { token: string; refreshToken?: string };
        localStorage.setItem(TRAINING_TOKEN_STORAGE_KEY, data.token);
        if (data.refreshToken) localStorage.setItem(TRAINING_REFRESH_TOKEN_STORAGE_KEY, data.refreshToken);
        window.dispatchEvent(new CustomEvent('trainingTokenRefreshed', { detail: { token: data.token } }));
        return data.token;
    } catch {
        return null;
    }
}

/** fetch con timeout y retry para Training API.
 * En errores de red reintenta automáticamente.
 * En respuesta 401, intenta refrescar el access token y reintenta la request original una vez. */
export async function trainingFetch(
    url: string,
    options: RequestInit & { timeout?: number; _isTokenRefreshRetry?: boolean } = {}
): Promise<Response> {
    const { timeout = API_CONFIG.TIMEOUTS.REQUEST, _isTokenRefreshRetry = false, ...fetchOptions } = options;
    let lastError: unknown;
    for (let attempt = 1; attempt <= API_CONFIG.RETRY.MAX_ATTEMPTS; attempt++) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), timeout);
        try {
            const res = await fetch(url, {
                ...fetchOptions,
                signal: controller.signal,
            });
            clearTimeout(timeoutId);
            // En 401, intentar refrescar token y reintentar una vez
            if (res.status === 401 && !_isTokenRefreshRetry) {
                const newToken = await _tryRefreshTrainingToken();
                if (newToken) {
                    const existingHeaders = (fetchOptions.headers ?? {}) as Record<string, string>;
                    const updatedHeaders = { ...existingHeaders, Authorization: `Bearer ${newToken}` };
                    return trainingFetch(url, { ...options, headers: updatedHeaders, _isTokenRefreshRetry: true, timeout });
                }
            }
            return res;
        } catch (err) {
            clearTimeout(timeoutId);
            lastError = err;
            const isRetryable =
                err instanceof Error &&
                (err.name === 'AbortError' || err.message?.includes('fetch') || err.message?.includes('network'));
            if (attempt < API_CONFIG.RETRY.MAX_ATTEMPTS && isRetryable) {
                await new Promise((r) => setTimeout(r, API_CONFIG.RETRY.DELAY * attempt));
            } else {
                throw err;
            }
        }
    }
    throw lastError;
}

// Función helper para crear headers con organización
export const createOrgHeaders = (token: string, organizationId: string) => ({
    ...DEFAULT_HEADERS,
    'Authorization': `Bearer ${token}`,
    'X-Organization-ID': organizationId,
});

// Configuración de proveedores de mapas
const env = safeEnv();
// Endpoints del Command Center (mapa en tiempo real, flota)
export const COMMAND_CENTER_ENDPOINTS = {
    FLEET: `${API_BASE_URL}/api/command-center/fleet`,
    POSITIONS: `${API_BASE_URL}/api/command-center/positions`,
    VEHICLE: (id: string) => `${API_BASE_URL}/api/command-center/vehicle/${id}`,
    STATUS: `${API_BASE_URL}/api/command-center/status`,
    WS: `${getWsBaseUrl()}/ws/command-center`,
} as const;

export const MAP_CONFIG = {
    TOMTOM_KEY: (env.VITE_TOMTOM_API_KEY as string) || '',
    RADAR_KEY: (env.VITE_RADAR_API_KEY as string) || '',
    GOOGLE_MAPS_KEY: (env.VITE_GOOGLE_MAPS_API_KEY as string) || '',
} as const;

/**
 * Devuelve la URL de tiles de TomTom a través del proxy del backend.
 * El backend añade la API key — el frontend NO expone la clave.
 * Proxy: GET /api/telemetry/v2/tomtom/tiles/:style/:z/:x/:y
 */
export const getTomTomTileUrl = (style = 'basic'): string => {
    return `${API_BASE_URL}/api/telemetry/v2/tomtom/tiles/${style}/{z}/{x}/{y}`;
};

// Configuración de Google Maps APIs
export const GOOGLE_MAPS_CONFIG = {
    API_KEY: (env.VITE_GOOGLE_MAPS_API_KEY as string) || '',

    // Endpoints de Google Maps APIs
    ROUTES_API: 'https://routes.googleapis.com/directions/v2:computeRoutes',
    ROADS_API: 'https://roads.googleapis.com/v1/snapToRoads',
    GEOCODING_API: 'https://maps.googleapis.com/maps/api/geocode/json',
    REVERSE_GEOCODING_API: 'https://maps.googleapis.com/maps/api/geocode/json',
    ELEVATION_API: 'https://maps.googleapis.com/maps/api/elevation/json',
    PLACES_API: 'https://places.googleapis.com/v1/places',
    PLACES_NEARBY_API: 'https://places.googleapis.com/v1/places:searchNearby',
    DISTANCE_MATRIX_API: 'https://maps.googleapis.com/maps/api/distancematrix/json',

    // Configuraciones por defecto
    LANGUAGE: 'es',
    REGION: 'ES',

    // Límites de rate limiting (requests por segundo)
    RATE_LIMITS: {
        GEOCODING: 50,  // 50 req/s
        ROUTES: 100,    // 100 req/s
        ROADS: 200,     // 200 req/s
        ELEVATION: 100, // 100 req/s
        PLACES: 100,    // 100 req/s
    },

    // Cache TTL (en milisegundos)
    CACHE_TTL: {
        GEOCODING: 7 * 24 * 60 * 60 * 1000,  // 7 días
        ROUTES: 24 * 60 * 60 * 1000,          // 1 día
        ROADS: 24 * 60 * 60 * 1000,           // 1 día
        ELEVATION: 30 * 24 * 60 * 60 * 1000,  // 30 días (datos estáticos)
        PLACES: 7 * 24 * 60 * 60 * 1000,      // 7 días
    },
} as const;