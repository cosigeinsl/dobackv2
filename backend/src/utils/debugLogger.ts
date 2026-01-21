/**
 * 🔍 DEBUG LOGGER - Modo DEBUG Sistemático
 * 
 * Utilidad central para instrumentación de debugging basada en evidencia.
 * Integrado con el sistema de logging de Cursor para análisis de runtime.
 * 
 * @version 1.0
 * @date 2026-01-13
 */

// #region agent log - Configuración
const DEBUG_ENABLED = process.env.DEBUG_MODE === 'true';
const DEBUG_SERVER_ENDPOINT = process.env.DEBUG_SERVER_ENDPOINT || 'http://127.0.0.1:7242/ingest/e7169320-2f0f-4413-89c6-b60dbd32ca52';
const DEBUG_LOG_PATH = process.env.DEBUG_LOG_PATH || '.cursor/debug.log';
// #endregion

export interface DebugLogParams {
    location: string; // Formato: "file.ts:123" o "functionName"
    message: string;
    data?: any;
    hypothesisId?: string; // ID de hipótesis (A, B, C, etc.)
    sessionId?: string; // ID de sesión de debug
    runId?: string; // ID de ejecución (pre-fix, post-fix, etc.)
    timestamp?: number;
}

/**
 * Envía un log de debug al servidor de debug
 * No bloquea la ejecución si falla (fire-and-forget)
 */
function sendToDebugServer(logEntry: DebugLogParams): void {
    if (!DEBUG_ENABLED || !DEBUG_SERVER_ENDPOINT) {
        return;
    }

    try {
        const payload = {
            ...logEntry,
            timestamp: logEntry.timestamp || Date.now(),
            sessionId: logEntry.sessionId || 'debug-session',
            runId: logEntry.runId || 'run1'
        };

        // Enviar de forma asíncrona sin bloquear
        fetch(DEBUG_SERVER_ENDPOINT, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        }).catch(() => {
            // Silenciar errores de red - no queremos que el debug mode afecte la app
        });
    } catch (error) {
        // Silenciar errores - el debug mode nunca debe romper la aplicación
    }
}

/**
 * Función principal para logging de debug
 * 
 * @example
 * ```typescript
 * debugLog({
 *   location: 'UnifiedFileProcessorV2.ts:103',
 *   message: 'Iniciando procesamiento de archivos',
 *   data: { fileCount: 3, organizationId: 'org-123' },
 *   hypothesisId: 'A'
 * });
 * ```
 */
export function debugLog(params: DebugLogParams): void {
    if (!DEBUG_ENABLED) {
        return;
    }

    // Validar parámetros mínimos
    if (!params.location || !params.message) {
        return;
    }

    // Enviar al servidor de debug
    sendToDebugServer(params);
}

/**
 * Helper para crear logs de entrada de función
 */
export function debugLogEntry(
    location: string,
    functionName: string,
    params?: Record<string, any>,
    hypothesisId?: string
): void {
    debugLog({
        location: `${location}:${functionName}`,
        message: `Function entry: ${functionName}`,
        data: params,
        hypothesisId
    });
}

/**
 * Helper para crear logs de salida de función
 */
export function debugLogExit(
    location: string,
    functionName: string,
    returnValue?: any,
    hypothesisId?: string
): void {
    debugLog({
        location: `${location}:${functionName}`,
        message: `Function exit: ${functionName}`,
        data: { returnValue },
        hypothesisId
    });
}

/**
 * Helper para crear logs de valores antes de operación crítica
 */
export function debugLogBefore(
    location: string,
    operation: string,
    values: Record<string, any>,
    hypothesisId?: string
): void {
    debugLog({
        location,
        message: `Before ${operation}`,
        data: values,
        hypothesisId
    });
}

/**
 * Helper para crear logs de valores después de operación crítica
 */
export function debugLogAfter(
    location: string,
    operation: string,
    values: Record<string, any>,
    hypothesisId?: string
): void {
    debugLog({
        location,
        message: `After ${operation}`,
        data: values,
        hypothesisId
    });
}

/**
 * Helper para crear logs de rama de ejecución (if/else)
 */
export function debugLogBranch(
    location: string,
    branch: string,
    condition: any,
    hypothesisId?: string
): void {
    debugLog({
        location,
        message: `Branch: ${branch}`,
        data: { condition },
        hypothesisId
    });
}

/**
 * Helper para crear logs de error/edge case
 */
export function debugLogError(
    location: string,
    error: Error | string,
    context?: Record<string, any>,
    hypothesisId?: string
): void {
    debugLog({
        location,
        message: `Error/Edge case: ${typeof error === 'string' ? error : error.message}`,
        data: {
            error: typeof error === 'string' ? error : error.message,
            stack: typeof error === 'object' ? error.stack : undefined,
            ...context
        },
        hypothesisId
    });
}

/**
 * Verifica si el modo DEBUG está habilitado
 */
export function isDebugModeEnabled(): boolean {
    return DEBUG_ENABLED;
}

/**
 * Obtiene la configuración del modo DEBUG (para logging/información)
 */
export function getDebugConfig(): {
    enabled: boolean;
    serverEndpoint: string | null;
    logPath: string;
} {
    return {
        enabled: DEBUG_ENABLED,
        serverEndpoint: DEBUG_ENABLED ? DEBUG_SERVER_ENDPOINT : null,
        logPath: DEBUG_LOG_PATH
    };
}
