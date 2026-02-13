/**
 * 🎨 MÓDULO UNIFICADO DE SEVERIDAD
 * 
 * Centraliza toda la lógica de clasificación y normalización de severidades.
 * 
 * UMBRALES DE SEVERIDAD (FUENTE ÚNICA DE VERDAD):
 *   - SI <= 0.20 → GRAVE
 *   - 0.20 < SI <= 0.35 → MODERADA
 *   - 0.35 < SI <= 0.50 → LEVE
 *   - SI > 0.50 → Sin evento (null)
 */

import { createLogger } from './logger';

const logger = createLogger('severity');

// ============================================================================
// ENUM DE SEVERIDAD (FUENTE ÚNICA DE VERDAD)
// ============================================================================

/**
 * Enum de severidades (valores únicos permitidos)
 */
export enum Severity {
    LEVE = 'LEVE',
    MODERADA = 'MODERADA',
    GRAVE = 'GRAVE'
}

// ============================================================================
// CONSTANTES DE SEVERIDAD
// ============================================================================

export const SEVERITY_THRESHOLDS = {
    /** SI menor o igual a este valor es GRAVE */
    GRAVE_MAX: 0.20,
    /** SI menor o igual a este valor (y mayor que GRAVE_MAX) es MODERADA */
    MODERADA_MAX: 0.35,
    /** SI menor o igual a este valor (y mayor que MODERADA_MAX) es LEVE */
    LEVE_MAX: 0.50
} as const;

/**
 * Configuración de severidades para UI
 * - color: Código hexadecimal para UI
 * - threshold: Umbral de SI para esta severidad
 * - label: Etiqueta para mostrar
 * - priority: Prioridad numérica (mayor = más grave)
 */
export const SEVERITY_CONFIG = {
    [Severity.LEVE]: {
        color: '#FCD34D',      // Amarillo
        bgColor: '#FEF3C7',
        threshold: SEVERITY_THRESHOLDS.LEVE_MAX,
        label: 'Leve',
        priority: 1,
        icon: '🟡'
    },
    [Severity.MODERADA]: {
        color: '#FB923C',      // Naranja
        bgColor: '#FED7AA',
        threshold: SEVERITY_THRESHOLDS.MODERADA_MAX,
        label: 'Moderada',
        priority: 2,
        icon: '🟠'
    },
    [Severity.GRAVE]: {
        color: '#EF4444',      // Rojo
        bgColor: '#FEE2E2',
        threshold: SEVERITY_THRESHOLDS.GRAVE_MAX,
        label: 'Grave',
        priority: 3,
        icon: '🔴'
    }
} as const;

// ============================================================================
// TIPOS
// ============================================================================

export type NormalizedSeverity = 'GRAVE' | 'MODERADA' | 'LEVE';
export type NormalizedSeverityLower = 'grave' | 'moderada' | 'leve';

// ============================================================================
// FUNCIONES DE NORMALIZACIÓN
// ============================================================================

/**
 * Normaliza el valor de SI que puede venir en diferentes formatos
 * @param rawSi - Valor raw del SI (puede ser 0.009, 0.9, 90, etc.)
 * @returns SI normalizado entre 0 y 1, o null si es inválido
 */
export function normalizeSI(rawSi: unknown): number | null {
    if (rawSi === null || rawSi === undefined) return null;
    
    const value = Number(rawSi);
    if (!Number.isFinite(value) || value < 0) return null;

    // ✅ CORRECCIÓN: Valores almacenados como porcentajes (90 → 0.9) - verificar PRIMERO
    if (value > 1 && value <= 120) {
        return Math.min(Math.max(value / 100, 0), 1);
    }

    // ✅ CORRECCIÓN: Valores muy pequeños (0.009) pueden ser SI reales graves, NO escalar automáticamente
    // Solo escalar si el valor escalado tiene sentido (ej: 0.009 → 0.9 solo si 0.9 es un SI válido)
    // Pero si 0.009 es un SI real (muy grave), NO escalar
    // Por ahora, NO escalar valores pequeños - usar directamente
    // Si el valor está en [0, 1], usarlo directamente
    if (value >= 0 && value <= 1) {
        return value;
    }

    // Si está fuera de rango, clamp a [0, 1]
    return Math.min(Math.max(value, 0), 1);
}

/**
 * Clasifica la severidad de un evento usando SI como fuente primaria
 * Esta es la función CANÓNICA que debe usarse en toda la aplicación
 * 
 * @param si - Índice de estabilidad normalizado (0-1, donde menor es más grave)
 * @param fallbackSeverity - Severidad del campo de texto como fallback
 * @returns Nivel de severidad en mayúsculas
 */
export function classifySeverityFromSI(
    si: number | null | undefined,
    fallbackSeverity?: string | null
): NormalizedSeverity | null {
    // ✅ FASE 0: Si hay SI válido (incluyendo 0), usarlo como fuente de verdad
    if (si !== null && si !== undefined && !isNaN(si) && si >= 0) {
        if (si <= SEVERITY_THRESHOLDS.GRAVE_MAX) {
            return 'GRAVE';
        } else if (si <= SEVERITY_THRESHOLDS.MODERADA_MAX) {
            return 'MODERADA';
        } else if (si <= SEVERITY_THRESHOLDS.LEVE_MAX) {
            return 'LEVE';
        } else {
            // SI >= 0.50: NORMAL, no guardar evento
            return null;
        }
    }

    // Fallback: usar campo severity normalizado si no hay SI válido
    return normalizeSeverityUpper(fallbackSeverity);
}

/**
 * Clasifica la severidad usando SI como fuente primaria (versión lowercase)
 */
export function classifySeverityFromSILower(
    si: number | null | undefined,
    fallbackSeverity?: string | null
): NormalizedSeverityLower | null {
    const severity = classifySeverityFromSI(si, fallbackSeverity);
    return severity ? (severity.toLowerCase() as NormalizedSeverityLower) : null;
}

export function normalizeSeverityUpper(severity?: string | null): NormalizedSeverity {
    if (!severity) return 'LEVE';

    const normalized = severity
        .toString()
        .normalize('NFD')
        .replace(/\p{Diacritic}/gu, '')
        .toLowerCase();

    if (normalized === 'g' || normalized.startsWith('grav') || normalized.startsWith('crit')) {
        return 'GRAVE';
    }
    if (normalized === 'm' || normalized.startsWith('mod')) {
        return 'MODERADA';
    }
    return 'LEVE';
}

export function normalizeSeverityLower(severity?: string | null): NormalizedSeverityLower {
    return normalizeSeverityUpper(severity).toLowerCase() as NormalizedSeverityLower;
}

// ============================================================================
// SQL HELPERS PARA CLASIFICACIÓN UNIFICADA
// ============================================================================

/**
 * Genera la expresión SQL CASE para clasificar severidad
 * Usar en queries donde se necesite clasificar eventos por severidad
 * 
 * @param siColumn - Nombre de la columna con el SI (ej: "se.details->>'si'")
 * @param severityColumn - Nombre de la columna con severity string (ej: "se.severity")
 * @returns String con la expresión CASE para usar en SQL
 */
export function getSeverityClassificationSQL(
    siColumn: string = "(COALESCE(NULLIF(se.details->>'si', '')::numeric, NULLIF(se.details#>>'{valores,si}', '')::numeric))",
    severityColumn: string = "se.severity"
): string {
    return `
        CASE
            -- Priorizar SI si está disponible y es válido (>0 y <=1)
            WHEN ${siColumn} IS NOT NULL 
                 AND ${siColumn} > 0 
                 AND ${siColumn} <= 1 THEN
                CASE
                    WHEN ${siColumn} <= ${SEVERITY_THRESHOLDS.GRAVE_MAX} THEN 'grave'
                    WHEN ${siColumn} <= ${SEVERITY_THRESHOLDS.MODERADA_MAX} THEN 'moderada'
                    ELSE 'leve'
                END
            -- SI almacenado como porcentaje (0-100)
            WHEN ${siColumn} IS NOT NULL 
                 AND ${siColumn} > 1 
                 AND ${siColumn} <= 120 THEN
                CASE
                    WHEN ${siColumn} / 100 <= ${SEVERITY_THRESHOLDS.GRAVE_MAX} THEN 'grave'
                    WHEN ${siColumn} / 100 <= ${SEVERITY_THRESHOLDS.MODERADA_MAX} THEN 'moderada'
                    ELSE 'leve'
                END
            -- SI almacenado como fracción pequeña (0.009 → 0.9)
            WHEN ${siColumn} IS NOT NULL 
                 AND ${siColumn} > 0 
                 AND ${siColumn} < 0.2 THEN
                CASE
                    WHEN ${siColumn} * 100 <= ${SEVERITY_THRESHOLDS.GRAVE_MAX} THEN 'grave'
                    WHEN ${siColumn} * 100 <= ${SEVERITY_THRESHOLDS.MODERADA_MAX} THEN 'moderada'
                    ELSE 'leve'
                END
            -- Fallback: usar severity string
            WHEN UPPER(COALESCE(${severityColumn}, '')) IN ('CRÍTICA', 'CRITICA', 'GRAVE', 'G', 'CRITICAL', 'HIGH') THEN 'grave'
            WHEN UPPER(COALESCE(${severityColumn}, '')) IN ('MODERADA', 'MODERADO', 'M', 'MODERATE', 'MEDIUM') THEN 'moderada'
            ELSE 'leve'
        END
    `.trim();
}

// ============================================================================
// FUNCIONES DE CLASIFICACIÓN CON ENUM
// ============================================================================

/**
 * Clasificar severidad por SI (retorna enum Severity o null)
 * Devuelve null si SI > 0.50 (no se genera evento)
 */
export function clasificarSeveridadPorSI(si: number): Severity | null {
    if (si > SEVERITY_THRESHOLDS.LEVE_MAX) return null; // Sin evento
    if (si <= SEVERITY_THRESHOLDS.GRAVE_MAX) return Severity.GRAVE;
    if (si <= SEVERITY_THRESHOLDS.MODERADA_MAX) return Severity.MODERADA;
    if (si <= SEVERITY_THRESHOLDS.LEVE_MAX) return Severity.LEVE;
    return null;
}

/**
 * Obtener configuración de severidad para UI
 */
export function getSeverityConfig(severity: Severity | string) {
    const normalizedSeverity = (severity?.toString().toUpperCase() as Severity) || Severity.LEVE;
    return SEVERITY_CONFIG[normalizedSeverity] || SEVERITY_CONFIG[Severity.LEVE];
}

/**
 * Validar que un string es una severidad válida
 */
export function isSeverity(value: string): value is Severity {
    return Object.values(Severity).includes(value as Severity);
}

/**
 * Severidad de evento de estabilidad: BD primero, luego SI, luego type+SI.
 * Fuente única de verdad para Panel, Puntos Negros y Sesiones.
 * Cuenta TODOS los eventos (no omite por SI null o >= 0.50).
 */
export function resolveStabilitySeverityForEvent(event: {
    severity?: string | null;
    details?: unknown;
    type?: string | null;
    raw_si?: number | null;
}): 'grave' | 'moderada' | 'leve' {
    const severityRaw = (event.severity || '').trim().toUpperCase();
    const graveMatch = severityRaw === 'GRAVE' || severityRaw === 'CRITICAL' || severityRaw === 'HIGH' ||
        severityRaw === 'CRITICA' || severityRaw === 'CRÍTICA' || /^CRITIC/.test(severityRaw);
    if (graveMatch) return 'grave';
    if (severityRaw === 'MODERADA' || severityRaw === 'MODERATE' || severityRaw === 'MEDIUM') return 'moderada';
    const d = event.details as { si?: number; valores?: { si?: number } } | null | undefined;
    const si = event.raw_si ?? d?.valores?.si ?? d?.si;
    if (si != null && typeof si === 'number') {
        if (si < 0.20) return 'grave';
        if (si < 0.35) return 'moderada';
    }
    const eventTypes = (event.type || '').toString().toUpperCase().split(',').map((t: string) => t.trim());
    const hasCriticalType = eventTypes.some((t: string) =>
        t === 'VUELCO_INMINENTE' || t === 'RIESGO_VUELCO' || t === 'DERIVA_PELIGROSA' ||
        t === 'DANGEROUS_DRIFT' || t === 'ROLLOVER_IMMINENT' || t === 'ROLLOVER_RISK'
    );
    const hasModerateType = eventTypes.some((t: string) =>
        t === 'MANIOBRA_BRUSCA' || t === 'HARSH_MANEUVER' || t === 'ABRUPT_MANEUVER'
    );
    if (hasCriticalType) return 'grave';
    if (hasModerateType) return 'moderada';
    if (si != null && typeof si === 'number') {
        if (si <= 0.20) return 'grave';
        if (si <= 0.35) return 'moderada';
    }
    return 'leve';
}

/**
 * Normalizar severidad string a enum Severity
 */
export function normalizeSeverityToEnum(severity: string | null | undefined): Severity | null {
    if (!severity) return null;
    
    const upper = severity.toUpperCase();
    
    if (upper === 'LEVE') return Severity.LEVE;
    if (upper === 'MODERADA' || upper === 'MODERADO') return Severity.MODERADA;
    if (upper === 'GRAVE' || upper === 'CRÍTICA' || upper === 'CRITICA') return Severity.GRAVE;
    
    logger.warn('⚠️ Severidad desconocida, usando LEVE por defecto', { severity });
    return Severity.LEVE;
}

